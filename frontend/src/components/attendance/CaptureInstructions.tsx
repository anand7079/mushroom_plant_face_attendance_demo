interface CaptureInstructionsProps {
  onStart: () => void;
  isStarting?: boolean;
  cameraError?: string | null;
  variant?: "enrollment" | "attendance";
}

export default function CaptureInstructions({
  onStart,
  isStarting,
  cameraError,
  variant = "attendance",
}: CaptureInstructionsProps) {
  const isEnrollment = variant === "enrollment";

  return (
    <div className="capture-instructions panel">
      <h2>{isEnrollment ? "Face Enrollment" : "Mark Attendance"}</h2>

      <div className="instructions">
        <div className="instruction-step">
          <span className="step-number">1</span>
          <div>
            <strong>Allow Camera Access</strong>
            <p>Click "Start Camera" and allow browser permission when prompted.</p>
          </div>
        </div>

        <div className="instruction-step">
          <span className="step-number">2</span>
          <div>
            <strong>Position Your Face</strong>
            <p>
              Face the camera directly. Ensure good lighting — avoid backlight or shadows.
              Keep a neutral expression with eyes open.
            </p>
          </div>
        </div>

        <div className="instruction-step">
          <span className="step-number">3</span>
          <div>
            <strong>Capture</strong>
            <p>
              Hold still and press "Capture" when the preview shows a clear, centered face.
              Java will send the image to the face service for quality and verification checks.
            </p>
          </div>
        </div>

        {isEnrollment && (
          <div className="instruction-step">
            <span className="step-number">4</span>
            <div>
              <strong>Submit</strong>
              <p>Review the capture. Retake if needed, then submit to enroll.</p>
            </div>
          </div>
        )}

        {!isEnrollment && (
          <div className="instruction-step">
            <span className="step-number">4</span>
            <div>
              <strong>Location Required</strong>
              <p>After capture, you'll be prompted for GPS location to verify you're within the office geofence.</p>
            </div>
          </div>
        )}
      </div>

      <div className="requirements">
        <h3>Requirements</h3>
        <ul>
          <li>Single face only — no other people in frame</li>
          <li>Good lighting — no strong backlight or deep shadows</li>
          <li>Front-facing camera (mobile) or webcam (desktop)</li>
          <li>JPEG/PNG format, under size limit</li>
          <li>Use a live camera capture. The demo liveness check is heuristic and may not reliably detect spoofing.</li>
        </ul>
      </div>

      {cameraError && <p className="progress-message" role="alert">{cameraError}</p>}

      <button
        type="button"
        className="button button-primary button-large"
        onClick={onStart}
        disabled={isStarting}
      >
        {isStarting ? "Starting Camera..." : "Start Camera"}
      </button>
    </div>
  );
}
