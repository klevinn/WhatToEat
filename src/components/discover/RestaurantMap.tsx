
"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import {
    CircleMarker,
    MapContainer,
    Popup,
    TileLayer,
    useMap,
} from "react-leaflet";
import L from "leaflet";
import type { CircleMarker as LeafletCircleMarker } from "leaflet";
import styles from "../styles/discover/RestaurantMap.module.css";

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

interface Restaurant {
    id: string;
    name: string;
    category: Category;
    location: Coordinates;
    distanceMeters: number;
    address: string | null;
}

export interface RestaurantMapProps {
    center: Coordinates;
    restaurants: Restaurant[];
    selectedRestaurantId: string | null;
    onSelectRestaurant: (id: string) => void;
}

const categoryColours: Record<Category, string> = {
    restaurant: "#713B45",
    cafe: "#B85E32",
    fast_food: "#C18A18",
    food_court: "#39766A",
    hawker_centre: "#426B9A",
};

function isValidCoordinates(
    coordinates: Coordinates | null | undefined,
): coordinates is Coordinates {
    return (
        coordinates !== null &&
        coordinates !== undefined &&
        Number.isFinite(coordinates.latitude) &&
        Number.isFinite(coordinates.longitude) &&
        coordinates.latitude >= -90 &&
        coordinates.latitude <= 90 &&
        coordinates.longitude >= -180 &&
        coordinates.longitude <= 180
    );
}

function formatCategory(category: Category): string {
    return category
        .replaceAll("_", " ")
        .replace(/^./, (letter) => letter.toUpperCase());
}

function FitMapToResults({
    center,
    restaurants,
    selectedRestaurantId,
}: Pick<
    RestaurantMapProps,
    "center" | "restaurants" | "selectedRestaurantId"
>) {
    const map = useMap();

    const validRestaurants = useMemo(
        () =>
            restaurants.filter((restaurant) =>
                isValidCoordinates(restaurant.location),
            ),
        [restaurants],
    );

    const updateMap = useCallback(() => {
        const container = map.getContainer();

        // Ignore callbacks for a map container that has been removed.
        if (!container.isConnected) {
            return;
        }

        const dimensions = container.getBoundingClientRect();

        // The map can be hidden on mobile while List view is active.
        if (dimensions.width === 0 || dimensions.height === 0) {
            return;
        }

        map.invalidateSize();

        const selected = validRestaurants.find(
            (restaurant) => restaurant.id === selectedRestaurantId,
        );

        if (selected) {
            map.flyTo(
                [
                    selected.location.latitude,
                    selected.location.longitude,
                ],
                Math.max(map.getZoom(), 16),
                { duration: 0.5 },
            );
            return;
        }

        if (validRestaurants.length > 0) {
            const bounds = L.latLngBounds(
                validRestaurants.map(
                    (restaurant) =>
                        [
                            restaurant.location.latitude,
                            restaurant.location.longitude,
                        ] as [number, number],
                ),
            );

            if (isValidCoordinates(center)) {
                bounds.extend([center.latitude, center.longitude]);
            }

            map.fitBounds(bounds, {
                padding: [36, 36],
                maxZoom: 16,
            });
            return;
        }

        if (isValidCoordinates(center)) {
            map.setView(
                [center.latitude, center.longitude],
                15,
            );
        }
    }, [
        center.latitude,
        center.longitude,
        map,
        selectedRestaurantId,
        validRestaurants,
    ]);

    useEffect(() => {
        const container = map.getContainer();

        let animationFrameId: number | null = null;

        updateMap();

        const observer = new ResizeObserver(() => {
            const dimensions = container.getBoundingClientRect();

            if (
                !container.isConnected ||
                dimensions.width === 0 ||
                dimensions.height === 0
            ) {
                return;
            }

            // Keep at most one pending update.
            if (animationFrameId !== null) {
                window.cancelAnimationFrame(animationFrameId);
            }

            animationFrameId = window.requestAnimationFrame(() => {
                animationFrameId = null;

                if (container.isConnected) {
                    updateMap();
                }
            });
        });

        observer.observe(container);

        return () => {
            observer.disconnect();

            if (animationFrameId !== null) {
                window.cancelAnimationFrame(animationFrameId);
            }
        };
    }, [map, updateMap]);

    return null;
}

function RestaurantMarker({
    restaurant,
    selected,
    onSelect,
}: {
    restaurant: Restaurant;
    selected: boolean;
    onSelect: (id: string) => void;
}) {
    const markerRef = useRef<LeafletCircleMarker | null>(null);

    const colour = categoryColours[restaurant.category];

    useEffect(() => {
        const marker = markerRef.current;

        if (selected && marker) {
            marker.openPopup();
        }
    }, [selected]);

    return (
        <CircleMarker
            ref={markerRef}
            center={[
                restaurant.location.latitude,
                restaurant.location.longitude,
            ]}
            radius={selected ? 14 : 10}
            pathOptions={{
                color: "#ffffff",
                weight: selected ? 4 : 3,
                fillColor: colour,
                fillOpacity: 1,
                className: selected
                    ? "restaurant-map-marker restaurant-map-marker-selected"
                    : "restaurant-map-marker",
            }}
            eventHandlers={{
                click: () => onSelect(restaurant.id),
            }}
        >
            <Popup>
                <div className={styles.popup}>
                    <strong>{restaurant.name}</strong>

                    <span>
                        {formatCategory(restaurant.category)}
                    </span>

                    {restaurant.address && (
                        <small>{restaurant.address}</small>
                    )}
                </div>
            </Popup>
        </CircleMarker>
    );
}

export default function RestaurantMap({
    center,
    restaurants,
    selectedRestaurantId,
    onSelectRestaurant,
}: RestaurantMapProps) {
    const validRestaurants = useMemo(
        () =>
            restaurants.filter((restaurant) =>
                isValidCoordinates(restaurant.location),
            ),
        [restaurants],
    );

    const safeCenter = isValidCoordinates(center)
        ? center
        : { latitude: 1.3521, longitude: 103.8198 };

    return (
        <div
            className={styles.mapShell}
            aria-label="Map of nearby food places"
        >
            <MapContainer
                center={[
                    safeCenter.latitude,
                    safeCenter.longitude,
                ]}
                zoom={15}
                scrollWheelZoom
                className={styles.map}
            >
                <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />

                <FitMapToResults
                    center={safeCenter}
                    restaurants={validRestaurants}
                    selectedRestaurantId={selectedRestaurantId}
                />

                {validRestaurants.map((restaurant) => (
                    <RestaurantMarker
                        key={restaurant.id}
                        restaurant={restaurant}
                        selected={restaurant.id === selectedRestaurantId}
                        onSelect={onSelectRestaurant}
                    />
                ))}
            </MapContainer>

            <div
                className={styles.mapLegend}
                aria-label="Map category legend"
            >
                {Object.entries(categoryColours).map(
                    ([category, colour]) => (
                        <span key={category}>
                            <i style={{ backgroundColor: colour }} />
                            {formatCategory(category as Category)}
                        </span>
                    ),
                )}
            </div>
        </div>
    );
}
