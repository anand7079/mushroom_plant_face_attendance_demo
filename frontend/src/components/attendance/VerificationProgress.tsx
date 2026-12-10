interface VerificationProgressProps {
  stage: "idle" | "uploading" | "verifying" | "success" | "error";
  message?: string | null;
  result?: {
    status: string;
    faceMatch: boolean | null;
    similarity: number | null;
    distanceFromOfficeMeters: number | null;
    reasonCode: string | null;
  } | null;
  onRetry?: () => void;
  onDone?: () => void;
  doneLabel?: string;
}

const STAGES = [
  { key: "uploading", label: "Uploading image..." },
  { key: "verifying", label: "Verifying face & location..." },
];

export default function VerificationProgress({
  stage,
  message,
  result,
  onRetry,
  onDone,
  doneLabel = "Cancel",
}: VerificationProgressProps) {
  const isSuccess = stage === "success";
  const isError = stage === "error";

  return (
    <div className={`verification-progress panel ${isSuccess ? "success" : isError ? "error" : ""}`}>
      <div className="progress-header">
        <h2>
          {isSuccess
            ? "✓ Attendance Verified"
            : result?.status === "DUPLICATE"
            ? "Submission Already Processed"
            : isError
            ? "✗ Verification Failed"
            : "Verifying..."}
        </h2>
      </div>

      <div className="progress-steps">
        {STAGES.map((s) => (
          <div key={s.key} className={`step ${getStepClass(stage, s.key)}`}>
            <span className="step-indicator">{getStepIcon(stage, s.key)}</span>
            <span className="step-label">{s.label}</span>
          </div>
        ))}
      </div>

      {message && <p className="progress-message">{message}</p>}

      {result && (
        <div className="result-summary">
          <h3>Result: {result.status}</h3>
          <div className="result-details">
            <div className="result-row">
              <span>Face Match:</span>
              <span className={result.faceMatch === true ? "match-yes" : result.faceMatch === false ? "match-no" : ""}>
                {result.faceMatch === true ? "Yes" : result.faceMatch === false ? "No" : "—"}
              </span>
            </div>
            <div className="result-row">
              <span>Similarity:</span>
              <span>{result.similarity !== null ? (result.similarity * 100).toFixed(1) + "%" : "—"}</span>
            </div>
            <div className="result-row">
              <span>Distance from Office:</span>
              <span>{result.distanceFromOfficeMeters !== null ? result.distanceFromOfficeMeters.toFixed(1) + " m" : "—"}</span>
            </div>
            <div className="result-row">
              <span>Reason:</span>
              <span className={result.reasonCode ? "reason-code" : ""}>{result.reasonCode || "—"}</span>
            </div>
          </div>
        </div>
      )}

      {isError && (onRetry || onDone) && (
        <div className="progress-actions">
          {onRetry && <button type="button" className="button button-secondary" onClick={onRetry}>Try Again</button>}
          {onDone && <button type="button" className="button" onClick={onDone}>{doneLabel}</button>}
        </div>
      )}

      {isSuccess && onDone && (
        <div className="progress-actions">
          <button type="button" className="button button-primary" onClick={onDone}>
            Done
          </button>
        </div>
      )}
    </div>
  );
}

function getStepClass(currentStage: string, stepKey: string): string {
  if (currentStage === "success" || currentStage === "error") return "complete";
  if (currentStage === stepKey) return "active";
  if (STAGES.findIndex((s) => s.key === stepKey) < STAGES.findIndex((s) => s.key === currentStage))
    return "complete";
  return "pending";
}

function getStepIcon(currentStage: string, stepKey: string): string {
  if (currentStage === "success" || currentStage === "error") return "✓";
  if (currentStage === stepKey) return "⟳";
  if (STAGES.findIndex((s) => s.key === stepKey) < STAGES.findIndex((s) => s.key === currentStage))
    return "✓";
  return "○";
}
