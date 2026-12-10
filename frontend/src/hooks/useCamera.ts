import { useState, useCallback, useRef, useEffect, type RefObject } from "react";

export interface CameraState {
  stream: MediaStream | null;
  error: string | null;
  isActive: boolean;
  facingMode: "user" | "environment";
  videoRef: RefObject<HTMLVideoElement | null>;
}

export interface CameraActions {
  start: (facingMode?: "user" | "environment") => Promise<boolean>;
  stop: () => void;
  capture: () => Promise<Blob | null>;
  switchCamera: () => Promise<boolean>;
}

export type CameraErrorCode =
  | "PERMISSION_DENIED"
  | "NOT_FOUND"
  | "NOT_ALLOWED"
  | "NOT_READABLE"
  | "OVERCONSTRAINED"
  | "ABORT_ERROR"
  | "SECURITY_ERROR"
  | "UNKNOWN_ERROR";

export interface CameraError {
  code: CameraErrorCode;
  message: string;
  originalError?: Error;
}

export function useCamera(): [CameraState, CameraActions] {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isActive, setIsActive] = useState(false);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const requestIdRef = useRef(0);

  const stopTracks = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setStream(null);
    setIsActive(false);
  }, []);

  const handleError = useCallback((err: Error) => {
    let message = "An unknown camera error occurred.";

    if (err instanceof DOMException) {
      switch (err.name) {
        case "NotAllowedError":
        case "PermissionDeniedError":
          message = "Camera permission was denied. Please allow camera access in your browser settings.";
          break;
        case "NotFoundError":
        case "DevicesNotFoundError":
          message = "No camera device found. Please connect a camera and try again.";
          break;
        case "NotReadableError":
        case "TrackStartError":
          message = "Could not access the camera. It may be in use by another application.";
          break;
        case "OverconstrainedError":
          message = "The requested camera configuration is not supported.";
          break;
        case "AbortError":
          message = "Camera access was aborted.";
          break;
        case "SecurityError":
          message = "Camera access is blocked due to security restrictions. Use HTTPS or localhost.";
          break;
      }
    } else {
      message = err.message || message;
    }

    setError(message);
    // Keep camera diagnostics out of logs; show only a safe message in the UI.
  }, []);

  const start = useCallback(
    async (requestedFacingMode: "user" | "environment" = "user"): Promise<boolean> => {
      setError(null);
      stopTracks();
      const requestId = ++requestIdRef.current;

      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("Camera access is not supported by this browser. Use a supported browser over HTTPS or localhost.");
        }

        const constraints: MediaStreamConstraints = {
          video: {
            facingMode: { ideal: requestedFacingMode },
            width: { ideal: 1280, min: 640 },
            height: { ideal: 720, min: 480 },
          },
          audio: false,
        };

        const mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
        if (requestId !== requestIdRef.current) {
          mediaStream.getTracks().forEach((track) => track.stop());
          return false;
        }
        streamRef.current = mediaStream;
        setStream(mediaStream);
        setIsActive(true);
        setFacingMode(requestedFacingMode);

        // Play video if ref is ready
        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream;
          // A rejected play() does not mean getUserMedia permission failed. The
          // preview component retries playback after React attaches its video node.
          await videoRef.current.play().catch(() => undefined);
        }
        return true;
      } catch (err) {
        if (requestId !== requestIdRef.current) return false;
        stopTracks();
        handleError(err instanceof Error ? err : new Error(String(err)));
        return false;
      }
    },
    [stopTracks, handleError]
  );

  const stop = useCallback(() => {
    requestIdRef.current += 1;
    stopTracks();
  }, [stopTracks]);

  const capture = useCallback(async (): Promise<Blob | null> => {
    setError(null);
    if (!streamRef.current || !videoRef.current) {
      return null;
    }

    const video = videoRef.current;
    if (video.readyState !== video.HAVE_ENOUGH_DATA) {
      return null;
    }

    try {
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) {
        throw new Error("Could not get canvas context");
      }
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      return await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve(blob);
            } else {
              reject(new Error("Failed to create image blob"));
            }
          },
          "image/jpeg",
          0.9
        );
      });
    } catch {
      // The page presents a capture error without hiding the live preview.
      return null;
    }
  }, []);

  const switchCamera = useCallback(async () => {
    const newFacingMode = facingMode === "user" ? "environment" : "user";
    return start(newFacingMode);
  }, [facingMode, start]);

  // Cleanup on unmount
  useEffect(() => {
    const videoElement = videoRef.current;
    return () => {
      requestIdRef.current += 1;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (videoElement) videoElement.srcObject = null;
    };
  }, []);

  return [
    {
      stream,
      error,
      isActive,
      facingMode,
      videoRef,
    },
    {
      start,
      stop,
      capture,
      switchCamera,
    },
  ];
}
