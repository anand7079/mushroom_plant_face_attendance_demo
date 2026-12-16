import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/authState";
import AuthenticatedImage from "../components/common/AuthenticatedImage";
import ServiceStatus from "../components/auth/ServiceStatus";
import AdminOperationsPanel from "../components/admin/AdminOperationsPanel";
import { reauthenticateAdmin } from "../services/authService";
import { getApiErrorMessage } from "../services/apiClient";
import { getMonthlyAttendance, getPendingAttendance, getTodayAttendance, reviewAttendance, type PendingAttendance } from "../services/kioskService";

function displayTime(value: unknown): string {
  if (!value) return "—";
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
}

function isForbidden(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === 403;
}

export default function AdminPanelPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState(user?.email ?? "");
  const [password, setPassword] = useState("");
  const [adminPanelToken, setAdminPanelToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [today, setToday] = useState<Record<string, unknown>[]>([]);
  const [month, setMonth] = useState<Record<string, unknown>[]>([]);
  const [pending, setPending] = useState<PendingAttendance[]>([]);
  const [reviewReason, setReviewReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [processingReviewId, setProcessingReviewId] = useState<string | null>(null);
  const [adminAction, setAdminAction] = useState<"attendance" | "employee" | "payroll" | "lookup" | null>(null);

  const loadReports = useCallback(async (token: string) => {
    const now = new Date();
    return Promise.all([
      getTodayAttendance(token), getPendingAttendance(token), getMonthlyAttendance(now.getFullYear(), now.getMonth() + 1, token),
    ]);
  }, []);

  const refresh = useCallback(async () => {
    if (!adminPanelToken) return;
    setLoading(true);
    try {
      const [todayData, pendingData, monthData] = await loadReports(adminPanelToken);
      setToday(todayData); setPending(pendingData); setMonth(monthData);
      setError(null);
    } catch (cause) {
      if (isForbidden(cause)) {
        setAdminPanelToken(null);
        setError("Admin panel authorization expired. Enter the admin credentials again.");
      } else setError(getApiErrorMessage(cause, "Could not load attendance reports. Check the backend logs and try again."));
    }
    finally { setLoading(false); }
  }, [adminPanelToken, loadReports]);

  const onPanelAuthorizationExpired = useCallback(() => {
    setAdminPanelToken(null);
    setError("Admin panel authorization expired. Enter the admin credentials again.");
  }, []);

  useEffect(() => {
    if (!adminPanelToken) return;
    let active = true;
    const load = () => {
      void loadReports(adminPanelToken).then(([todayData, pendingData, monthData]) => {
        if (active) { setToday(todayData); setPending(pendingData); setMonth(monthData); }
      }).catch((cause) => {
        if (active) {
          if (isForbidden(cause)) {
            setAdminPanelToken(null);
            setError("Admin panel authorization expired. Enter the admin credentials again.");
          } else setError(getApiErrorMessage(cause, "Could not load attendance reports. Check the backend logs and try again."));
        }
      });
    };
    load();
    const timer = window.setInterval(load, 10_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [adminPanelToken, loadReports]);

  const unlock = async (event: React.FormEvent) => {
    event.preventDefault();
    if (unlocking) return;
    setError(null); setUnlocking(true);
    try {
      const session = await reauthenticateAdmin(email, password);
      setPassword(""); setAdminPanelToken(session.token);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Administrator verification failed."); }
    finally { setUnlocking(false); }
  };

  const decide = async (item: PendingAttendance, accept: boolean) => {
    setError(null);
    setProcessingReviewId(item.id);
    try {
      if (!adminPanelToken) return;
      const reason = reviewReason.trim() || (accept ? "Attendance accepted by administrator" : "Attendance rejected by administrator");
      await reviewAttendance(item.id, accept, reason, adminPanelToken);
      setReviewReason(""); await refresh();
    } catch (cause) {
      if (isForbidden(cause)) {
        setAdminPanelToken(null);
        setError("Admin panel authorization expired. Enter the admin credentials again.");
      } else setError(getApiErrorMessage(cause, "Could not save review decision."));
    } finally { setProcessingReviewId(null); }
  };

  const handleLogout = () => { logout(); navigate("/login", { replace: true }); };
  const presentToday = today.filter((row) => Boolean(row.checkintime ?? row.checkInTime) && Boolean(row.checkouttime ?? row.checkOutTime)).length;
  const incompleteToday = today.filter((row) => Boolean(row.checkintime ?? row.checkInTime) !== Boolean(row.checkouttime ?? row.checkOutTime)).length;
  const monthHours = month.reduce((total, row) => total + Number(row.workinghours ?? row.workingHours ?? 0), 0);

  return <main className="admin-panel-page">
    <header className="kiosk-header admin-dashboard-header"><div><span className="eyebrow">MASHCOD ATTENDANCE</span><h1>Admin Dashboard</h1><p>Manage today’s attendance, employees, reviews, and payroll.</p></div>
      <div className="admin-header-actions">
        <button type="button" onClick={() => setAdminAction("attendance")}>Mark attendance</button>
        <button type="button" onClick={() => setAdminAction("employee")}>Add employee / update photo</button>
        <button type="button" onClick={() => setAdminAction("payroll")}>Generate payroll</button>
        <button type="button" className="button-secondary" onClick={() => setAdminAction("lookup")}>Check attendance</button>
        <button type="button" className="button-secondary" onClick={() => navigate("/kiosk")}>Back to kiosk</button>
        <button type="button" className="button-secondary" onClick={handleLogout}>Log out</button>
      </div>
    </header>
    <ServiceStatus />
    {!adminPanelToken ? <form className="panel reauth-panel" onSubmit={unlock}>
      <h2>Administrator verification required</h2><p>Enter the admin credentials again to open attendance reports and review failed captures.</p>
      <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" /></label>
      <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" /></label>
      {error && <p className="error-message" role="alert">{error}</p>}
      <button type="submit" disabled={unlocking}>{unlocking ? "Verifying credentials…" : "Unlock admin panel"}</button>
    </form> : <>
      {error && <p className="error-message" role="alert">{error}</p>}
      <section className="admin-summary-cards" aria-label="Attendance summary">
        <article className="admin-summary-card"><span>Active employees</span><strong>{today.length}</strong><small>In your company</small></article>
        <article className="admin-summary-card summary-green"><span>Complete today</span><strong>{presentToday}</strong><small>Check-in and check-out recorded</small></article>
        <article className="admin-summary-card summary-amber"><span>Incomplete today</span><strong>{incompleteToday}</strong><small>Needs check-out or admin correction</small></article>
        <article className="admin-summary-card summary-blue"><span>Pending review</span><strong>{pending.length}</strong><small>Failed attendance groups</small></article>
      </section>
      <div className="admin-dashboard-grid">
      <section className="panel admin-dashboard-section"><div className="section-heading"><div><h2>Today’s attendance</h2><p>Daily check-in and check-out status</p></div><button className="button-secondary" disabled={loading} onClick={() => void refresh()}>Refresh</button></div>
        {today.length === 0 ? <p>No active employees found.</p> : <div className="table-scroll"><table><thead><tr><th>Employee</th><th>Check in</th><th>Check out</th><th>Day status</th></tr></thead><tbody>
          {today.map((row, i) => {
            const checkIn = row.checkintime ?? row.checkInTime;
            const checkOut = row.checkouttime ?? row.checkOutTime;
            const status = checkIn && checkOut ? "Present" : checkIn || checkOut ? "Incomplete — absent for payroll" : "Absent";
            return <tr key={`${String(row.employeecode ?? row.employeeCode ?? i)}`}>
              <td>{String(row.fullname ?? row.fullName ?? "Employee")} ({String(row.employeecode ?? row.employeeCode ?? "")})</td>
              <td>{displayTime(checkIn)}</td><td>{displayTime(checkOut)}</td><td>{status}</td>
            </tr>;
          })}
        </tbody></table></div>}
      </section>

      <section className="panel admin-dashboard-section"><div className="section-heading"><div><h2>Pending attendance review ({pending.length})</h2><p>Refreshes automatically every 10 seconds.</p></div><button className="button-secondary" disabled={loading} onClick={() => void refresh()}>Refresh reviews</button></div>
        {pending.length === 0 ? <p>No failed attendance attempts are waiting for review.</p> : <div className="review-list">{pending.map((item) => <article className="review-card" key={item.id}>
          <div className="review-heading"><div><h3>{item.employeeName}</h3><p>{item.employeeCode} · {item.eventType.replace("_", " ")}{item.attemptCount > 1 ? ` · ${item.attemptCount} failed attempts` : ""}</p></div><div><strong>{item.eventDate}</strong><p>First attempt: {displayTime(item.eventTime)}</p></div></div>
          <div className="review-images"><figure><AuthenticatedImage src={item.enrolledPhotoUrl} alt={`Registered photo of ${item.employeeName}`} /><figcaption>Registered photo</figcaption></figure>
            <figure><AuthenticatedImage src={item.capturedPhotoUrl} alt={`Captured attendance photo for ${item.employeeName}`} adminPanelToken={adminPanelToken ?? undefined} /><figcaption>Captured photo</figcaption></figure></div>
          <dl className="review-times"><div><dt>Check-in time</dt><dd>{displayTime(item.checkInTime)}</dd></div><div><dt>Check-out time</dt><dd>{displayTime(item.checkOutTime)}</dd></div><div><dt>Reason</dt><dd>{item.reasonCode ?? "Verification failed"}</dd></div><div><dt>Similarity</dt><dd>{item.similarity === null ? "—" : `${(item.similarity * 100).toFixed(1)}%`}</dd></div></dl>
          <div className="review-actions"><button type="button" disabled={processingReviewId !== null} onClick={() => void decide(item, true)}>{processingReviewId === item.id ? "Saving…" : "Accept attendance"}</button><button type="button" className="button-danger" disabled={processingReviewId !== null} onClick={() => void decide(item, false)}>{processingReviewId === item.id ? "Saving…" : "Reject attendance"}</button></div>
        </article>)}</div>}
        <label>Review reason (optional)<input value={reviewReason} onChange={(e) => setReviewReason(e.target.value)} maxLength={500} placeholder="A default reason is recorded if left blank" /></label>
      </section>

      <section className="panel admin-dashboard-section"><div className="section-heading"><div><h2>This month</h2><p>{monthHours.toFixed(2)} completed working hours</p></div></div>
        <div className="table-scroll"><table><thead><tr><th>Employee</th><th>Check-in days</th><th>Check-out days</th><th>Working hours</th></tr></thead><tbody>
          {month.map((row, i) => <tr key={`${String(row.employeecode ?? row.employeeCode ?? i)}`}><td>{String(row.fullname ?? row.fullName ?? "Employee")} ({String(row.employeecode ?? row.employeeCode ?? "")})</td><td>{String(row.checkindays ?? row.checkInDays ?? 0)}</td><td>{String(row.checkoutdays ?? row.checkOutDays ?? 0)}</td><td>{Number(row.workinghours ?? row.workingHours ?? 0).toFixed(2)}</td></tr>)}
        </tbody></table></div>
      </section>
      </div>

      <AdminOperationsPanel adminPanelToken={adminPanelToken} onAuthorizationExpired={onPanelAuthorizationExpired} onAttendanceChanged={refresh} action={adminAction} onClose={() => setAdminAction(null)} />
    </>}
  </main>;
}
