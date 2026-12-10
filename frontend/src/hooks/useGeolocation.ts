import { useState, useCallback } from "react";

export interface GeolocationState {
  coordinates: GeolocationCoordinates | null;
  error: string | null;
  isLoading: boolean;
}

export interface GeolocationError {
  code: number;
  message: string;
}

export function useGeolocation(): [
  GeolocationState,
  {
    getLocation: (options?: PositionOptions) => Promise<GeolocationCoordinates | null>;
    clearError: () => void;
  }
] {
  const [coordinates, setCoordinates] = useState<GeolocationCoordinates | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const clearError = useCallback(() => setError(null), []);

  const getLocation = useCallback(
    async (options: PositionOptions = {}): Promise<GeolocationCoordinates | null> => {
      if (!navigator.geolocation) {
        setError("Geolocation is not supported by this browser.");
        return null;
      }

      setIsLoading(true);
      setError(null);

      const defaultOptions: PositionOptions = {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      };

      try {
        const position = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            ...defaultOptions,
            ...options,
          });
        });

        setCoordinates(position.coords);
        return position.coords;
      } catch (err) {
        let message = "Failed to get location.";

        if (err instanceof GeolocationPositionError) {
          switch (err.code) {
            case GeolocationPositionError.PERMISSION_DENIED:
              message = "Location permission was denied. Please allow location access in your browser settings.";
              break;
            case GeolocationPositionError.POSITION_UNAVAILABLE:
              message = "Location is currently unavailable. Please try again.";
              break;
            case GeolocationPositionError.TIMEOUT:
              message = "Location request timed out. Please ensure location services are enabled.";
              break;
          }
        } else if (err instanceof Error) {
          message = err.message;
        }

        setError(message);
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  return [
    { coordinates, error, isLoading },
    { getLocation, clearError },
  ];
}
