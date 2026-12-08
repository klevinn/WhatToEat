import { NextRequest } from "next/server";

import { discoverRequestSchema } from "@/lib/discover/schemas/discover.schema";
import {
  discoverNearby,
  DiscoverProviderError,
} from "@/lib/discover/services/discover.service";

import type {
  DiscoverErrorCode,
  DiscoverErrorResponse,
  DiscoverSuccessResponse,
} from "@/lib/discover/types";

function createErrorResponse(
  code: DiscoverErrorCode,
  message: string,
  status: number,
): Response {
  const body: DiscoverErrorResponse = {
    success: false,
    error: {
      code,
      message,
    },
  };

  return Response.json(body, { status });
}

export async function POST(request: NextRequest): Promise<Response> {
  let body: unknown;

  // Parse request JSON.
  try {
    body = await request.json();
  } catch {
    return createErrorResponse(
      "INVALID_REQUEST",
      "Request body must contain valid JSON.",
      400,
    );
  }

  // Validate request against our API schema.
  const validation = discoverRequestSchema.safeParse(body);

  if (!validation.success) {
    const issues = validation.error.issues;
    const invalidLocation = issues.some(
      (issue) => issue.path[0] === "location",
    );
    const invalidRadius = issues.some((issue) => issue.path[0] === "radius");

    if (invalidLocation) {
      return createErrorResponse(
        "INVALID_LOCATION",
        "Please provide valid latitude and longitude coordinates.",
        400,
      );
    }

    if (invalidRadius) {
      return createErrorResponse(
        "INVALID_RADIUS",
        "Radius must be between 100 and 5000 metres.",
        400,
      );
    }

    return createErrorResponse(
      "INVALID_REQUEST",
      "The supplied search filters are invalid.",
      400,
    );
  }

  try {
    const result = await discoverNearby(validation.data);

    const response: DiscoverSuccessResponse = {
      success: true,
      data: result,
    };

    return Response.json(response);
  } catch (error) {
    if (error instanceof DiscoverProviderError) {
      return createErrorResponse(
        "PROVIDER_ERROR",
        "Food discovery services are currently unavailable. Please try again later.",
        502,
      );
    }

    // Avoid logging precise user coordinates or request bodies.
    console.error(
      "Unexpected Discover API error:",
      error instanceof Error ? error.message : "Unknown error",
    );

    return createErrorResponse(
      "INTERNAL_ERROR",
      "An unexpected error occurred while searching for food.",
      500,
    );
  }
}
