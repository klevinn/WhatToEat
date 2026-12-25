
import { NextRequest } from "next/server";

import { oneMapGet } from "@/lib/discover/providers/onemap-auth";
import {
    checkRateLimit,
    RateLimitUnavailableError,
} from "@/lib/rate-limit";
import type { RateLimitResult } from "@/lib/rate-limit";

const ONEMAP_SEARCH_URL =
    "https://www.onemap.gov.sg/api/common/elastic/search";

const LOCATION_SEARCH_RATE_LIMIT = {
    name: "location-search",
    limit: 60,
    windowMs: 60_000,
} as const;

interface OneMapSearchResult {
    SEARCHVAL?: string;
    BLK_NO?: string;
    ROAD_NAME?: string;
    BUILDING?: string;
    ADDRESS?: string;
    POSTAL?: string;
    LATITUDE?: string;
    LONGITUDE?: string;
}

interface OneMapSearchResponse {
    error?: string;
    found?: number;
    results: OneMapSearchResult[];
}

interface LocationSuggestion {
    id: string;
    label: string;
    address: string;
    latitude: number;
    longitude: number;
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

function isSingaporeCoordinate(
    latitude: number,
    longitude: number,
): boolean {
    return (
        latitude >= 1.1 &&
        latitude <= 1.5 &&
        longitude >= 103.5 &&
        longitude <= 104.1
    );
}

function isOneMapSearchResponse(
    data: unknown,
): data is OneMapSearchResponse {
    if (
        typeof data !== "object" ||
        data === null ||
        Array.isArray(data)
    ) {
        return false;
    }

    const response = data as Record<string, unknown>;
    return (
        Array.isArray(response.results) &&
        response.results.every((result) => {
            if (
                typeof result !== "object" ||
                result === null ||
                Array.isArray(result)
            ) {
                return false;
            }

            return true;
        })
    );
}

export async function GET(request: NextRequest): Promise<Response> {
    let rateLimit: RateLimitResult;

    try {
        rateLimit = await checkRateLimit(
            request.headers,
            LOCATION_SEARCH_RATE_LIMIT,
        );
    } catch (error) {
        if (error instanceof RateLimitUnavailableError) {
            return Response.json(
                {
                    success: false,
                    error: "Location search is temporarily unavailable.",
                },
                { status: 503 },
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
        return Response.json(
            {
                success: false,
                error: "Too many location searches. Please wait before trying again.",
            },
            {
                status: 429,
                headers: {
                    ...rateLimitHeaders,
                    "Retry-After": String(rateLimit.retryAfterSeconds),
                },
            },
        );
    }

    const query = request.nextUrl.searchParams.get("q")?.trim() ?? "";

    if (query.length < 2) {
        return Response.json(
            { success: true, results: [] },
            { headers: rateLimitHeaders },
        );
    }

    if (query.length > 100) {
        return Response.json(
            {
                success: false,
                error: "Search query is too long.",
            },
            { status: 400, headers: rateLimitHeaders },
        );
    }

    const params = new URLSearchParams({
        searchVal: query,
        returnGeom: "Y",
        getAddrDetails: "Y",
        pageNum: "1",
    });

    const url = `${ONEMAP_SEARCH_URL}?${params.toString()}`;

    try {
        const response = await oneMapGet(url);

        if (!response.ok) {
            console.error(
                `OneMap location search failed with HTTP ${response.status}.`,
            );

            return Response.json(
                {
                    success: false,
                    error: "Location search is temporarily unavailable.",
                },
                { status: 502, headers: rateLimitHeaders },
            );
        }

        const rawData: unknown = await response.json();

        if (!isOneMapSearchResponse(rawData)) {
            console.error("OneMap location search returned an invalid response.");

            return Response.json(
                {
                    success: false,
                    error: "Location search returned an unexpected response.",
                },
                { status: 502, headers: rateLimitHeaders },
            );
        }

        if (
            typeof rawData.error === "string" &&
            rawData.error.trim().length > 0
        ) {
            console.error("OneMap location search returned an API error.");

            return Response.json(
                {
                    success: false,
                    error: "Location search is temporarily unavailable.",
                },
                { status: 502, headers: rateLimitHeaders },
            );
        }

        const results: LocationSuggestion[] = rawData.results
            .map((result) => {
                const latitude =
                    typeof result.LATITUDE === "string"
                        ? Number(result.LATITUDE)
                        : typeof result.LATITUDE === "number"
                            ? result.LATITUDE
                            : Number.NaN;
                const longitude =
                    typeof result.LONGITUDE === "string"
                        ? Number(result.LONGITUDE)
                        : typeof result.LONGITUDE === "number"
                            ? result.LONGITUDE
                            : Number.NaN;

                if (
                    !Number.isFinite(latitude) ||
                    !Number.isFinite(longitude) ||
                    !isSingaporeCoordinate(latitude, longitude)
                ) {
                    return null;
                }

                const address =
                    (typeof result.ADDRESS === "string"
                        ? result.ADDRESS.trim()
                        : "") ||
                    [
                        result.BLK_NO,
                        result.ROAD_NAME,
                        result.BUILDING,
                    ]
                        .filter(
                            (value): value is string =>
                                typeof value === "string" && value.trim().length > 0,
                        )
                        .map((value) => value.trim())
                        .join(" ");

                const label =
                    (typeof result.SEARCHVAL === "string"
                        ? result.SEARCHVAL.trim()
                        : "") || address;

                if (!label) {
                    return null;
                }

                return {
                    id: `${latitude},${longitude}`,
                    label,
                    address: address || label,
                    latitude,
                    longitude,
                };
            })
            .filter(
                (result): result is LocationSuggestion => result !== null,
            )
            .slice(0, 8);

        return Response.json(
            { success: true, results },
            { headers: rateLimitHeaders },
        );
    } catch (error) {
        console.error(
            "Location search error:",
            error instanceof Error ? error.message : "Unknown error",
        );

        return Response.json(
            {
                success: false,
                error: "Unable to search locations right now. Please try again.",
            },
            { status: 502, headers: rateLimitHeaders },
        );
    }
}
