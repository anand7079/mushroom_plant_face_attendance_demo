import { useEffect, useState, type FormEvent } from "react";
import { checkPaymentDue, getEmployeeOptions, getEmployeeRate, getPaymentStatus, markPayment,
  type EmployeeOption, type EmployeeRate, type PaymentDue, type PaymentStatus } from "../../services/kioskService";
import { getApiErrorMessage } from "../../services/apiClient";

interface Props { token: string; onClose: () => void; initialEmployee?: string; onSaved?: () => void }

function today() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

export default function PaymentPanel({ token, onClose, initialEmployee, onSaved }: Props) {
  const [mode, setMode] = useState<"check" | "mark">(initialEmployee ? "mark" : "check");
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [employee, setEmployee] = useState(initialEmployee ?? "");
  const [rows, setRows] = useState<PaymentStatus[] | null>(null);
  const [through, setThrough] = useState(today);
  const [rate, setRate] = useState<EmployeeRate | null>(null);
  const [amount, setAmount] = useState("");
  const [due, setDue] = useState<PaymentDue | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  useEffect(() => {
    let active = true;
    void getEmployeeOptions(token).then(data => { if (active) setEmployees(data); })
      .catch(e => { if (active) setError(getApiErrorMessage(e, "Could not load employees.")); });
    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    if (mode !== "check") return;
    let active = true;
    void getPaymentStatus(token).then(data => { if (active) setRows(data); })
      .catch(e => { if (active) setError(getApiErrorMessage(e, "Could not load payment statuses.")); });
    return () => { active = false; };
  }, [mode, token]);

  useEffect(() => {
    if (mode !== "mark" || !employee) return;
    let active = true;
    void getEmployeeRate(employee, token).then(data => { if (active) setRate(data); })
      .catch(e => { if (active) setError(getApiErrorMessage(e, "Could not load the saved rate.")); });
    return () => { active = false; };
  }, [mode, employee, token]);

  const invalidate = () => { setDue(null); setMessage(null); setError(null); };
  const changeMode = (value: "check" | "mark") => {
    setMode(value); setEmployee(""); setRate(null); setRows(null); invalidate(); setAmount("");
  };
  const check = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError(null); setMessage(null);
    try {
      if (mode === "check") setRows(await getPaymentStatus(token, employee || undefined));
      else setDue(await checkPaymentDue({ employeeId: employee, paidThrough: through }, token));
    } catch (e) { setError(getApiErrorMessage(e, "Could not check payment.")); }
    finally { setBusy(false); }
  };
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!due) return;
    setBusy(true); setError(null); setMessage(null);
    try {
      await markPayment({ employeeId: employee, paidThrough: through, amount: Number(amount) }, token);
      setMessage("Payment recorded through " + through + ".");
      setDue(null); setAmount("");
      onSaved?.();
    } catch (e) { setError(getApiErrorMessage(e, "Could not record payment.")); }
    finally { setBusy(false); }
  };
  const select = <label>Employee<select value={employee} required={mode === "mark"} onChange={e => {
    setEmployee(e.target.value); setRate(null); setRows(null); invalidate();
  }}><option value="">{mode === "check" ? "All employees" : "Select employee"}</option>
    {employees.map(e => <option key={e.id} value={e.id}>{e.employeeCode} — {e.fullName}</option>)}
  </select></label>;

  return <div className="admin-form-backdrop" onMouseDown={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
    <section className="admin-form-modal panel" role="dialog" aria-modal="true" aria-labelledby="payment-title">
      <header className="admin-form-modal-header"><div><span className="eyebrow">ADMIN TOOLS</span><h2 id="payment-title">Payments</h2></div>
        <button className="button-secondary" disabled={busy} onClick={onClose}>Close</button></header>
      <div className="admin-header-actions">
        <button type="button" className={mode === "check" ? "" : "button-secondary"} disabled={busy} onClick={() => changeMode("check")}>Check payment</button>
        <button type="button" className={mode === "mark" ? "" : "button-secondary"} disabled={busy} onClick={() => changeMode("mark")}>Mark payment</button>
      </div>
      {error && <p className="error-message" role="alert">{error}</p>}
      {message && <p className="success-message" role="status">{message}</p>}
      <form className="admin-operation-form" onSubmit={check}>
        {select}
        {mode === "mark" && <>
          <label>Payment through<input type="date" max={today()} required value={through} onChange={e => { setThrough(e.target.value); invalidate(); }} /></label>
          {rate && <p>Saved rates · Hourly {rate.hourlyRate.toFixed(2)} · Daily {rate.dailyRate.toFixed(2)}</p>}
        </>}
        <button disabled={busy}>{busy ? "Loading…" : mode === "check" ? "Check payment" : "Check due"}</button>
      </form>
      {mode === "check" && rows && <div className="lookup-results">
        <label>Filter employees<input value={filter} onChange={e => setFilter(e.target.value)} placeholder="Name or code" /></label>
        <label>Payment status<select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="all">All statuses</option><option value="unpaid">Unpaid</option>
          <option value="paid">Paid / no due</option><option value="none">No payment or due</option>
        </select></label>
        <div className="table-scroll"><table><thead><tr><th>Employee</th><th>Status</th><th>Paid through</th><th>Last amount</th><th>Payment date</th><th>Unpaid days</th></tr></thead><tbody>
          {rows.filter(r => (r.employeeCode + " " + r.employeeName).toLowerCase().includes(filter.toLowerCase())
            && (statusFilter === "all" || (statusFilter === "unpaid" && r.status === "UNPAID")
              || (statusFilter === "paid" && r.status === "NO_DUE" && r.lastPayment)
              || (statusFilter === "none" && r.status === "NO_DUE" && !r.lastPayment))).map(r => <tr key={r.employeeId}>
            <td>{r.employeeCode} — {r.employeeName}</td><td>{r.status === "UNPAID" ? "Unpaid" : r.lastPayment ? "Paid / no due" : "No due"}</td>
            <td>{r.lastPayment?.paidThrough ?? r.initialPaidThrough ?? "—"}</td><td>{r.lastPayment?.amount.toFixed(2) ?? "—"}</td>
            <td>{r.lastPayment ? new Date(r.lastPayment.createdAt).toLocaleDateString() : "—"}</td><td>{r.unpaidDays}</td>
          </tr>)}
        </tbody></table></div>
      </div>}
      {mode === "mark" && due && <form className="admin-operation-form" onSubmit={save}>
        <h3>Due estimate</h3>
        <p>{due.from} to {due.through} · {due.daysWorked} present days · {due.hoursWorked.toFixed(2)} hours</p>
        <p>Hourly amount {due.hourlyAmount.toFixed(2)} · Daily amount {due.dailyAmount.toFixed(2)}</p>
        <p>Last paid through {due.lastPayment?.paidThrough ?? rate?.initialPaidThrough ?? "not set"}.</p>
        <label>Actual payment amount<input type="number" min="0" max="9999999999.99" step="0.01" required value={amount} onChange={e => setAmount(e.target.value)} /></label>
        <p>Recording settles completed attendance through the selected date.</p>
        <button disabled={busy || due.daysWorked === 0}>Mark payment</button>
      </form>}
    </section>
  </div>;
}
