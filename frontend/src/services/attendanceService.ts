import { apiClient } from "./apiClient";
import axios from "axios";
import type { VerifyAttendanceRequest, VerificationResult } from "../types/attendance";

export async function verifyAttendance(
  request: VerifyAttendanceRequest
): Promise<VerificationResult> {
  const formData = new FormData();
  formData.append("file", request.file);
  formData.append("latitude", String(request.latitude));
  formData.append("longitude", String(request.longitude));
  if (request.gpsAccuracyMeters !== undefined) {
    formData.append("gpsAccuracyMeters", String(request.gpsAccuracyMeters));
  }
  formData.append("idempotencyKey", request.idempotencyKey);

  try {
    const response = await apiClient.post<VerificationResult>(
      "/api/v1/attendance/face/verify",
      formData
    );
    return response.data;
  } catch (error) {
    // Java returns REJECTED and DUPLICATE as structured 4xx response bodies.
    if (axios.isAxiosError(error) && isVerificationResult(error.response?.data)) {
      return error.response.data;
    }
    throw error;
  }
}

function isVerificationResult(value: unknown): value is VerificationResult {
  if (!value || typeof value !== "object") return false;
  const result = value as Partial<VerificationResult>;
  return ["VERIFIED", "REJECTED", "DUPLICATE"].includes(result.status ?? "")
    && (result.faceMatch === null || typeof result.faceMatch === "boolean");
}
