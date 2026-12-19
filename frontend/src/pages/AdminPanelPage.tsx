import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/authState";
import AuthenticatedImage from "../components/common/AuthenticatedImage";
import ServiceStatus from "../components/auth/ServiceStatus";
import AdminOperationsPanel from "../components/admin/AdminOperationsPanel";
import PaymentPanel from "../components/admin/PaymentPanel";
import RatePanel from "../components/admin/RatePanel";
import BackupPanel from "../components/admin/BackupPanel";
import { reauthenticateAdmin } from "../services/authService";
import { getApiErrorMessage } from "../services/apiClient";
import { getPendingAttendance, getTodayAttendance, getPaymentStatus, reviewAttendance,
  type PendingAttendance, type PaymentStatus } from "../services/kioskService";

type TodayFilter = "all" | "complete" | "incomplete" | "absent";
type PaymentFilter = "all" | "paid" | "unpaid" | "none";
const PAGE_SIZE = 15;
function dayStatus(row: Record<string, unknown>): Exclude<TodayFilter, "all"> {
  const checkIn = row.checkInTime ?? row.checkintime;
  const checkOut = row.checkOutTime ?? row.checkouttime;
  return !checkIn ? "absent" : checkOut ? "complete" : "incomplete";
}

function displayTime(value: unknown): string {
  if (!value) return "—";
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
}

function displayClock(value: unknown): string {
  if (!value) return "—";
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function isForbidden(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === 403;
}

function paymentKind(payment?: PaymentStatus): Exclude<PaymentFilter, "all"> | null {
  if (!payment) return null;
  return payment.status === "UNPAID" ? "unpaid" : payment.lastPayment ? "paid" : "none";
}

export default function AdminPanelPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState(user?.email ?? "");
  const [password, setPassword] = useState("");
  const [adminPanelToken, setAdminPanelToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [today, setToday] = useState<Record<string, unknown>[]>([]);
  const [todayFilter, setTodayFilter] = useState<TodayFilter>("all");
  const [todaySearch, setTodaySearch] = useState("");
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>("all");
  const [paymentRows, setPaymentRows] = useState<PaymentStatus[] | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paymentUpdated, setPaymentUpdated] = useState<Date | null>(null);
  const [page, setPage] = useState(0);
  const [selectedEmployee, setSelectedEmployee] = useState<string | undefined>();
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [rateMode, setRateMode] = useState<"view" | "update" | null>(null);
  const [backupOpen, setBackupOpen] = useState(false);
  const [pending, setPending] = useState<PendingAttendance[]>([]);
  const [reviewReason, setReviewReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [processingReviewId, setProcessingReviewId] = useState<string | null>(null);
  const [adminAction, setAdminAction] = useState<"attendance" | "employee" | "payroll" | "lookup" | null>(null);

  const loadReports = useCallback(async (token: string) => {
    return Promise.all([
      getTodayAttendance(token), getPendingAttendance(token),
    ]);
  }, []);

  const loadPayments = useCallback(async () => {
    if (!adminPanelToken) return;
    try {
      setPaymentRows(await getPaymentStatus(adminPanelToken));
      setPaymentUpdated(new Date());
      setPaymentError(null);
    } catch (cause) {
      setPaymentError(getApiErrorMessage(cause, "Payment statuses could not be loaded."));
    }
  }, [adminPanelToken]);

  useEffect(() => {
    if (!adminPanelToken) return;
    let active = true;
    const load = () => {
      void getPaymentStatus(adminPanelToken).then(rows => {
        if (active) { setPaymentRows(rows); setPaymentUpdated(new Date()); setPaymentError(null); }
      }).catch(cause => {
        if (active) setPaymentError(getApiErrorMessage(cause, "Payment statuses could not be loaded."));
      });
    };
    load();
    const timer = window.setInterval(load, 60_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [adminPanelToken, loadPayments]);

  const refresh = useCallback(async () => {
    if (!adminPanelToken) return;
    setLoading(true);
    try {
      const [todayData, pendingData] = await loadReports(adminPanelToken);
      setToday(todayData); setPending(pendingData);
      void loadPayments();
      setError(null);
    } catch (cause) {
      if (isForbidden(cause)) {
        setAdminPanelToken(null);
        setError("Admin panel authorization expired. Enter the admin credentials again.");
      } else setError(getApiErrorMessage(cause, "Could not load attendance reports. Check the backend logs and try again."));
    }
    finally { setLoading(false); }
  }, [adminPanelToken, loadReports, loadPayments]);

  const onPanelAuthorizationExpired = useCallback(() => {
    setAdminPanelToken(null);
    setError("Admin panel authorization expired. Enter the admin credentials again.");
  }, []);

  useEffect(() => {
    if (!adminPanelToken) return;
    let active = true;
    const load = () => {
      void loadReports(adminPanelToken).then(([todayData, pendingData]) => {
        if (active) { setToday(todayData); setPending(pendingData); }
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
  const presentToday = today.filter(row => dayStatus(row) === "complete").length;
  const incompleteToday = today.filter(row => dayStatus(row) === "incomplete").length;
  const absentToday = today.filter(row => dayStatus(row) === "absent").length;
  const paymentById = new Map((paymentRows ?? []).map(row => [row.employeeId, row]));
  const paidCount = paymentRows?.filter(row => paymentKind(row) === "paid").length;
  const unpaidCount = paymentRows?.filter(row => paymentKind(row) === "unpaid").length;
  const filtered = today.filter(row =>
    (todayFilter === "all" || dayStatus(row) === todayFilter)
    && (paymentFilter === "all" || paymentKind(paymentById.get(String(row.employeeId))) === paymentFilter)
    && `${row.fullName ?? row.fullname ?? ""} ${row.employeeCode ?? row.employeecode ?? ""}`.toLowerCase().includes(todaySearch.trim().toLowerCase()));
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const visible = filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);
  const showToday = (filter: TodayFilter, pay: PaymentFilter = "all") => {
    setTodayFilter(filter);
    setPaymentFilter(pay);
    setTodaySearch("");
    setPage(0);
    document.getElementById("today-attendance")?.scrollIntoView({ behavior: "smooth" });
  };
  const openPaymentFor = (id: string) => { setSelectedEmployee(id); setPaymentOpen(true); };
  const openAttendanceFor = (id: string) => { setSelectedEmployee(id); setAdminAction("attendance"); };

  return <main className="admin-panel-page">
    <header className="kiosk-header admin-dashboard-header"><div><span className="eyebrow">MASHCOD ATTENDANCE</span><h1>Admin Dashboard</h1><p>Manage today’s attendance, employees, reviews, and payroll.</p></div>
      <div className="admin-header-actions">
        <button type="button" onClick={() => { setSelectedEmployee(undefined); setAdminAction("attendance"); }}>Mark attendance</button>
        <button type="button" onClick={() => setAdminAction("employee")}>Add employee / update photo</button>
        <button type="button" onClick={() => setAdminAction("payroll")}>Generate payroll</button>
        <button type="button" onClick={() => { setSelectedEmployee(undefined); setPaymentOpen(true); }}>Payment</button>
        <button type="button" className="button-secondary" onClick={() => setRateMode("view")}>View rate</button>
        <button type="button" className="button-secondary" onClick={() => setRateMode("update")}>Update rate</button>
        <button type="button" className="button-secondary" onClick={() => setBackupOpen(true)}>Take backup</button>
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
        <button className="admin-summary-card" onClick={() => showToday("all")}><span>Active employees</span><strong>{today.length}</strong><small>View all employees</small></button>
        <button className="admin-summary-card summary-green" onClick={() => showToday("complete")}><span>Present today</span><strong>{presentToday}</strong><small>Check-in and check-out recorded</small></button>
        <button className="admin-summary-card summary-amber" onClick={() => showToday("incomplete")}><span>Incomplete today</span><strong>{incompleteToday}</strong><small>Needs check-out</small></button>
        <button className="admin-summary-card summary-amber" onClick={() => showToday("absent")}><span>Absent today</span><strong>{absentToday}</strong><small>No check-in recorded</small></button>
        <button className="admin-summary-card summary-blue" onClick={() => document.getElementById("pending-reviews")?.scrollIntoView({ behavior: "smooth" })}><span>Pending review</span><strong>{pending.length}</strong><small>Failed attendance groups</small></button>
        <button className="admin-summary-card summary-green" onClick={() => showToday("all", "paid")}><span>Paid / no due</span><strong>{paidCount ?? "—"}</strong><small>View paid employees</small></button>
        <button className="admin-summary-card summary-amber" onClick={() => showToday("all", "unpaid")}><span>Unpaid</span><strong>{unpaidCount ?? "—"}</strong><small>View employees with due days</small></button>
      </section>
      <div className="admin-dashboard-grid">
      <section id="today-attendance" className="panel admin-dashboard-section"><div className="section-heading"><div><h2>Employee overview</h2><p>Today’s attendance and current payment status</p></div><button className="button-secondary" disabled={loading} onClick={() => void refresh()}>Refresh</button></div>
        <div className="overview-filters">
          <label>Find employee<input value={todaySearch} onChange={e => { setTodaySearch(e.target.value); setPage(0); }} placeholder="Name or code" /></label>
          <label>Attendance<select value={todayFilter} onChange={e => { setTodayFilter(e.target.value as TodayFilter); setPage(0); }}>
            <option value="all">All attendance</option><option value="complete">Complete</option>
            <option value="incomplete">Incomplete</option><option value="absent">Absent</option>
          </select></label>
          <label>Payment<select value={paymentFilter} onChange={e => { setPaymentFilter(e.target.value as PaymentFilter); setPage(0); }}>
            <option value="all">All payments</option><option value="paid">Paid / no due</option>
            <option value="unpaid">Unpaid</option><option value="none">No payment / no due</option>
          </select></label>
          <button type="button" className="button-secondary" onClick={() => { setTodaySearch(""); setTodayFilter("all"); setPaymentFilter("all"); setPage(0); }}>Clear filters</button>
        </div>
        {paymentError && <p className="error-message" role="alert">{paymentError} <button className="button-secondary" onClick={() => void loadPayments()}>Retry</button></p>}
        {paymentUpdated && <p className="overview-count">Payment status updated at {paymentUpdated.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</p>}
        <p className="overview-count" aria-live="polite">Showing {filtered.length ? currentPage * PAGE_SIZE + 1 : 0}–{Math.min((currentPage + 1) * PAGE_SIZE, filtered.length)} of {filtered.length} employees</p>
        {filtered.length === 0 ? <p>No employees match these filters.</p> : <div className="table-scroll overview-table"><table><thead><tr><th>Employee</th><th>Check in</th><th>Check out</th><th>Attendance</th><th>Payment</th><th>Paid through</th><th>Action</th></tr></thead><tbody>
          {visible.map((row, i) => {
            const checkIn = row.checkintime ?? row.checkInTime;
            const checkOut = row.checkouttime ?? row.checkOutTime;
            const day = dayStatus(row);
            const status = day === "complete" ? "Present" : day === "incomplete" ? "Incomplete" : "Absent";
            const id = String(row.employeeId ?? "");
            const payment = paymentById.get(id);
            const kind = paymentKind(payment);
            const paymentLabel = kind === "paid" ? "Paid / no due" : kind === "unpaid" ? "Unpaid" : kind === "none" ? "No due" : "Loading";
            return <tr key={`${String(row.employeecode ?? row.employeeCode ?? i)}`}>
              <td><strong>{String(row.fullname ?? row.fullName ?? "Employee")}</strong><small className="employee-code">{String(row.employeecode ?? row.employeeCode ?? "")}</small></td>
              <td>{displayClock(checkIn)}</td><td>{displayClock(checkOut)}</td>
              <td><span className={`overview-badge badge-${day}`}>{status}</span></td>
              <td><span className={`overview-badge badge-${kind ?? "unknown"}`}>{paymentLabel}</span>
                {payment && payment.unpaidDays > 0 && <small className="employee-code">{payment.unpaidDays} unpaid day{payment.unpaidDays === 1 ? "" : "s"}</small>}</td>
              <td>{payment?.lastPayment?.paidThrough ?? payment?.initialPaidThrough ?? "—"}</td>
              <td><div className="overview-actions">
                {day !== "complete" && <button className="button-secondary button-small" disabled={!id} onClick={() => openAttendanceFor(id)}>Mark attendance</button>}
                {kind === "unpaid" && <button className="button-small" disabled={!id} onClick={() => openPaymentFor(id)}>Mark payment</button>}
              </div></td>
            </tr>;
          })}
        </tbody></table></div>}
        {pageCount > 1 && <nav className="overview-pagination" aria-label="Employee pages">
          <button className="button-secondary" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</button>
          <span>Page {currentPage + 1} of {pageCount}</span>
          <button className="button-secondary" disabled={currentPage + 1 >= pageCount} onClick={() => setPage(currentPage + 1)}>Next</button>
        </nav>}
      </section>

      <section id="pending-reviews" className="panel admin-dashboard-section"><div className="section-heading"><div><h2>Pending attendance review ({pending.length})</h2><p>Refreshes automatically every 10 seconds.</p></div><button className="button-secondary" disabled={loading} onClick={() => void refresh()}>Refresh reviews</button></div>
        {pending.length === 0 ? <p>No failed attendance attempts are waiting for review.</p> : <div className="review-list">{pending.map((item) => <article className="review-card" key={item.id}>
          <div className="review-heading"><div><h3>{item.employeeName}</h3><p>{item.employeeCode} · {item.eventType.replace("_", " ")}{item.attemptCount > 1 ? ` · ${item.attemptCount} failed attempts` : ""}</p></div><div><strong>{item.eventDate}</strong><p>First attempt: {displayTime(item.eventTime)}</p></div></div>
          <div className="review-images"><figure><AuthenticatedImage src={item.enrolledPhotoUrl} alt={`Registered photo of ${item.employeeName}`} /><figcaption>Registered photo</figcaption></figure>
            <figure><AuthenticatedImage src={item.capturedPhotoUrl} alt={`Captured attendance photo for ${item.employeeName}`} adminPanelToken={adminPanelToken ?? undefined} /><figcaption>Captured photo</figcaption></figure></div>
          <dl className="review-times"><div><dt>Check-in time</dt><dd>{displayTime(item.checkInTime)}</dd></div><div><dt>Check-out time</dt><dd>{displayTime(item.checkOutTime)}</dd></div><div><dt>Reason</dt><dd>{item.reasonCode ?? "Verification failed"}</dd></div><div><dt>Similarity</dt><dd>{item.similarity === null ? "—" : `${(item.similarity * 100).toFixed(1)}%`}</dd></div></dl>
          <div className="review-actions"><button type="button" disabled={processingReviewId !== null} onClick={() => void decide(item, true)}>{processingReviewId === item.id ? "Saving…" : "Accept attendance"}</button><button type="button" className="button-danger" disabled={processingReviewId !== null} onClick={() => void decide(item, false)}>{processingReviewId === item.id ? "Saving…" : "Reject attendance"}</button></div>
        </article>)}</div>}
        <label>Review reason (optional)<input value={reviewReason} onChange={(e) => setReviewReason(e.target.value)} maxLength={500} placeholder="A default reason is recorded if left blank" /></label>
      </section>

      </div>

      <AdminOperationsPanel key={selectedEmployee ?? "default"} adminPanelToken={adminPanelToken} onAuthorizationExpired={onPanelAuthorizationExpired} onAttendanceChanged={refresh} action={adminAction}
        initialEmployeeId={selectedEmployee} onClose={() => { setAdminAction(null); setSelectedEmployee(undefined); }} />
      {paymentOpen && <PaymentPanel token={adminPanelToken} initialEmployee={selectedEmployee} onSaved={() => void loadPayments()}
        onClose={() => { setPaymentOpen(false); setSelectedEmployee(undefined); }} />}
      {rateMode && <RatePanel token={adminPanelToken} mode={rateMode} onClose={() => setRateMode(null)} />}
      {backupOpen && <BackupPanel token={adminPanelToken} onClose={() => setBackupOpen(false)} />}
    </>}
  </main>;
}
