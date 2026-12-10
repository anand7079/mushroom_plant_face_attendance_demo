import { useEffect, useRef } from "react";

interface CaptureReviewProps {
  imageBlob: Blob | null;
  onRetake: () => void;
  onSubmit: () => void;
  submitting?: boolean;
  variant?: "enrollment" | "attendance";
}

export default function CaptureReview({
  imageBlob,
  onRetake,
  onSubmit,
  submitting,
  variant = "attendance",
}: CaptureReviewProps) {
  const isEnrollment = variant === "enrollment";
  const imageRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const image = imageRef.current;
    if (!image || !imageBlob) return;
    const url = URL.createObjectURL(imageBlob);
    image.src = url;
    return () => {
      image.removeAttribute("src");
      URL.revokeObjectURL(url);
    };
  }, [imageBlob]);

  return (
    <div className="capture-review panel">
      <h2>Review Capture</h2>

      {imageBlob && (
        <div className="capture-preview">
          <img ref={imageRef} alt="Captured face preview" />
        </div>
      )}

      <div className="review-message">
        <p>
          {isEnrollment
            ? "Does this look clear? The system will generate a face embedding for enrollment."
            : "Does this look clear? The system will verify your face and check your location."}
        </p>
      </div>

      <div className="review-actions">
        <button
          type="button"
          className="button button-secondary"
          onClick={onRetake}
          disabled={submitting}
        >
          Retake
        </button>
        <button
          type="button"
          className="button button-primary"
          onClick={onSubmit}
          disabled={submitting}
        >
          {submitting ? (isEnrollment ? "Enrolling..." : "Verifying...") : (isEnrollment ? "Enroll Face" : "Verify & Continue")}
        </button>
      </div>

      <p className="review-hint">
        {isEnrollment
          ? "Make sure the image is sharp, well-lit, and shows only your face."
          : "After this, you'll need to allow location access for GPS verification."}
      </p>
    </div>
  );
}
