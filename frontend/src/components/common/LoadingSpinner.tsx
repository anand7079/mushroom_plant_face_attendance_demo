interface LoadingSpinnerProps {
  message?: string;
}

export default function LoadingSpinner({ message }: LoadingSpinnerProps) {
  return (
    <div className="panel loading-state" role="status" aria-live="polite">
      <div className="spinner" aria-hidden="true" />
      <p>{message || "Loading..."}</p>
    </div>
  );
}
