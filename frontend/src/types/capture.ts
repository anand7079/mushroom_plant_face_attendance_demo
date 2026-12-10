export interface CaptureResult {
  blob: Blob;
  filename: string;
  contentType: string;
  timestamp: number;
}

export interface CaptureConfig {
  facingMode: "user" | "environment";
  width: { ideal: number; min: number };
  height: { ideal: number; min: number };
}

export const DEFAULT_CAPTURE_CONFIG: CaptureConfig = {
  facingMode: "user",
  width: { ideal: 1280, min: 640 },
  height: { ideal: 720, min: 480 },
};

export interface AttendanceSubmission {
  file: Blob;
  latitude: number;
  longitude: number;
  gpsAccuracyMeters: number | null;
  idempotencyKey: string;
}

export interface EnrollmentSubmission {
  file: Blob;
  employeeId: string;
}

export type CaptureStage =
  | "instructions"
  | "camera_permission"
  | "preview"
  | "capturing"
  | "review"
  | "location"
  | "submitting"
  | "verifying"
  | "success"
  | "error";

export interface CaptureState {
  stage: CaptureStage;
  imageBlob: Blob | null;
  coordinates: GeolocationCoordinates | null;
  gpsAccuracyMeters: number | null;
  idempotencyKey: string;
  error: string | null;
  submitting: boolean;
  result: VerificationResult | null;
}

export interface VerificationResult {
  status: "VERIFIED" | "REJECTED" | "DUPLICATE";
  faceMatch: boolean | null;
  similarity: number | null;
  distanceFromOfficeMeters: number | null;
  reasonCode: string | null;
}

export function generateIdempotencyKey(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).substring(2, 15)}`;
}

export function blobToFile(blob: Blob, filename: string): File {
  return new File([blob], filename, { type: blob.type || "image/jpeg" });
}

export function validateImageBlob(blob: Blob): { valid: boolean; error?: string } {
  if (!blob) {
    return { valid: false, error: "No image captured" };
  }
  if (blob.size === 0) {
    return { valid: false, error: "Captured image is empty" };
  }
  if (blob.size > 10 * 1024 * 1024) {
    return { valid: false, error: "Image exceeds 10 MB limit" };
  }
  const validTypes = ["image/jpeg", "image/png", "image/jpg"];
  if (!validTypes.includes(blob.type)) {
    return { valid: false, error: "Unsupported image format. Use JPEG or PNG." };
  }
  return { valid: true };
}
