import { useState, useCallback, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useCamera } from "../../hooks/useCamera";
import { useGeolocation } from "../../hooks/useGeolocation";
import { verifyAttendance } from "../../services/attendanceService";
import CameraPreview from "../../components/attendance/CameraPreview";
import CaptureInstructions from "../../components/attendance/CaptureInstructions";
import CaptureReview from "../../components/attendance/CaptureReview";
import LocationStatus from "../../components/attendance/LocationStatus";
import VerificationProgress from "../../components/attendance/VerificationProgress";
import type { VerificationResult } from "../../types/attendance";
import type { CaptureStage } from "../../types/capture";
import { generateIdempotencyKey, validateImageBlob, blobToFile } from "../../types/capture";
import { getApiErrorMessage } from "../../services/apiClient";

export default function AttendancePage() {
  const navigate = useNavigate();
  const [
    { stream, error: cameraError, isActive: cameraActive, videoRef },
    { start: startCamera, stop: stopCamera, capture: captureImage, switchCamera },
  ] = useCamera();

  const [locationState, { getLocation, clearError: clearLocationError }] = useGeolocation();

  const [stage, setStage] = useState<CaptureStage>("instructions");
  const [imageBlob, setImageBlob] = useState<Blob | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(generateIdempotencyKey);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [reuseIdempotencyKey, setReuseIdempotencyKey] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);

  const handleStartCamera = useCallback(async () => {
    setError(null);
    setIsStarting(true);
    try {
      if (await startCamera("user")) setStage("preview");
    } finally {
      setIsStarting(false);
    }
  }, [startCamera]);

  const handleSwitchCamera = useCallback(async () => {
    if (!(await switchCamera())) setStage("instructions");
  }, [switchCamera]);

  const handleCapture = useCallback(async () => {
    setError(null);
    setIsCapturing(true);
    try {
      // Keep the video element mounted until captureImage has drawn its frame.
      const blob = await captureImage();
      if (blob) {
        const validation = validateImageBlob(blob);
        if (!validation.valid) {
          setError(validation.error || "Invalid capture");
          return;
        }
        setImageBlob(blob);
        stopCamera();
        setStage("review");
      } else {
        setError("Camera preview is not ready yet. Wait for the live preview and try again.");
        setStage("preview");
      }
    } finally {
      setIsCapturing(false);
    }
  }, [captureImage, stopCamera]);

  const handleRetake = useCallback(async () => {
    setImageBlob(null);
    setStage(await startCamera("user") ? "preview" : "instructions");
  }, [startCamera]);

  const handleSubmit = useCallback(async (coordinates: GeolocationCoordinates) => {
    if (!imageBlob) {
      setError("Missing capture or location");
      return;
    }

    setError(null);
    setStage("verifying");
    stopCamera();

    try {
      const response = await verifyAttendance({
        file: blobToFile(imageBlob, `attendance-${Date.now()}.jpg`),
        latitude: coordinates.latitude,
        longitude: coordinates.longitude,
        gpsAccuracyMeters: coordinates.accuracy,
        idempotencyKey,
      });

      setResult(response);

      if (response.status === "VERIFIED") {
        setStage("success");
      } else if (response.status === "DUPLICATE") {
        setError("This submission key was already processed. Attendance history is not available in the current API; ask your administrator to confirm the result before trying again.");
        setStage("error");
      } else {
        setError(`Verification failed: ${response.reasonCode || response.status}`);
        setReuseIdempotencyKey(false);
        setStage("error");
      }
    } catch (err) {
      setError(getApiErrorMessage(err, "Verification failed. Please try again."));
      // The server may have committed before the connection failed; keep this key on retry.
      setReuseIdempotencyKey(true);
      setStage("error");
    }
  }, [imageBlob, idempotencyKey, stopCamera]);

  const handleReviewSubmit = useCallback(() => {
    setStage("location");
  }, []);

  const handleRetry = useCallback(() => {
    setError(null);
    setResult(null);
    setImageBlob(null);
    if (!reuseIdempotencyKey) setIdempotencyKey(generateIdempotencyKey());
    setReuseIdempotencyKey(false);
    setStage("instructions");
  }, [reuseIdempotencyKey]);

  const handleDone = useCallback(() => {
    setResult(null);
    setImageBlob(null);
    setIdempotencyKey(generateIdempotencyKey());
    setReuseIdempotencyKey(false);
    setStage("instructions");
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const renderStage = () => {
    switch (stage) {
      case "instructions":
        return (
          <CaptureInstructions
            onStart={handleStartCamera}
            isStarting={isStarting}
            cameraError={cameraError}
            variant="attendance"
          />
        );
      case "preview":
        return (
          <>
            <CameraPreview
              stream={stream}
              error={cameraError}
              isActive={cameraActive}
              videoRef={videoRef}
              className="attendance-preview"
            />
            {error && <p className="progress-message" role="alert">{error}</p>}
            <div className="preview-controls">
              <button
                type="button"
                className="button button-secondary"
                onClick={handleSwitchCamera}
                disabled={!cameraActive}
              >
                Switch Camera
              </button>
              <button
                type="button"
                className="button button-primary"
                onClick={handleCapture}
                disabled={!cameraActive || isCapturing}
              >
                {isCapturing ? "Capturing..." : "Capture"}
              </button>
            </div>
          </>
        );
      case "review":
        return (
          <CaptureReview
            imageBlob={imageBlob}
            onRetake={handleRetake}
            onSubmit={handleReviewSubmit}
            variant="attendance"
          />
        );
      case "location":
        return (
          <LocationStatus
            coordinates={locationState.coordinates}
            error={locationState.error}
            isLoading={locationState.isLoading}
            onGetLocation={() => {
              getLocation().then((coords) => { if (coords) void handleSubmit(coords); });
            }}
            onClearError={clearLocationError}
            required
          />
        );
      case "verifying":
        return (
          <VerificationProgress
            stage="verifying"
            message="Verifying your face and location with the server..."
          />
        );
      case "success":
        return (
          <VerificationProgress
            stage="success"
            result={result}
            onDone={handleDone}
          />
        );
      case "error":
        return (
          <VerificationProgress
            stage="error"
            message={error}
            result={result}
            onRetry={result?.status === "DUPLICATE" ? undefined : handleRetry}
            onDone={() => result?.status === "DUPLICATE" ? navigate("/employee/dashboard") : handleDone()}
            doneLabel={result?.status === "DUPLICATE" ? "Back to Dashboard" : "Cancel"}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="attendance-page">
      <div className="page-header-row">
        <h1>Mark Attendance</h1>
      </div>

      <div className="attendance-workflow">
        <div className="workflow-header">
          <div className="step-indicators">
            <span className={["instructions", "preview", "review"].includes(stage) ? "active" : ""}>
              1. Capture
            </span>
            <span className={["location", "submitting", "verifying"].includes(stage) ? "active" : stage === "success" || stage === "error" ? "complete" : ""}>
              2. Location
            </span>
            <span className={["success", "error"].includes(stage) ? "active" : ""}>
              3. Verify
            </span>
          </div>
        </div>

        <div className="workflow-content panel">
          {renderStage()}
        </div>
      </div>

      <div className="workflow-info panel">
        <h3>How It Works</h3>
        <p>This integration currently records check-in only. The Java API does not yet expose check-out or authoritative today-status endpoints.</p>
        <ol>
          <li><strong>Face Capture:</strong> Browser accesses your camera (with permission), you capture a clear selfie.</li>
          <li><strong>Location:</strong> Browser requests GPS coordinates (with permission) to verify geofence.</li>
          <li><strong>Verification:</strong> Java backend receives both, checks liveness, generates embedding, compares with enrolled face, validates geofence.</li>
          <li><strong>Result:</strong> Java validates face and geofence, then returns VERIFIED, REJECTED or DUPLICATE.</li>
        </ol>
        <p className="note">
          <strong>Privacy:</strong> Camera and location are only accessed when you initiate attendance.
          No images or coordinates are stored in your browser. Java makes all verification decisions;
          Python face service is called server-to-server only.
        </p>
      </div>
    </div>
  );
}

