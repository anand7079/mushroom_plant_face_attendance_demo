import axios from "axios";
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
  status: "VERIFIED" | "PENDING_REVIEW" | "REJECTED" | "DUPLICATE" | "TOO_EARLY" | "RETRY_WINDOW_CLOSED" | "REVIEW_PENDING" | "DAY_COMPLETE";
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

export interface EmployeeOption {
  id: string;
  employeeCode: string;
  fullName: string;
}

export interface KioskEmployeeCreate {
  employeeCode: string;
  fullName: string;
  department?: string;
  designation?: string;
  joiningDate: string;
  rateType?: "HOURLY" | "DAILY";
  rateAmount?: number;
}

export interface PayrollRecord {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  dateFrom: string;
  dateTo: string;
  hoursWorked: number;
  hourlyRate: number;
  totalAmount: number;
  daysWorked: number;
  dailyRate: number;
  dailyAmount: number;
  createdAt: string | null;
}

export async function listKioskEmployees(): Promise<KioskEmployee[]> {
  const response = await apiClient.get<KioskEmployee[]>("/api/v1/admin/kiosk/employees", { timeout: 120_000 });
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
  for (let attempt = 0; ; attempt += 1) {
    try {
      const response = await apiClient.post<KioskAttendanceResult>(
        `/api/v1/attendance/kiosk/${employeeId}/capture`, form,
        { headers: { "Content-Type": "multipart/form-data" }, timeout: 300_000 },
      );
      return response.data;
    } catch (error) {
      const transient = axios.isAxiosError(error)
        && (!error.response || [502, 503, 504].includes(error.response.status ?? 0));
      if (!transient || attempt >= 2) throw error;
      await new Promise((resolve) => window.setTimeout(resolve, attempt === 0 ? 1500 : 4000));
      // The server may have completed attendance even if its response was lost.
      // Reuse the same key so Java returns that saved result instead of recording twice.
    }
  }
}

export async function getKioskCaptureResult(employeeId: string, idempotencyKey: string): Promise<KioskAttendanceResult> {
  const response = await apiClient.get<KioskAttendanceResult>(
    `/api/v1/attendance/kiosk/${employeeId}/capture-result/${encodeURIComponent(idempotencyKey)}`,
    { timeout: 30_000 },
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

export async function getAttendanceForDate(date: string, employeeId: string | null, adminPanelToken: string): Promise<Record<string, unknown>[]> {
  const query = new URLSearchParams({ date });
  if (employeeId) query.set("employeeId", employeeId);
  return (await apiClient.get<Record<string, unknown>[]>(`/api/v1/attendance/kiosk/by-date?${query.toString()}`, {
    headers: { "X-Admin-Panel-Token": adminPanelToken },
  })).data;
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

export async function getEmployeeOptions(adminPanelToken: string): Promise<EmployeeOption[]> {
  return (await apiClient.get<EmployeeOption[]>("/api/v1/admin/kiosk/employee-options", { headers: { "X-Admin-Panel-Token": adminPanelToken } })).data;
}

export async function createKioskEmployee(request: KioskEmployeeCreate, photo: File | null, adminPanelToken: string): Promise<{ employee: { id: string; employeeCode: string; fullName: string }; faceEnrolled: boolean }> {
  const form = new FormData();
  form.append("employee", new Blob([JSON.stringify(request)], { type: "application/json" }));
  if (photo) form.append("file", photo);
  return (await apiClient.post("/api/v1/admin/kiosk/employees", form, {
    headers: { "X-Admin-Panel-Token": adminPanelToken }, timeout: 300_000,
  })).data;
}

export async function replaceEmployeePhoto(employeeId: string, photo: File, adminPanelToken: string): Promise<void> {
  const form = new FormData();
  form.append("file", photo);
  await apiClient.post(`/api/v1/admin/kiosk/employees/${employeeId}/photo`, form, {
    headers: { "X-Admin-Panel-Token": adminPanelToken },
    timeout: 300_000,
  });
}

export async function removeEmployeeAndDownloadPayroll(employeeId: string, employeeCode: string, adminPanelToken: string): Promise<void> {
  const response = await apiClient.post<Blob>(`/api/v1/admin/kiosk/employees/${employeeId}/remove`, null, {
    headers: { "X-Admin-Panel-Token": adminPanelToken },
    responseType: "blob",
  });
  const blob = new Blob([response.data], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${employeeCode.replace(/[^a-zA-Z0-9_-]/g, "_")}_last_30_days_payroll.pdf`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function markManualAttendance(request: { employeeId: string; workDate: string; checkInTime: string; checkOutTime: string }, adminPanelToken: string): Promise<{ employeeCode: string; fullName: string; workDate: string; checkInTime: string; checkOutTime: string; replacedIncompleteAttendance: boolean }> {
  return (await apiClient.post("/api/v1/attendance/kiosk/manual", request, { headers: { "X-Admin-Panel-Token": adminPanelToken } })).data;
}

export async function generatePayroll(request: { employeeId: string; dateFrom: string; dateTo: string }, adminPanelToken: string): Promise<PayrollRecord> {
  return (await apiClient.post<PayrollRecord>("/api/v1/attendance/kiosk/payroll", request, { headers: { "X-Admin-Panel-Token": adminPanelToken } })).data;
}

export interface AttendanceDay {
  date: string; employeeId: string; employeeCode: string; fullName: string;
  checkInTime: string | null; checkOutTime: string | null; status: string;
}

export async function getAttendanceRange(employeeId: string, dateFrom: string, dateTo: string, token: string): Promise<AttendanceDay[]> {
  return (await apiClient.get<AttendanceDay[]>("/api/v1/attendance/kiosk/range", {
    params: { employeeId, dateFrom, dateTo }, headers: { "X-Admin-Panel-Token": token },
  })).data;
}

export interface PaymentEntry {
  id: string; paidFrom: string; paidThrough: string; amount: number; hourlyRate: number; dailyRate: number; createdAt: string;
}
export interface PaymentStatus {
  employeeId: string; employeeCode: string; employeeName: string; lastPayment: PaymentEntry | null;
  initialPaidThrough: string | null;
  unpaidDays: number; unpaidHours: number; status: "UNPAID" | "NO_DUE";
}
export interface PaymentDue {
  employeeId: string; from: string; through: string; hoursWorked: number; daysWorked: number;
  hourlyRate: number; dailyRate: number; hourlyAmount: number; dailyAmount: number; lastPayment: PaymentEntry | null;
}
export interface PaymentRequest {
  employeeId: string; paidThrough: string; amount?: number;
}
export interface EmployeeRate {
  employeeId: string; employeeCode: string; employeeName: string; rateType: "HOURLY" | "DAILY";
  hourlyRate: number; dailyRate: number; initialPaidThrough: string | null;
}
export async function getEmployeeRate(id: string, token: string): Promise<EmployeeRate> {
  return (await apiClient.get<EmployeeRate>(`/api/v1/attendance/kiosk/employees/${id}/rate`, {
    headers: { "X-Admin-Panel-Token": token },
  })).data;
}
export async function updateEmployeeRate(id: string, rateType: "HOURLY" | "DAILY", amount: number, token: string): Promise<EmployeeRate> {
  return (await apiClient.put<EmployeeRate>(`/api/v1/attendance/kiosk/employees/${id}/rate`, { rateType, amount }, {
    headers: { "X-Admin-Panel-Token": token },
  })).data;
}
export async function getPaymentStatus(token: string, employeeId?: string): Promise<PaymentStatus[]> {
  return (await apiClient.get<PaymentStatus[]>("/api/v1/attendance/kiosk/payments", {
    params: employeeId ? { employeeId } : undefined, headers: { "X-Admin-Panel-Token": token },
  })).data;
}

export async function downloadAttendanceBackup(days: number, token: string): Promise<void> {
  const response = await apiClient.get<Blob>("/api/v1/attendance/kiosk/backup-report", {
    params: { days }, responseType: "blob", timeout: 120_000,
    headers: { "X-Admin-Panel-Token": token },
  });
  const disposition = String(response.headers["content-disposition"] ?? "");
  const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? `attendance-report-last-${days}-days.pdf`;
  const url = URL.createObjectURL(response.data);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export async function checkPaymentDue(request: PaymentRequest, token: string): Promise<PaymentDue> {
  return (await apiClient.post<PaymentDue>("/api/v1/attendance/kiosk/payments/due", request, {
    headers: { "X-Admin-Panel-Token": token },
  })).data;
}
export async function markPayment(request: PaymentRequest, token: string): Promise<PaymentEntry> {
  return (await apiClient.post<PaymentEntry>("/api/v1/attendance/kiosk/payments", request, {
    headers: { "X-Admin-Panel-Token": token },
  })).data;
}

export async function listPayrollRecords(adminPanelToken: string): Promise<PayrollRecord[]> {
  return (await apiClient.get<PayrollRecord[]>("/api/v1/attendance/kiosk/payroll", { headers: { "X-Admin-Panel-Token": adminPanelToken } })).data;
}
