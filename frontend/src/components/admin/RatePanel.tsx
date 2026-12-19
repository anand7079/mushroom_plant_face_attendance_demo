import { useEffect, useState, type FormEvent } from "react";
import { getEmployeeOptions, getEmployeeRate, updateEmployeeRate, type EmployeeOption, type EmployeeRate } from "../../services/kioskService";
import { getApiErrorMessage } from "../../services/apiClient";

interface Props { token: string; mode: "view" | "update"; onClose: () => void }

export default function RatePanel({ token, mode, onClose }: Props) {
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [employee, setEmployee] = useState("");
  const [rate, setRate] = useState<EmployeeRate | null>(null);
  const [type, setType] = useState<"HOURLY" | "DAILY">("HOURLY");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getEmployeeOptions(token).then(rows => { if (active) setEmployees(rows); })
      .catch(e => { if (active) setError(getApiErrorMessage(e, "Could not load employees.")); });
    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    if (!employee) return;
    let active = true;
    void getEmployeeRate(employee, token).then(data => {
      if (!active) return;
      setRate(data); setType(data.rateType);
      setAmount(String(data.rateType === "HOURLY" ? data.hourlyRate : data.dailyRate));
    }).catch(e => { if (active) setError(getApiErrorMessage(e, "Could not load rate.")); });
    return () => { active = false; };
  }, [employee, token]);

  const save = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError(null); setMessage(null);
    try {
      const result = await updateEmployeeRate(employee, type, Number(amount || 0), token);
      setRate(result); setMessage("Rate updated for " + result.employeeName + ".");
    } catch (e) { setError(getApiErrorMessage(e, "Could not update rate.")); }
    finally { setBusy(false); }
  };

  return <div className="admin-form-backdrop" onMouseDown={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
    <section className="admin-form-modal panel" role="dialog" aria-modal="true" aria-labelledby="rate-title">
      <header className="admin-form-modal-header"><div><span className="eyebrow">ADMIN TOOLS</span>
        <h2 id="rate-title">{mode === "view" ? "View rate" : "Update rate"}</h2></div>
        <button className="button-secondary" disabled={busy} onClick={onClose}>Close</button></header>
      {error && <p className="error-message" role="alert">{error}</p>}
      {message && <p className="success-message" role="status">{message}</p>}
      <div className="admin-operation-form"><label>Employee<select value={employee} disabled={busy} onChange={e => {
        setEmployee(e.target.value); setRate(null); setMessage(null); setError(null);
      }}>
        <option value="">Select employee</option>{employees.map(e => <option key={e.id} value={e.id}>{e.employeeCode} — {e.fullName}</option>)}
      </select></label></div>
      {rate && <div className="payroll-result"><strong>{rate.employeeCode} — {rate.employeeName}</strong>
        <span>Rate per hour {rate.hourlyRate.toFixed(2)}</span><span>Rate per day {rate.dailyRate.toFixed(2)}</span>
        <span>Initial paid-through date {rate.initialPaidThrough ?? "Not set"}</span></div>}
      {mode === "update" && rate && <form className="admin-operation-form" onSubmit={save}>
        <label>Rate type<select value={type} onChange={e => { setType(e.target.value as "HOURLY" | "DAILY"); setMessage(null); }}>
          <option value="HOURLY">Per hour</option><option value="DAILY">Per day</option></select></label>
        <label>Rate amount<input type="number" min="0" max="99999999.99" step="0.01" value={amount} onChange={e => { setAmount(e.target.value); setMessage(null); }} required /></label>
        <p>The other rate will be set to zero.</p>
        <button disabled={busy}>{busy ? "Saving…" : "Save rate"}</button>
      </form>}
    </section>
  </div>;
}
