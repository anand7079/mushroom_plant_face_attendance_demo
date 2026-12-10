import { apiClient } from "./apiClient";

export interface KioskEmployee {
  id: string;
  employeeCode: string;
  fullName: string;
  displayNumber: number;
  enrolledPhotoUrl: string;
  nextEventType: "CHECK_IN" | "CHECK_OUT";
  eligibleAt: string | null;
  checkInTime: string | null;
  checkOutTime: string | null;
  dayComplete: boolean;
  captureAllowed: boolean;
  attendanceState: string;
}

export interface KioskAttendanceResult {
  status: "VERIFIED" | "PENDING_REVIEW" | "DUPLICATE" | "TOO_EARLY" | "RETRY_WINDOW_CLOSED" | "REVIEW_PENDING" | "DAY_COMPLETE";
  eventType: "CHECK_IN" | "CHECK_OUT" | null;
  faceMatch: boolean | null;
  similarity: number | null;
  eligibleAt: string | null;
  retryUntil: string | null;
  eventTime: string | null;
  reasonCode: string | null;
  pendingReview: boolean;
}

export interface KioskAttendanceState {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  nextEventType: "CHECK_IN" | "CHECK_OUT";
  eligibleAt: string | null;
  captureAllowed: boolean;
  state: string;
  checkInTime: string | null;
  checkOutTime: string | null;
  workDate: string;
}

export interface PendingAttendance {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  eventType: "CHECK_IN" | "CHECK_OUT";
  eventDate: string;
  eventTime: string;
  reasonCode: string | null;
  faceMatch: boolean | null;
  similarity: number | null;
  checkInTime: string | null;
  checkOutTime: string | null;
  attemptCount: number;
  capturedPhotoUrl: string;
  enrolledPhotoUrl: string;
}

export async function listKioskEmployees(): Promise<KioskEmployee[]> {
  const response = await apiClient.get<KioskEmployee[]>("/api/v1/admin/kiosk/employees");
  return response.data;
}

export async function getKioskPhoto(url: string, adminPanelToken?: string): Promise<string> {
  const response = await apiClient.get<Blob>(url, { responseType: "blob", headers: adminPanelToken ? { "X-Admin-Panel-Token": adminPanelToken } : undefined });
  return URL.createObjectURL(response.data);
}

export async function submitKioskCapture(employeeId: string, file: File, idempotencyKey: string): Promise<KioskAttendanceResult> {
  const form = new FormData();
  form.append("file", file);
  form.append("idempotencyKey", idempotencyKey);
  const response = await apiClient.post<KioskAttendanceResult>(
    `/api/v1/attendance/kiosk/${employeeId}/capture`, form,
    { headers: { "Content-Type": "multipart/form-data" } },
  );
  return response.data;
}

export async function getEmployeeAttendanceState(employeeId: string): Promise<KioskAttendanceState> {
  const response = await apiClient.get<KioskAttendanceState>(`/api/v1/attendance/kiosk/${employeeId}/state`);
  return response.data;
}

export async function getTodayAttendance(adminPanelToken: string): Promise<Record<string, unknown>[]> {
  return (await apiClient.get<Record<string, unknown>[]>("/api/v1/attendance/kiosk/today", { headers: { "X-Admin-Panel-Token": adminPanelToken } })).data;
}

export async function getMonthlyAttendance(year: number, month: number, adminPanelToken: string): Promise<Record<string, unknown>[]> {
  return (await apiClient.get<Record<string, unknown>[]>(`/api/v1/attendance/kiosk/month?year=${year}&month=${month}`, { headers: { "X-Admin-Panel-Token": adminPanelToken } })).data;
}

export async function getPendingAttendance(adminPanelToken: string): Promise<PendingAttendance[]> {
  return (await apiClient.get<PendingAttendance[]>("/api/v1/attendance/kiosk/reviews", { headers: { "X-Admin-Panel-Token": adminPanelToken } })).data;
}

export async function reviewAttendance(id: string, accept: boolean, reason: string, adminPanelToken: string): Promise<void> {
  await apiClient.post(`/api/v1/attendance/kiosk/reviews/${id}/decision`, { accept, reason }, { headers: { "X-Admin-Panel-Token": adminPanelToken } });
}
