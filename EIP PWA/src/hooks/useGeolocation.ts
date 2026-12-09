import { useState, useCallback, useEffect, useRef } from 'react';

interface GeoPosition {
    latitude: number;
    longitude: number;
    accuracy: number;
    timestamp: number;
}

interface GeolocationState {
    position: GeoPosition | null;
    error: string | null;
    isTracking: boolean;
    hasLock: boolean;
}

export const useGeolocation = (options?: PositionOptions) => {
    const watchId = useRef<number | null>(null);
    const [state, setState] = useState<GeolocationState>({
        position: null,
        error: null,
        isTracking: false,
        hasLock: false,
    });

    const stopTracking = useCallback(() => {
        if (watchId.current !== null && navigator.geolocation) {
            navigator.geolocation.clearWatch(watchId.current);
        }
        watchId.current = null;
        setState((current) => ({ ...current, isTracking: false }));
    }, []);

    const startTracking = useCallback(() => {
        if (!navigator.geolocation) {
            setState((current) => ({ ...current, error: 'Geolocation not supported', isTracking: false }));
            return undefined;
        }

        if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
        setState((current) => ({ ...current, error: null, isTracking: true }));

        const id = navigator.geolocation.watchPosition(
            (pos) => {
                setState({
                    position: {
                        latitude: pos.coords.latitude,
                        longitude: pos.coords.longitude,
                        accuracy: pos.coords.accuracy,
                        timestamp: pos.timestamp,
                    },
                    error: null,
                    isTracking: true,
                    hasLock: pos.coords.accuracy < 100, // <100m = good lock
                });
            },
            (err) => {
                setState((current) => ({ ...current, error: err.message, isTracking: false, hasLock: false }));
                if (err.code === 1 && watchId.current !== null) {
                    navigator.geolocation.clearWatch(watchId.current);
                    watchId.current = null;
                }
            },
            {
                enableHighAccuracy: true,
                maximumAge: 10000,
                timeout: 15000,
                ...options,
            }
        );
        watchId.current = id;

        return () => {
            if (watchId.current === id) {
                navigator.geolocation.clearWatch(id);
                watchId.current = null;
                setState((current) => ({ ...current, isTracking: false }));
            }
        };
    }, [options]);

    useEffect(() => () => {
        if (watchId.current !== null && navigator.geolocation) navigator.geolocation.clearWatch(watchId.current);
    }, []);

    return { ...state, startTracking, stopTracking };
};

/**
 * Calculate distance in meters between two GPS points (Haversine).
 */
export const calculateDistance = (
    lat1: number, lon1: number,
    lat2: number, lon2: number
): number => {
    const R = 6371e3; // Earth's radius in meters
    const φ1 = (lat1 * Math.PI) / 180;
    const φ2 = (lat2 * Math.PI) / 180;
    const Δφ = ((lat2 - lat1) * Math.PI) / 180;
    const Δλ = ((lon2 - lon1) * Math.PI) / 180;

    const a =
        Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
        Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c;
};
