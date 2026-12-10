import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/authState";
import AuthenticatedImage from "../components/common/AuthenticatedImage";
import { reauthenticateAdmin } from "../services/authService";
import { getMonthlyAttendance, getPendingAttendance, getTodayAttendance, reviewAttendance, type PendingAttendance } from "../services/kioskService";

function displayTime(value: unknown): string {
  if (!value) return "—";
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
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
    } catch { setError("Could not load attendance reports. Check the backend logs and try again."); }
    finally { setLoading(false); }
  }, [adminPanelToken, loadReports]);

  useEffect(() => {
    if (!adminPanelToken) return;
    let active = true;
    const load = () => {
      void loadReports(adminPanelToken).then(([todayData, pendingData, monthData]) => {
        if (active) { setToday(todayData); setPending(pendingData); setMonth(monthData); }
      }).catch(() => { if (active) setError("Could not load attendance reports. Check the backend logs and try again."); });
    };
    load();
    const timer = window.setInterval(load, 10_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [adminPanelToken, loadReports]);

  const unlock = async (event: React.FormEvent) => {
    event.preventDefault(); setError(null);
    try {
      const session = await reauthenticateAdmin(email, password);
      setPassword(""); setAdminPanelToken(session.token);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Administrator verification failed."); }
  };

  const decide = async (item: PendingAttendance, accept: boolean) => {
    if (!reviewReason.trim()) { setError("Enter a short reason before accepting or rejecting an attendance attempt."); return; }
    setError(null);
    try {
      if (!adminPanelToken) return;
      await reviewAttendance(item.id, accept, reviewReason.trim(), adminPanelToken);
      setReviewReason(""); await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save review decision."); }
  };

  const handleLogout = () => { logout(); navigate("/login", { replace: true }); };

  return <main className="admin-panel-page">
    <header className="kiosk-header"><div><span className="eyebrow">MASHCOD ATTENDANCE</span><h1>Admin Panel</h1></div>
      <div className="kiosk-header-actions"><button className="button-secondary" onClick={() => navigate("/kiosk")}>Back to kiosk</button><button className="button-secondary" onClick={handleLogout}>Log out</button></div>
    </header>
    {!adminPanelToken ? <form className="panel reauth-panel" onSubmit={unlock}>
      <h2>Administrator verification required</h2><p>Enter the admin credentials again to open attendance reports and review failed captures.</p>
      <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" /></label>
      <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" /></label>
      {error && <p className="error-message" role="alert">{error}</p>}
      <button type="submit">Unlock admin panel</button>
    </form> : <>
      {error && <p className="error-message" role="alert">{error}</p>}
      <section className="panel"><div className="section-heading"><h2>Today’s attendance</h2><button className="button-secondary" disabled={loading} onClick={() => void refresh()}>Refresh</button></div>
        {today.length === 0 ? <p>No active employees found.</p> : <div className="table-scroll"><table><thead><tr><th>Employee</th><th>Check in</th><th>Check out</th></tr></thead><tbody>
          {today.map((row, i) => <tr key={`${String(row.employeecode ?? row.employeeCode ?? i)}`}><td>{String(row.fullname ?? row.fullName ?? "Employee")} ({String(row.employeecode ?? row.employeeCode ?? "")})</td><td>{displayTime(row.checkintime ?? row.checkInTime)}</td><td>{displayTime(row.checkouttime ?? row.checkOutTime)}</td></tr>)}
        </tbody></table></div>}
      </section>

      <section className="panel"><div className="section-heading"><div><h2>Pending attendance review ({pending.length})</h2><p>Refreshes automatically every 10 seconds.</p></div><button className="button-secondary" disabled={loading} onClick={() => void refresh()}>Refresh reviews</button></div>
        {pending.length === 0 ? <p>No failed attendance attempts are waiting for review.</p> : <div className="review-list">{pending.map((item) => <article className="review-card" key={item.id}>
          <div className="review-heading"><div><h3>{item.employeeName}</h3><p>{item.employeeCode} · {item.eventType.replace("_", " ")}</p></div><div><strong>{item.eventDate}</strong><p>{displayTime(item.eventTime)}</p></div></div>
          <div className="review-images"><figure><AuthenticatedImage src={item.enrolledPhotoUrl} alt={`Registered photo of ${item.employeeName}`} /><figcaption>Registered photo</figcaption></figure>
            <figure><AuthenticatedImage src={item.capturedPhotoUrl} alt={`Captured attendance photo for ${item.employeeName}`} adminPanelToken={adminPanelToken ?? undefined} /><figcaption>Captured photo</figcaption></figure></div>
          <dl className="review-times"><div><dt>Check-in time</dt><dd>{displayTime(item.checkInTime)}</dd></div><div><dt>Check-out time</dt><dd>{displayTime(item.checkOutTime)}</dd></div><div><dt>Reason</dt><dd>{item.reasonCode ?? "Verification failed"}</dd></div><div><dt>Similarity</dt><dd>{item.similarity === null ? "—" : `${(item.similarity * 100).toFixed(1)}%`}</dd></div></dl>
          <div className="review-actions"><button type="button" onClick={() => void decide(item, true)}>Accept attendance</button><button type="button" className="button-danger" onClick={() => void decide(item, false)}>Reject attendance</button></div>
        </article>)}</div>}
        <label>Review reason<input value={reviewReason} onChange={(e) => setReviewReason(e.target.value)} maxLength={500} placeholder="Required for an audit record" /></label>
      </section>

      <section className="panel"><h2>This month’s attendance and working hours</h2>
        <div className="table-scroll"><table><thead><tr><th>Employee</th><th>Check-in days</th><th>Check-out days</th><th>Working hours</th></tr></thead><tbody>
          {month.map((row, i) => <tr key={`${String(row.employeecode ?? row.employeeCode ?? i)}`}><td>{String(row.fullname ?? row.fullName ?? "Employee")} ({String(row.employeecode ?? row.employeeCode ?? "")})</td><td>{String(row.checkindays ?? row.checkInDays ?? 0)}</td><td>{String(row.checkoutdays ?? row.checkOutDays ?? 0)}</td><td>{Number(row.workinghours ?? row.workingHours ?? 0).toFixed(2)}</td></tr>)}
        </tbody></table></div>
      </section>
    </>}
  </main>;
}
