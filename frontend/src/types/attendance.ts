export interface VerificationResult {
  status: "VERIFIED" | "REJECTED" | "DUPLICATE";
  faceMatch: boolean | null;
  similarity: number | null;
  distanceFromOfficeMeters: number | null;
  reasonCode: string | null;
}

export interface VerifyAttendanceRequest {
  file: File;
  latitude: number;
  longitude: number;
  gpsAccuracyMeters?: number;
  idempotencyKey: string;
}

export interface AttendanceEvent {
  id: string;
  employeeId: string;
  companyId: string;
  officeId: string | null;
  eventType: string;
  eventTime: string;
  latitude: number | null;
  longitude: number | null;
  gpsAccuracyMeters: number | null;
  distanceFromOfficeMeters: number | null;
  faceMatch: boolean | null;
  faceMatchScore: number | null;
  verificationReference: string | null;
  idempotencyKey: string;
  source: string;
  createdAt: string;
}

export interface AttendanceHistoryParams {
  page?: number;
  size?: number;
}

export interface PageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
}

export type AttendanceStatus = "VERIFIED" | "REJECTED" | "DUPLICATE" | "NOT_STARTED";

export interface TodayAttendanceStatus {
  status: AttendanceStatus;
  checkInTime: string | null;
  checkOutTime: string | null;
  lastVerificationResult: VerificationResult | null;
}

export interface EmployeeProfile {
  id: string;
  email: string;
  role: string;
  companyId: string | null;
}
