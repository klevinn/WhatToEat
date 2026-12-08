import { NextRequest } from "next/server";
import { oneMapGet } from "@/lib/discover/providers/onemap-auth";

const ONEMAP_SEARCH_URL = "https://www.onemap.gov.sg/api/common/elastic/search";

const REQUEST_TIMEOUT_MS = 15_000;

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
    found?: number;
    results?: OneMapSearchResult[];
}

interface LocationSuggestion {
    id: string;
    label: string;
    address: string;
    latitude: number;
    longitude: number;
}

function isSingaporeCoordinate(latitude: number, longitude: number): boolean {
    return (
        latitude >= 1.1 &&
        latitude <= 1.5 &&
        longitude >= 103.5 &&
        longitude <= 104.1
    );
}

export async function GET(request: NextRequest): Promise<Response> {
    const query = request.nextUrl.searchParams.get("q")?.trim() ?? "";

    if (query.length < 2) {
        return Response.json({ success: true, results: [] });
    }

    if (query.length > 100) {
        return Response.json(
            {
                success: false,
                error: "Search query is too long.",
            },
            { status: 400 },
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
                { status: 502 },
            );
        }

        const data = (await response.json()) as OneMapSearchResponse;

        const results: LocationSuggestion[] = (data.results ?? [])
            .map((result) => {
                const latitude = Number(result.LATITUDE);
                const longitude = Number(result.LONGITUDE);

                if (
                    !Number.isFinite(latitude) ||
                    !Number.isFinite(longitude) ||
                    !isSingaporeCoordinate(latitude, longitude)
                ) {
                    return null;
                }

                const address =
                    result.ADDRESS?.trim() ||
                    [result.BLK_NO, result.ROAD_NAME, result.BUILDING]
                        .filter(Boolean)
                        .join(" ");

                const label = result.SEARCHVAL?.trim() || address;

                if (!label) return null;

                return {
                    id: `${latitude},${longitude}`,
                    label,
                    address: address || label,
                    latitude,
                    longitude,
                };
            })
            .filter((result): result is LocationSuggestion => result !== null)
            .slice(0, 8);

        return Response.json({
            success: true,
            results,
        });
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
            { status: 502 },
        );
    }
}
