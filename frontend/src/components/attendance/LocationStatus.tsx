interface LocationStatusProps {
  coordinates: GeolocationCoordinates | null;
  error: string | null;
  isLoading: boolean;
  onGetLocation: () => void;
  onClearError: () => void;
  required?: boolean;
}

export default function LocationStatus({
  coordinates,
  error,
  isLoading,
  onGetLocation,
  onClearError,
  required = false,
}: LocationStatusProps) {
  if (!coordinates && !isLoading && !error) {
    return (
      <div className="location-status panel">
        <h3>Location Required</h3>
        <p>GPS location is required to verify you are within the office geofence.</p>
        <button type="button" className="button button-primary" onClick={onGetLocation}>
          Get My Location
        </button>
        {required && <p className="required-hint">Required for attendance verification</p>}
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="location-status panel loading">
        <div className="loading-content">
          <div className="spinner" aria-hidden="true" />
          <p>Getting your location...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="location-status panel error" role="alert">
        <h3>Location Error</h3>
        <p>{error}</p>
        <div className="error-actions">
          <button type="button" className="button button-primary" onClick={onGetLocation}>
            Try Again
          </button>
          <button type="button" className="button" onClick={onClearError}>
            Dismiss
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="location-status panel success">
      <h3>✓ Location Acquired</h3>
      <div className="coordinates">
        <div className="coord-row">
          <span>Latitude:</span>
          <strong>{coordinates!.latitude.toFixed(6)}</strong>
        </div>
        <div className="coord-row">
          <span>Longitude:</span>
          <strong>{coordinates!.longitude.toFixed(6)}</strong>
        </div>
        <div className="coord-row">
          <span>Accuracy:</span>
          <strong>{coordinates!.accuracy.toFixed(1)} meters</strong>
        </div>
      </div>
      <button type="button" className="button button-secondary" onClick={onGetLocation}>
        Refresh Location
      </button>
    </div>
  );
}
