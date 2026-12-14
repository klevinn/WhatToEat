
"use client";

import { startTransition, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import styles from "./discover.module.css";
import type { RestaurantMapProps } from "@/components/discover/RestaurantMap";

const RestaurantMap = dynamic<RestaurantMapProps>(
    () => import("@/components/discover/RestaurantMap"),
    {
        ssr: false,
        loading: () => <div className={styles.mapPlaceholder}>Loading map...</div>,
    },
);

type Category =
    | "restaurant"
    | "cafe"
    | "fast_food"
    | "food_court"
    | "hawker_centre";

interface Coordinates {
    latitude: number;
    longitude: number;
}

interface LocationSuggestion extends Coordinates {
    id: string;
    label: string;
    address: string;
}

interface Restaurant {
    id: string;
    name: string;
    category: Category;
    location: Coordinates;
    distanceMeters: number;
    cuisine: string[];
    address: string | null;
    openingHours: string | null;
    website: string | null;
}

type ProviderStatus = "success" | "unavailable" | "skipped";

const SHORTLIST_STORAGE_KEY = "whattheate:discover-shortlist:v1";
const DECIDE_IMPORT_STORAGE_KEY = "whattheate:decide-import:v1";

interface DecideImportPayload {
    version: 1;
    options: { id: string; name: string }[];
}

interface DiscoverResponse {
    success: true;
    data: {
        search: {
            location: Coordinates;
            radius: number;
            resultCount: number;
        };
        restaurants: Restaurant[];
        providers: Record<"osm" | "onemap", ProviderStatus>;
    };
}

const categories: { label: string; value: Category }[] = [
    { label: "Restaurants", value: "restaurant" },
    { label: "Cafes", value: "cafe" },
    { label: "Fast food", value: "fast_food" },
    { label: "Food courts", value: "food_court" },
    { label: "Hawker centres", value: "hawker_centre" },
];

const radiusOptions = [
    { label: "500 m", value: 500 },
    { label: "1 km", value: 1000 },
    { label: "1.5 km", value: 1500 },
    { label: "3 km", value: 3000 },
    { label: "5 km", value: 5000 },
];

function AnimatedLetters({
    text,
    className = "",
    stagger = 45,
    startDelay = 0,
}: {
    text: string;
    className?: string;
    stagger?: number;
    startDelay?: number;
}) {
    return (
        <span className={className} aria-label={text}>
            {Array.from(text).map((character, index) => (
                <span
                    key={`${character}-${index}`}
                    className={styles.letter}
                    aria-hidden="true"
                    style={{
                        animationDelay: `${startDelay + index * stagger}ms`,
                    }}
                >
                    {character === " " ? "\u00A0" : character}
                </span>
            ))}
        </span>
    );
}

function formatDistance(metres: number): string {
    if (metres < 1000) {
        return `${Math.round(metres)} m away`;
    }

    return `${(metres / 1000).toFixed(1)} km away`;
}

function formatCategory(category: Category): string {
    return (
        categories.find((item) => item.value === category)?.label ??
        category.replaceAll("_", " ")
    );
}

export default function DiscoverPage() {
    const router = useRouter();
    const pageRef = useRef<HTMLElement>(null);
    const restaurantCardRefs = useRef<Record<string, HTMLElement | null>>({});
    const shouldScrollToCard = useRef(false);

    const [location, setLocation] = useState("");
    const [selectedLocation, setSelectedLocation] =
        useState<LocationSuggestion | null>(null);

    const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([]);
    const [suggestionsLoading, setSuggestionsLoading] = useState(false);
    const [showSuggestions, setShowSuggestions] = useState(false);

    const [radius, setRadius] = useState(1500);

    const [selectedCategories, setSelectedCategories] = useState<Category[]>(
        categories.map((category) => category.value),
    );

    const [activeView, setActiveView] = useState<"list" | "map">("list");

    const [searchAttempted, setSearchAttempted] = useState(false);
    const [searchLoading, setSearchLoading] = useState(false);

    const [locationError, setLocationError] = useState("");
    const [searchError, setSearchError] = useState("");

    const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
    const [providers, setProviders] = useState<
        Record<"osm" | "onemap", ProviderStatus> | null
    >(null);

    const [selectedRestaurantId, setSelectedRestaurantId] = useState<string | null>(null);

    const [shortlist, setShortlist] = useState<Restaurant[]>([]);
    const [shortlistReady, setShortlistReady] = useState(false);

    // Restore the shortlist once per tab session.
    // Full restaurant records allow entries to survive new searches.
    useEffect(() => {
        try {
            const stored = window.sessionStorage.getItem(SHORTLIST_STORAGE_KEY);

            if (stored) {
                const parsed: unknown = JSON.parse(stored);

                if (Array.isArray(parsed)) {
                    startTransition(() => {
                        setShortlist(parsed as Restaurant[]);
                    });
                }
            }
        } catch {
            try {
                window.sessionStorage.removeItem(SHORTLIST_STORAGE_KEY);
            } catch {
                // Storage may be unavailable in the current browser context.
            }
        } finally {
            setShortlistReady(true);
        }
    }, []);

    // Wait until the stored shortlist has been restored before writing.
    useEffect(() => {
        if (!shortlistReady) return;

        try {
            window.sessionStorage.setItem(
                SHORTLIST_STORAGE_KEY,
                JSON.stringify(shortlist),
            );
        } catch {
            // The in-memory shortlist remains usable if storage is unavailable.
        }
    }, [shortlist, shortlistReady]);

    // Reveal elements, including restaurant cards added after a search.
    useEffect(() => {
        const page = pageRef.current;
        if (!page) return;

        const elements = page.querySelectorAll<HTMLElement>(
            `.${styles.reveal}:not(.${styles.visible})`,
        );

        if (!("IntersectionObserver" in window)) {
            elements.forEach((element) => {
                element.classList.add(styles.visible);
            });
            return;
        }

        const observer = new IntersectionObserver(
            (entries, currentObserver) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        entry.target.classList.add(styles.visible);
                        currentObserver.unobserve(entry.target);
                    }
                });
            },
            {
                threshold: 0.08,
                rootMargin: "0px 0px -40px 0px",
            },
        );

        elements.forEach((element) => observer.observe(element));

        return () => observer.disconnect();
    }, [restaurants, selectedCategories, searchLoading, searchAttempted, shortlist]);

    // Fetch location suggestions as the user types.
    useEffect(() => {
        if (location.trim().length < 2 || selectedLocation) {
            return;
        }

        const controller = new AbortController();

        const timeout = window.setTimeout(async () => {
            setSuggestionsLoading(true);

            try {
                const response = await fetch(
                    `/api/location-search?q=${encodeURIComponent(location.trim())}`,
                    { signal: controller.signal },
                );

                const data = await response.json();

                if (!response.ok || !data.success) {
                    setSuggestions([]);
                    return;
                }

                setSuggestions(data.results ?? []);
            } catch (error) {
                if (error instanceof Error && error.name !== "AbortError") {
                    setSuggestions([]);
                }
            } finally {
                if (!controller.signal.aborted) {
                    setSuggestionsLoading(false);
                }
            }
        }, 350);

        return () => {
            window.clearTimeout(timeout);
            controller.abort();
        };
    }, [location, selectedLocation]);

    function handleLocationChange(value: string) {
        setLocation(value);
        setSelectedLocation(null);
        setSuggestions([]);
        setSuggestionsLoading(false);
        setShowSuggestions(true);
        setLocationError("");
    }

    function handleSelectLocation(suggestion: LocationSuggestion) {
        setLocation(suggestion.label);
        setSelectedLocation(suggestion);
        setSuggestions([]);
        setShowSuggestions(false);
        setLocationError("");
    }

    function handleUseLocation() {
        setLocationError("");
        setSearchError("");

        if (!navigator.geolocation) {
            setLocationError(
                "Your browser does not support location access.",
            );
            return;
        }

        navigator.geolocation.getCurrentPosition(
            (position) => {
                const latitude = position.coords.latitude;
                const longitude = position.coords.longitude;

                const gpsLocation: LocationSuggestion = {
                    id: `gps-${latitude}-${longitude}`,
                    label: "My current location",
                    address: "Current GPS location",
                    latitude,
                    longitude,
                };

                setSelectedLocation(gpsLocation);
                setLocation("My current location");
                setSuggestions([]);
                setShowSuggestions(false);
            },
            () => {
                setLocationError(
                    "Unable to access your location. Check your browser permissions.",
                );
            },
            {
                enableHighAccuracy: true,
                timeout: 10000,
            },
        );
    }

    function toggleCategory(category: Category) {
        setSelectedCategories((current) =>
            current.includes(category)
                ? current.filter((item) => item !== category)
                : [...current, category],
        );
    }

    async function handleSearch() {
        setSearchAttempted(true);
        setLocationError("");
        setSearchError("");

        if (!selectedLocation) {
            setLocationError(
                "Select a location from the suggestions or use your current location.",
            );
            return;
        }

        // Clear the previous results and map selection.
        // The shortlist deliberately remains untouched.
        shouldScrollToCard.current = false;
        setSelectedRestaurantId(null);
        setSearchLoading(true);
        setRestaurants([]);
        setProviders(null);

        try {
            const response = await fetch("/api/discover", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    location: {
                        latitude: selectedLocation.latitude,
                        longitude: selectedLocation.longitude,
                    },
                    radius,
                    // Fetch every supported category once. Category chips filter
                    // this result set locally without another provider request.
                    filters: {
                        categories: categories.map((category) => category.value),
                    },
                }),
            });

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(
                    data.error?.message ??
                    "Unable to find nearby food places. Please try again.",
                );
            }

            const result = data as DiscoverResponse;

            setRestaurants(result.data.restaurants);
            setProviders(result.data.providers);
            setSelectedRestaurantId(null);
        } catch (error) {
            setSearchError(
                error instanceof Error
                    ? error.message
                    : "Something went wrong. Please try again.",
            );
        } finally {
            setSearchLoading(false);
        }
    }

    function handleToggleShortlist(restaurant: Restaurant) {
        setShortlist((current) =>
            current.some((item) => item.id === restaurant.id)
                ? current.filter((item) => item.id !== restaurant.id)
                : [...current, restaurant],
        );
    }

    function handleRemoveFromShortlist(id: string) {
        setShortlist((current) => current.filter((item) => item.id !== id));
    }

    function handleSendToDecide() {
        if (shortlist.length === 0) return;

        const payload: DecideImportPayload = {
            version: 1,
            options: shortlist.map(({ id, name }) => ({ id, name })),
        };

        try {
            window.sessionStorage.setItem(
                DECIDE_IMPORT_STORAGE_KEY,
                JSON.stringify(payload),
            );
            router.push("/decide");
        } catch {
            setSearchError(
                "Unable to open Decide right now. Please check your browser storage settings.",
            );
        }
    }

    function handleCardSelect(id: string) {
        // Selecting a card updates the map, but should not scroll the list.
        shouldScrollToCard.current = false;
        setSelectedRestaurantId(id);
    }

    function handleMapRestaurantSelect(id: string) {
        // Selecting a marker on mobile switches to the list and scrolls
        // the corresponding card into view.
        shouldScrollToCard.current = true;
        setSelectedRestaurantId(id);
        setActiveView("list");
    }

    useEffect(() => {
        if (!shouldScrollToCard.current || !selectedRestaurantId) {
            return;
        }

        if (activeView !== "list") {
            return;
        }

        const frame = window.requestAnimationFrame(() => {
            const card = restaurantCardRefs.current[selectedRestaurantId];

            card?.scrollIntoView({
                behavior: "smooth",
                block: "center",
            });

            shouldScrollToCard.current = false;
        });

        return () => window.cancelAnimationFrame(frame);
    }, [selectedRestaurantId, activeView]);

    const hasPartialResults =
        providers !== null &&
        Object.values(providers).some((status) => status === "unavailable");

    const visibleRestaurants = restaurants.filter((restaurant) =>
        selectedCategories.includes(restaurant.category),
    );

    const mapCenter = selectedLocation
        ? {
            latitude: selectedLocation.latitude,
            longitude: selectedLocation.longitude,
        }
        : { latitude: 1.3521, longitude: 103.8198 };

    return (
        <main ref={pageRef} className={styles.page}>
            <section className={styles.intro}>
                <p className={`${styles.eyebrow} ${styles.reveal}`}>
                    GOOD FOOD. LESS GUESSWORK.
                </p>

                <h1 className={styles.mainTitle}>
                    <AnimatedLetters
                        text="Find somewhere"
                        className={styles.titleLine}
                        stagger={55}
                    />
                    <br />
                    <AnimatedLetters
                        text="to eat."
                        className={styles.titleLine}
                        stagger={65}
                        startDelay={850}
                    />
                </h1>

                <p className={`${styles.subtitle} ${styles.reveal}`}>
                    Discover something delicious around you.
                </p>
            </section>

            <section className={`${styles.searchSection} ${styles.reveal}`}>
                <div className={styles.searchBar}>
                    <div className={styles.locationField}>
                        <label htmlFor="discover-location">LOCATION</label>

                        <div className={styles.locationInputWrap}>
                            <input
                                id="discover-location"
                                value={location}
                                onChange={(event) =>
                                    handleLocationChange(event.target.value)
                                }
                                onFocus={() => setShowSuggestions(true)}
                                onBlur={() => {
                                    window.setTimeout(
                                        () => setShowSuggestions(false),
                                        150,
                                    );
                                }}
                                onKeyDown={(event) => {
                                    if (event.key === "Enter" && suggestions[0]) {
                                        event.preventDefault();
                                        handleSelectLocation(suggestions[0]);
                                    }

                                    if (event.key === "Escape") {
                                        setShowSuggestions(false);
                                    }
                                }}
                                placeholder="Enter a location in Singapore"
                                autoComplete="off"
                                aria-label="Search location"
                                role="combobox"
                                aria-autocomplete="list"
                                aria-expanded={
                                    showSuggestions && suggestions.length > 0
                                }
                                aria-controls="location-suggestions"
                            />

                            {showSuggestions &&
                                !selectedLocation &&
                                location.trim().length >= 2 && (
                                    <div
                                        id="location-suggestions"
                                        className={styles.suggestions}
                                        role="listbox"
                                    >
                                        {suggestionsLoading && (
                                            <p className={styles.suggestionStatus}>
                                                Searching locations...
                                            </p>
                                        )}

                                        {!suggestionsLoading &&
                                            suggestions.map((suggestion) => (
                                                <button
                                                    type="button"
                                                    key={suggestion.id}
                                                    className={styles.suggestionItem}
                                                    role="option"
                                                    aria-selected={false}
                                                    onMouseDown={(event) =>
                                                        event.preventDefault()
                                                    }
                                                    onClick={() =>
                                                        handleSelectLocation(suggestion)
                                                    }
                                                >
                                                    <strong>{suggestion.label}</strong>
                                                    <span>{suggestion.address}</span>
                                                </button>
                                            ))}

                                        {!suggestionsLoading &&
                                            suggestions.length === 0 && (
                                                <p className={styles.suggestionStatus}>
                                                    No matching locations found.
                                                </p>
                                            )}
                                    </div>
                                )}
                        </div>
                    </div>

                    <label className={styles.radiusField}>
                        <span>SEARCH RADIUS</span>
                        <select
                            value={radius}
                            onChange={(event) =>
                                setRadius(Number(event.target.value))
                            }
                            aria-label="Search radius"
                        >
                            {radiusOptions.map((option) => (
                                <option key={option.value} value={option.value}>
                                    {option.label}
                                </option>
                            ))}
                        </select>
                    </label>

                    <button
                        type="button"
                        className={styles.gpsButton}
                        onClick={handleUseLocation}
                    >
                        <span aria-hidden="true">⌖</span>
                        Use my location
                    </button>

                    <button
                        type="button"
                        className={styles.searchButton}
                        onClick={handleSearch}
                        disabled={searchLoading}
                    >
                        {searchLoading ? "Searching..." : "Search"}
                        {!searchLoading && (
                            <span aria-hidden="true"> ↗</span>
                        )}
                    </button>
                </div>

                {selectedLocation && (
                    <p className={styles.selectedLocation}>
                        <span aria-hidden="true">✓</span>
                        Location selected: {selectedLocation.address}
                    </p>
                )}

                {locationError && (
                    <p className={styles.locationError} role="alert">
                        {locationError}
                    </p>
                )}

                <div className={styles.filters}>
                    <span className={styles.filterHeading}>
                        EXPLORE BY CATEGORY
                    </span>

                    <div className={styles.categoryList}>
                        {categories.map((category, index) => {
                            const active = selectedCategories.includes(
                                category.value,
                            );

                            return (
                                <button
                                    type="button"
                                    key={category.value}
                                    aria-pressed={active}
                                    className={`${styles.categoryChip} ${active ? styles.categoryActive : ""
                                        }`}
                                    style={{
                                        animationDelay: `${index * 70}ms`,
                                    }}
                                    onClick={() => toggleCategory(category.value)}
                                >
                                    {category.label}
                                </button>
                            );
                        })}
                    </div>

                    <span className={styles.selectedCount}>
                        {selectedCategories.length} selected
                    </span>
                </div>
            </section>

            <section className={styles.resultsSection}>
                <div className={`${styles.resultsHeading} ${styles.reveal}`}>
                    <div>
                        <p className={styles.eyebrow}>YOUR NEXT MEAL AWAITS</p>
                        <h2>Explore nearby.</h2>
                        <p className={styles.resultsDescription}>
                            {searchAttempted
                                ? `${visibleRestaurants.length} food places found nearby.`
                                : "Choose your location and preferences to get started."}
                        </p>
                    </div>

                    <div className={styles.mobileViewToggle}>
                        <button
                            type="button"
                            aria-pressed={activeView === "list"}
                            className={
                                activeView === "list" ? styles.viewActive : ""
                            }
                            onClick={() => setActiveView("list")}
                        >
                            List
                        </button>

                        <button
                            type="button"
                            aria-pressed={activeView === "map"}
                            className={
                                activeView === "map" ? styles.viewActive : ""
                            }
                            onClick={() => setActiveView("map")}
                        >
                            Map
                        </button>
                    </div>
                </div>

                <div className={styles.contentGrid}>
                    <div
                        className={`${styles.listings} ${activeView === "map" ? styles.hideOnMobile : ""
                            }`}
                    >
                        <div className={`${styles.listingHeader} ${styles.reveal}`}>
                            <span>NEARBY FOOD PLACES</span>
                            <span className={styles.previewLabel}>
                                {searchAttempted
                                    ? `${visibleRestaurants.length} RESULTS`
                                    : "READY TO EXPLORE"}
                            </span>
                        </div>

                        {searchError && (
                            <div className={styles.resultNotice} role="alert">
                                {searchError}
                            </div>
                        )}

                        {hasPartialResults && (
                            <div className={styles.providerNotice}>
                                Some discovery sources are temporarily unavailable.
                                Results may be incomplete.
                            </div>
                        )}

                        {searchLoading && (
                            <div className={styles.emptyState} aria-live="polite">
                                <span className={styles.emptyStateIcon}>⌖</span>
                                <h3>Looking around...</h3>
                                <p>
                                    Finding food places near your selected location.
                                </p>
                            </div>
                        )}

                        {!searchLoading &&
                            searchAttempted &&
                            !searchError &&
                            visibleRestaurants.length === 0 && (
                                <div className={styles.emptyState}>
                                    <span className={styles.emptyStateIcon}>⌖</span>
                                    <h3>
                                        {selectedCategories.length === 0
                                            ? "Choose a food category."
                                            : "No food places found."}
                                    </h3>
                                    <p>
                                        {selectedCategories.length === 0
                                            ? "Select one or more categories above to see matching places."
                                            : "Try enabling more categories or increasing your search radius."}
                                    </p>
                                </div>
                            )}

                        {!searchLoading && !searchAttempted && (
                            <div className={`${styles.emptyState} ${styles.reveal}`}>
                                <span className={styles.emptyStateIcon}>⌖</span>
                                <h3>Your next meal is waiting.</h3>
                                <p>
                                    Enter a location, choose your preferences and
                                    search to discover food nearby.
                                </p>
                                <span className={styles.emptyStateLabel}>
                                    READY WHEN YOU ARE
                                </span>
                            </div>
                        )}

                        {!searchLoading && visibleRestaurants.length > 0 && (
                            <div className={styles.restaurantGrid}>
                                {visibleRestaurants.map((restaurant) => {
                                    const selected =
                                        selectedRestaurantId === restaurant.id;
                                    const isShortlisted = shortlist.some(
                                        (item) => item.id === restaurant.id,
                                    );

                                    return (
                                        <article
                                            key={restaurant.id}
                                            ref={(element) => {
                                                restaurantCardRefs.current[restaurant.id] =
                                                    element;
                                            }}
                                            className={`${styles.restaurantCard} ${styles.reveal}`}
                                            data-selected={selected}
                                        >
                                            <button
                                                type="button"
                                                className={styles.restaurantSelectButton}
                                                onClick={() =>
                                                    handleCardSelect(restaurant.id)
                                                }
                                                aria-label={`Select ${restaurant.name} and show it on the map`}
                                                aria-pressed={selected}
                                            >
                                                <div className={styles.restaurantImageFallback}>
                                                    <span aria-hidden="true">✳</span>
                                                </div>

                                                <div className={styles.restaurantInfo}>
                                                    <div className={styles.restaurantMeta}>
                                                        <span>
                                                            {formatCategory(restaurant.category)}
                                                        </span>
                                                        <span>
                                                            {formatDistance(restaurant.distanceMeters)}
                                                        </span>
                                                    </div>

                                                    <h3>{restaurant.name}</h3>

                                                    {restaurant.cuisine.length > 0 && (
                                                        <p className={styles.restaurantCuisine}>
                                                            {restaurant.cuisine.join(" · ")}
                                                        </p>
                                                    )}

                                                    {restaurant.address && (
                                                        <p className={styles.restaurantAddress}>
                                                            {restaurant.address}
                                                        </p>
                                                    )}

                                                    {restaurant.openingHours && (
                                                        <p className={styles.restaurantAddress}>
                                                            {restaurant.openingHours}
                                                        </p>
                                                    )}
                                                </div>
                                            </button>

                                            <div className={styles.restaurantCardActions}>
                                                <button
                                                    type="button"
                                                    className={styles.shortlistToggleButton}
                                                    onClick={() =>
                                                        handleToggleShortlist(restaurant)
                                                    }
                                                    aria-pressed={isShortlisted}
                                                >
                                                    {isShortlisted
                                                        ? "✓ Added to shortlist"
                                                        : "+ Add to shortlist"}
                                                </button>
                                            </div>

                                            {restaurant.website && (
                                                <div className={styles.restaurantInfo}>
                                                    <a
                                                        className={styles.restaurantWebsite}
                                                        href={restaurant.website}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                    >
                                                        Visit website ↗
                                                    </a>
                                                </div>
                                            )}
                                        </article>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    <div
                        className={`${styles.mapPanel} ${activeView === "list" ? styles.hideOnMobile : ""
                            }`}
                    >
                        <RestaurantMap
                            center={mapCenter}
                            restaurants={visibleRestaurants}
                            selectedRestaurantId={selectedRestaurantId}
                            onSelectRestaurant={handleMapRestaurantSelect}
                        />
                    </div>
                </div>

                {shortlist.length > 0 && (
                    <section
                        className={`${styles.shortlistSection} ${styles.reveal}`}
                        aria-labelledby="shortlist-heading"
                    >
                        <div className={styles.shortlistHeader}>
                            <div>
                                <p className={styles.eyebrow}>YOUR POSSIBLE NEXT MEAL</p>
                                <h2 id="shortlist-heading">Your shortlist</h2>
                                <p className={styles.shortlistDescription}>
                                    {shortlist.length} {shortlist.length === 1 ? "place" : "places"} saved across your searches.
                                </p>
                            </div>

                            <button
                                type="button"
                                className={styles.decideButton}
                                onClick={handleSendToDecide}
                            >
                                Decide where to eat <span aria-hidden="true">↗</span>
                            </button>
                        </div>

                        <ul className={styles.shortlistList}>
                            {shortlist.map((restaurant) => (
                                <li key={restaurant.id} className={styles.shortlistItem}>
                                    <div>
                                        <strong>{restaurant.name}</strong>
                                        <span>{formatCategory(restaurant.category)}</span>
                                    </div>

                                    <button
                                        type="button"
                                        className={styles.shortlistRemoveButton}
                                        onClick={() => handleRemoveFromShortlist(restaurant.id)}
                                        aria-label={`Remove ${restaurant.name} from shortlist`}
                                    >
                                        Remove
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}
            </section>
        </main>
    );
}
