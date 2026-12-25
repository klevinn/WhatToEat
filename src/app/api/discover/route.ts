
import { NextRequest } from "next/server";

import { discoverRequestSchema } from "@/lib/discover/schemas/discover.schema";
import {
  discoverNearby,
  DiscoverProviderError,
} from "@/lib/discover/services/discover.service";
import {
  checkRateLimit,
  RateLimitUnavailableError,
} from "@/lib/rate-limit";
import type { RateLimitResult } from "@/lib/rate-limit";

import type {
  DiscoverErrorCode,
  DiscoverErrorResponse,
  DiscoverSuccessResponse,
} from "@/lib/discover/types";

const DISCOVER_RATE_LIMIT = {
  name: "discover",
  limit: 20,
  windowMs: 60_000,
} as const;

const MAX_REQUEST_BODY_BYTES = 16 * 1024;

function createErrorResponse(
  code: DiscoverErrorCode,
  message: string,
  status: number,
  headers?: HeadersInit,
): Response {
  const body: DiscoverErrorResponse = {
    success: false,
    error: { code, message },
  };

  return Response.json(body, { status, headers });
}

function createRateLimitHeaders(
  limit: number,
  remaining: number,
  resetAt: number,
): HeadersInit {
  return {
    "X-RateLimit-Limit": String(limit),
    "X-RateLimit-Remaining": String(remaining),
    "X-RateLimit-Reset": String(Math.ceil(resetAt / 1000)),
  };
}

export async function POST(request: NextRequest): Promise<Response> {
  let rateLimit: RateLimitResult;

  try {
    rateLimit = await checkRateLimit(
      request.headers,
      DISCOVER_RATE_LIMIT,
    );
  } catch (error) {
    if (error instanceof RateLimitUnavailableError) {
      return createErrorResponse(
        "RATE_LIMIT_UNAVAILABLE",
        "Food discovery is temporarily unavailable. Please try again later.",
        503,
      );
    }

    throw error;
  }

  const rateLimitHeaders = createRateLimitHeaders(
    rateLimit.limit,
    rateLimit.remaining,
    rateLimit.resetAt,
  );

  if (!rateLimit.allowed) {
    return createErrorResponse(
      "RATE_LIMITED",
      "Too many food searches. Please wait before trying again.",
      429,
      {
        ...rateLimitHeaders,
        "Retry-After": String(rateLimit.retryAfterSeconds),
      },
    );
  }

  const contentLength = Number(request.headers.get("content-length"));

  if (
    Number.isFinite(contentLength) &&
    contentLength > MAX_REQUEST_BODY_BYTES
  ) {
    return createErrorResponse(
      "INVALID_REQUEST",
      "The search request is too large.",
      413,
      rateLimitHeaders,
    );
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return createErrorResponse(
      "INVALID_REQUEST",
      "Request body must contain valid JSON.",
      400,
      rateLimitHeaders,
    );
  }

  const validation = discoverRequestSchema.safeParse(body);

  if (!validation.success) {
    const issues = validation.error.issues;

    const invalidLocation = issues.some(
      (issue) => issue.path[0] === "location",
    );

    const invalidRadius = issues.some(
      (issue) => issue.path[0] === "radius",
    );

    if (invalidLocation) {
      return createErrorResponse(
        "INVALID_LOCATION",
        "Please provide valid latitude and longitude coordinates.",
        400,
        rateLimitHeaders,
      );
    }

    if (invalidRadius) {
      return createErrorResponse(
        "INVALID_RADIUS",
        "Radius must be between 100 and 5000 metres.",
        400,
        rateLimitHeaders,
      );
    }

    return createErrorResponse(
      "INVALID_REQUEST",
      "The supplied search filters are invalid.",
      400,
      rateLimitHeaders,
    );
  }

  try {
    const result = await discoverNearby(validation.data);

    const response: DiscoverSuccessResponse = {
      success: true,
      data: result,
    };

    return Response.json(response, {
      headers: rateLimitHeaders,
    });
  } catch (error) {
    if (error instanceof DiscoverProviderError) {
      return createErrorResponse(
        "PROVIDER_ERROR",
        "Food discovery services are currently unavailable. Please try again later.",
        502,
        rateLimitHeaders,
      );
    }

    console.error(
      "Unexpected Discover API error:",
      error instanceof Error ? error.message : "Unknown error",
    );

    return createErrorResponse(
      "INTERNAL_ERROR",
      "An unexpected error occurred while searching for food.",
      500,
      rateLimitHeaders,
    );
  }
}
