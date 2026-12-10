import { useState, useCallback, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useCamera } from "../../hooks/useCamera";
import { apiClient } from "../../services/apiClient";
import CameraPreview from "../../components/attendance/CameraPreview";
import CaptureInstructions from "../../components/attendance/CaptureInstructions";
import CaptureReview from "../../components/attendance/CaptureReview";
import VerificationProgress from "../../components/attendance/VerificationProgress";
import type { CaptureStage } from "../../types/capture";
import { validateImageBlob, blobToFile } from "../../types/capture";
import { getApiErrorMessage } from "../../services/apiClient";

interface EnrollmentResult {
  profileId: string;
  employeeId: string;
  modelName: string;
  modelVersion: string;
  embeddingVersion: number;
  dimension: number;
  status: string;
}

export default function EnrollmentCapturePage() {
  const [searchParams] = useSearchParams();
  const [
    { stream, error: cameraError, isActive: cameraActive, videoRef },
    { start: startCamera, stop: stopCamera, capture: captureImage, switchCamera },
  ] = useCamera();

  const [stage, setStage] = useState<CaptureStage>("instructions");
  const [imageBlob, setImageBlob] = useState<Blob | null>(null);
  const [employeeId, setEmployeeId] = useState(() => searchParams.get("employeeId") ?? "");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<EnrollmentResult | null>(null);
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

  const handleSwitchCamera = useCallback(async () => {
    if (!(await switchCamera())) setStage("instructions");
  }, [switchCamera]);

  const handleSubmit = useCallback(async () => {
    if (!imageBlob || !employeeId.trim()) {
      setError("Missing capture or employee ID");
      return;
    }

    setError(null);
    setStage("submitting");

    try {
      const formData = new FormData();
      formData.append("file", blobToFile(imageBlob, `enrollment-${Date.now()}.jpg`));

      const response = await apiClient.post<EnrollmentResult>(
        `/api/v1/admin/face/enroll/${employeeId.trim()}`,
        formData
      );

      setResult(response.data);
      setStage("success");
    } catch (err) {
      setError(getApiErrorMessage(err, "Enrollment failed. Please try again."));
      setStage("error");
    }
  }, [imageBlob, employeeId]);

  const handleReviewSubmit = useCallback(() => {
    if (!employeeId.trim()) {
      setError("Employee ID is required");
      return;
    }
    handleSubmit();
  }, [employeeId, handleSubmit]);

  const handleRetry = useCallback(() => {
    setError(null);
    setResult(null);
    setImageBlob(null);
    setStage("instructions");
  }, []);

  const handleDone = useCallback(() => {
    setResult(null);
    setImageBlob(null);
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
          <>
            <CaptureInstructions
              onStart={handleStartCamera}
              isStarting={isStarting}
              cameraError={cameraError}
              variant="enrollment"
            />
            <div className="employee-id-field panel">
              <label>Employee ID</label>
              <input
                type="text"
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                placeholder="Enter employee UUID"
                required
              />
              <p className="hint">Find the employee ID in Employee Management.</p>
            </div>
          </>
        );
      case "preview":
        return (
          <>
            <CameraPreview
              stream={stream}
              error={cameraError}
              isActive={cameraActive}
              videoRef={videoRef}
              className="enrollment-preview"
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
            variant="enrollment"
          />
        );
      case "submitting":
        return (
          <VerificationProgress
            stage="verifying"
            message="Enrolling face with the server..."
          />
        );
      case "success":
        return (
          <div className="verification-progress panel success">
            <h2>✓ Face Enrollment Complete</h2>
            <p>Java confirmed the face profile was enrolled.</p>
            {result && <p>Profile status: <strong>{result.status}</strong></p>}
            <button type="button" className="button button-primary" onClick={handleDone}>Done</button>
          </div>
        );
      case "error":
        return (
          <VerificationProgress
            stage="error"
            message={error}
            onRetry={handleRetry}
            onDone={handleDone}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="enrollment-capture-page">
      <div className="page-header-row">
        <Link to="/admin/enrollment" className="button button-small">Back to Enrollment</Link>
        <h1>Capture Face for Enrollment</h1>
      </div>

      <div className="enrollment-workflow">
        <div className="workflow-header">
          <div className="step-indicators">
            <span className={["instructions", "preview", "review"].includes(stage) ? "active" : ""}>
              1. Capture
            </span>
            <span className={["review", "submitting"].includes(stage) ? "active" : stage === "success" || stage === "error" ? "complete" : ""}>
              2. Review & Submit
            </span>
            <span className={["success", "error"].includes(stage) ? "active" : ""}>
              3. Result
            </span>
          </div>
        </div>

        <div className="workflow-content panel">
          {renderStage()}
        </div>
      </div>

      <div className="workflow-info panel">
        <h3>Enrollment Process</h3>
        <ol>
          <li><strong>Camera Access:</strong> Browser accesses camera (with permission), admin captures employee's face.</li>
          <li><strong>Review:</strong> Admin reviews capture quality before submitting.</li>
          <li><strong>Enrollment:</strong> Java backend generates face embedding, encrypts it, and stores in database.</li>
          <li><strong>Result:</strong> Face profile created with ACTIVE status.</li>
        </ol>
        <p className="note">
          <strong>Important:</strong> Only one active enrollment per employee. Re-enrollment overwrites the previous embedding.
          The employee must be ACTIVE and belong to the admin's company.
        </p>
      </div>
    </div>
  );
}

