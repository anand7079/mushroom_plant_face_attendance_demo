import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/authState";
import AuthenticatedImage from "../components/common/AuthenticatedImage";
import ServiceStatus from "../components/auth/ServiceStatus";
import CameraPreview from "../components/attendance/CameraPreview";
import { useCamera } from "../hooks/useCamera";
import { getEmployeeAttendanceState, getKioskCaptureResult, listKioskEmployees, submitKioskCapture, type KioskAttendanceResult, type KioskEmployee } from "../services/kioskService";
import { generateIdempotencyKey, blobToFile } from "../types/capture";

export default function KioskPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [employees, setEmployees] = useState<KioskEmployee[]>([]);
  const [selected, setSelected] = useState<KioskEmployee | null>(null);
  const [result, setResult] = useState<KioskAttendanceResult | null>(null);
  const [loadingEmployees, setLoadingEmployees] = useState(true);
  const [busy, setBusy] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [clock, setClock] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const employeeRetryTimer = useRef<number | null>(null);
  const employeeRequestInFlight = useRef(false);
  const refreshEmployeesRef = useRef<(force?: boolean) => void>(() => undefined);
  const reloadAfterCurrentRequest = useRef(false);
  const recoveryInFlight = useRef(false);
  const pageActive = useRef(true);
  const [{ stream, error: cameraError, isActive, facingMode, videoRef }, { start, stop, capture, switchCamera }] = useCamera();

  const openCamera = useCallback(async () => {
    if (cameraStarting || isActive) return;
    setCameraStarting(true);
    try { await start("user"); }
    finally { setCameraStarting(false); }
  }, [cameraStarting, isActive, start]);

  const toggleCamera = useCallback(async () => {
    if (cameraStarting || !isActive) return;
    setCameraStarting(true);
    try { await switchCamera(); }
    finally { setCameraStarting(false); }
  }, [cameraStarting, isActive, switchCamera]);

  const closeCapture = useCallback(() => {
    stop(); setSelected(null); setResult(null); setError(null); setCameraStarting(false);
  }, [stop]);

  const refreshEmployees = useCallback(async (force = false) => {
    if (employeeRequestInFlight.current) {
      if (force) reloadAfterCurrentRequest.current = true;
      return;
    }
    employeeRequestInFlight.current = true;
    if (employeeRetryTimer.current !== null) window.clearTimeout(employeeRetryTimer.current);
    employeeRetryTimer.current = null;
    setLoadingEmployees(true);
    setError(null);
    try {
      const items = await listKioskEmployees();
      if (pageActive.current) setEmployees(items);
    }
    catch {
      if (pageActive.current) {
        setError("Could not load employees yet. The kiosk will retry when the server is available.");
        employeeRetryTimer.current = window.setTimeout(() => refreshEmployeesRef.current(), 8000);
      }
    } finally {
      employeeRequestInFlight.current = false;
      if (pageActive.current) setLoadingEmployees(false);
      if (pageActive.current && reloadAfterCurrentRequest.current) {
        reloadAfterCurrentRequest.current = false;
        if (employeeRetryTimer.current !== null) window.clearTimeout(employeeRetryTimer.current);
        employeeRetryTimer.current = window.setTimeout(() => refreshEmployeesRef.current(), 0);
      }
    }
  }, []);
  refreshEmployeesRef.current = (force = false) => { void refreshEmployees(force); };

  const handleJavaUp = useCallback(() => { void refreshEmployees(true); }, [refreshEmployees]);

  useEffect(() => {
    pageActive.current = true;
    void refreshEmployees();
    return () => {
      pageActive.current = false;
      if (employeeRetryTimer.current !== null) window.clearTimeout(employeeRetryTimer.current);
      stop();
    };
  }, [refreshEmployees, stop]);

  useEffect(() => {
    if (result?.status !== "PENDING_REVIEW") return;
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [result]);

  useEffect(() => {
    if (loadingEmployees || recoveryInFlight.current) return;
    const saved = sessionStorage.getItem("kiosk-attendance-recovery");
    if (!saved) return;
    let pending: { employeeId: string; idempotencyKey: string };
    try { pending = JSON.parse(saved) as { employeeId: string; idempotencyKey: string }; }
    catch { sessionStorage.removeItem("kiosk-attendance-recovery"); return; }
    if (!pending.employeeId || !pending.idempotencyKey) {
      sessionStorage.removeItem("kiosk-attendance-recovery");
      return;
    }
    recoveryInFlight.current = true;
    setError("Checking for a saved attendance result from the previous connection…");
    void (async () => {
      try {
        for (let attempt = 0; attempt < 30 && pageActive.current; attempt += 1) {
          try {
            const recovered = await getKioskCaptureResult(pending.employeeId, pending.idempotencyKey);
            const employee = employees.find((item) => item.id === pending.employeeId);
            if (employee) {
              setSelected(employee);
              setResult(recovered);
              setError(null);
              sessionStorage.removeItem("kiosk-attendance-recovery");
              await refreshEmployees(true);
              return;
            }
          } catch { /* Java may still be starting or the original capture may still be saving. */ }
          await new Promise((resolve) => window.setTimeout(resolve, 4000));
        }
        if (pageActive.current) setError("The previous attendance result is not available yet. Keep this page open or refresh to check again.");
      } finally { recoveryInFlight.current = false; }
    })();
  }, [employees, loadingEmployees, refreshEmployees]);

  useEffect(() => {
    if (!selected) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) closeCapture();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [selected, busy, closeCapture]);

  const selectEmployee = async (employee: KioskEmployee) => {
    setError(null);
    setResult(null);
    try {
      const state = await getEmployeeAttendanceState(employee.id);
      if (!state.captureAllowed) {
        setSelected(employee);
        setResult({ status: state.state as KioskAttendanceResult["status"], eventType: state.nextEventType,
          faceMatch: null, similarity: null, eligibleAt: state.eligibleAt, retryUntil: null, eventTime: null,
          reasonCode: state.state, pendingReview: state.state === "REVIEW_PENDING" });
        return;
      }
      setSelected({ ...employee, nextEventType: state.nextEventType, eligibleAt: state.eligibleAt,
        checkInTime: state.checkInTime, checkOutTime: state.checkOutTime, captureAllowed: state.captureAllowed,
        attendanceState: state.state, dayComplete: state.state === "DAY_COMPLETE" });
      await openCamera();
    } catch { setError("Unable to check this employee's attendance eligibility."); }
  };

  const submit = async () => {
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      const image = await capture();
      if (!image) throw new Error("Camera is not ready. Wait for the preview and try again.");
      const file = blobToFile(image, `attendance-${Date.now()}.jpg`);
      stop();
      const idempotencyKey = generateIdempotencyKey();
      sessionStorage.setItem("kiosk-attendance-recovery", JSON.stringify({ employeeId: selected.id, idempotencyKey }));
      const response = await submitKioskCapture(selected.id, file, idempotencyKey);
      setResult(response);
      sessionStorage.removeItem("kiosk-attendance-recovery");
      if (["VERIFIED", "PENDING_REVIEW", "REJECTED"].includes(response.status)) await refreshEmployees();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Attendance could not be submitted.");
    } finally { setBusy(false); }
  };

  const handleLogout = () => { logout(); navigate("/login", { replace: true }); };

  return (
    <main className="kiosk-page">
      <header className="kiosk-header">
        <div><span className="eyebrow">MASHCOD ATTENDANCE</span><h1>Choose your photo</h1></div>
        <div className="kiosk-header-actions">
          <span>{user?.email}</span>
          <button type="button" className="button-secondary" onClick={() => navigate("/admin-panel")}>Admin Panel</button>
          <button type="button" className="button-secondary" onClick={handleLogout}>Log out</button>
        </div>
      </header>

      <ServiceStatus onJavaUp={handleJavaUp} />

      {error && <p className="error-message" role="alert">{error}</p>}
      {loadingEmployees ? <p className="panel">Loading employees…</p> : error && employees.length === 0 ?
        <p className="panel">Kiosk employees could not be loaded yet. Retrying automatically…</p> : employees.length === 0 ?
        <p className="panel">No employees are enrolled with a kiosk photo yet. Enroll or re-enroll their faces from Employee Management.</p> :
        <section className="kiosk-grid" aria-label="Employees">
          {employees.map((employee) => (
            <button className="kiosk-employee-card" type="button" key={employee.id} onClick={() => void selectEmployee(employee)}>
              <span className="kiosk-number">{employee.displayNumber}</span>
              <AuthenticatedImage src={employee.enrolledPhotoUrl} alt={`Enrolled photo of ${employee.fullName}`} className="kiosk-photo" />
              <strong>{employee.fullName}</strong>
              <span>{employee.employeeCode}</span>
              <small>{employee.dayComplete ? "Attendance complete" : !employee.captureAllowed
                ? employee.attendanceState === "REVIEW_PENDING" ? "Pending admin review"
                  : employee.eligibleAt ? `Available ${new Date(employee.eligibleAt).toLocaleTimeString()}` : "Not available yet"
                : employee.attendanceState === "RETRY_WINDOW" ? "Retry check in"
                  : employee.nextEventType === "CHECK_OUT" ? "Check out" : "Check in"}</small>
            </button>
          ))}
        </section>}

      {selected && <div className="kiosk-modal-backdrop">
        <section className={`kiosk-modal ${result ? "kiosk-result-modal" : "kiosk-capture"} ${result ? result.status === "VERIFIED" ? "kiosk-result-success" : result.status === "PENDING_REVIEW" || result.status === "REJECTED" ? "kiosk-result-failed" : "kiosk-result-wait" : "panel"}`}
          role="dialog" aria-modal="true" aria-labelledby="kiosk-modal-title">
          <div className="kiosk-selected"><AuthenticatedImage src={selected.enrolledPhotoUrl} alt={`Enrolled photo of ${selected.fullName}`} className="kiosk-selected-photo" />
            <div><h2 id="kiosk-modal-title">{selected.fullName}</h2><p>{selected.employeeCode} · {result?.eventType ?? selected.nextEventType}</p></div></div>
          {!result ? <>
            <CameraPreview stream={stream} error={cameraError} isActive={isActive} videoRef={videoRef} className="kiosk-camera" />
            {busy && <p role="status" aria-live="polite">Checking attendance. This can take a few minutes while services start.</p>}
            <div className="kiosk-actions">
              {!isActive && !busy && <button type="button" disabled={cameraStarting} onClick={() => void openCamera()}>{cameraStarting ? "Starting camera…" : cameraError ? "Try camera again" : "Open camera"}</button>}
              {isActive && <button type="button" className="button-secondary" disabled={cameraStarting || busy} onClick={() => void toggleCamera()}>
                {cameraStarting ? "Switching camera…" : `Switch to ${facingMode === "user" ? "back" : "front"} camera`}
              </button>}
              <button type="button" disabled={!isActive || busy || cameraStarting} onClick={() => void submit()}>{busy ? "Waiting for result…" : "Take attendance photo"}</button>
              <button type="button" className="button-secondary" disabled={busy} onClick={closeCapture}>Cancel</button>
            </div>
          </> : <div role="status">
            <div className="kiosk-result-icon" aria-hidden="true">{result.status === "VERIFIED" ? "✓" : result.status === "PENDING_REVIEW" || result.status === "REJECTED" ? "×" : "⌛"}</div>
            <h2>{result.status === "VERIFIED" ? `${result.eventType === "CHECK_IN" ? "Check in" : "Check out"} recorded` : result.status === "PENDING_REVIEW" ? "Verification failed" : result.status === "REJECTED" ? "Attempt rejected" : result.status.replaceAll("_", " ")}</h2>
            <p>{result.status === "VERIFIED" ? "Attendance recorded successfully." : result.status === "PENDING_REVIEW" ? `This attempt has been sent to the administrator for review. Retry before ${result.retryUntil ? new Date(result.retryUntil).toLocaleTimeString() : "the retry window ends"}.` : result.status === "REJECTED" ? "The administrator rejected this attempt. You can submit this attendance action again today." : result.reasonCode === "TOO_EARLY" || result.status === "RETRY_WINDOW_CLOSED" ? `Next action available ${result.eligibleAt ? new Date(result.eligibleAt).toLocaleString() : "later"}.` : result.reasonCode || "Please ask the administrator."}</p>
            <div className="kiosk-actions">
              {result.status === "PENDING_REVIEW" && result.retryUntil && clock < new Date(result.retryUntil).getTime() && <button type="button" onClick={() => { setResult(null); void openCamera(); }}>Try again</button>}
              {result.status === "PENDING_REVIEW" && result.retryUntil && clock >= new Date(result.retryUntil).getTime() && <p>Retry window closed. The administrator will review this attempt.</p>}
              <button type="button" className="button-secondary" onClick={closeCapture}>Back to employees</button>
            </div>
          </div>}
        </section>
      </div>}
    </main>
  );
}
