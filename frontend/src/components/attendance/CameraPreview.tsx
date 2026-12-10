import { useEffect, useState, type RefObject } from "react";

interface CameraPreviewProps {
  stream: MediaStream | null;
  error: string | null;
  isActive: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  onReady?: () => void;
  className?: string;
  showError?: boolean;
}

export default function CameraPreview({
  stream,
  error,
  isActive,
  videoRef,
  onReady,
  className = "",
  showError = true,
}: CameraPreviewProps) {
  const [videoReady, setVideoReady] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (video && stream) {
      setVideoReady(false);
      video.srcObject = stream;
      video.play().catch(() => {
        // Autoplay may fail if not user-initiated; UI handles it
      });
      if (video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) setVideoReady(true);
    }
  }, [stream, videoRef]);

  useEffect(() => {
    const video = videoRef.current;
    if (video) {
      const handleCanPlay = () => {
        setVideoReady(true);
        onReady?.();
      };
      video.addEventListener("canplay", handleCanPlay);
      video.addEventListener("loadeddata", handleCanPlay);
      if (video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) handleCanPlay();
      return () => {
        video.removeEventListener("canplay", handleCanPlay);
        video.removeEventListener("loadeddata", handleCanPlay);
      };
    }
  }, [onReady, videoRef]);

  if (error && showError) {
    return (
      <div className={`camera-preview camera-error ${className}`} role="alert">
        <div className="error-content">
          <svg className="error-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <line x1="15" y1="9" x2="9" y2="15" />
            <line x1="9" y1="9" x2="15" y2="15" />
          </svg>
          <p>{error}</p>
          <p className="error-hint">Please allow camera access and try again.</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`camera-preview ${className}`}>
      {!isActive && !error && (
        <div className="camera-placeholder">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="camera-icon">
            <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
            <circle cx="12" cy="13" r="4" />
          </svg>
          <p>Camera not started</p>
        </div>
      )}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className={videoReady ? "video-ready" : "video-loading"}
        aria-hidden="true"
      />
      {isActive && !videoReady && (
        <div className="video-loading-overlay">
          <div className="spinner" aria-hidden="true" />
          <span>Starting camera...</span>
        </div>
      )}
      {error && showError && (
        <div className="error-overlay" role="alert">
          <p>{error}</p>
        </div>
      )}
    </div>
  );
}
