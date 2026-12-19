import { useState, type FormEvent } from "react";
import { downloadAttendanceBackup } from "../../services/kioskService";
import { getApiErrorMessage } from "../../services/apiClient";

export default function BackupPanel({ token, onClose }: { token: string; onClose: () => void }) {
  const [days, setDays] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const download = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError(null); setDone(false);
    try { await downloadAttendanceBackup(days, token); setDone(true); }
    catch (e) { setError(getApiErrorMessage(e, "Could not download the report. Please try again.")); }
    finally { setBusy(false); }
  };
  return <div className="admin-form-backdrop" onMouseDown={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
    <section className="admin-form-modal panel" role="dialog" aria-modal="true" aria-labelledby="backup-title">
      <header className="admin-form-modal-header"><div><span className="eyebrow">ADMIN TOOLS</span><h2 id="backup-title">Take backup</h2></div>
        <button className="button-secondary" disabled={busy} onClick={onClose}>Close</button></header>
      <p>Download a PDF with employee joining dates, absent dates and payment status.</p>
      <form className="admin-operation-form" onSubmit={download}>
        <label>Period<select value={days} disabled={busy} onChange={e => { setDays(Number(e.target.value)); setDone(false); }}>
          {[1, 2, 3, 7, 10].map(n => <option key={n} value={n}>Last {n} {n === 1 ? "day" : "days"}</option>)}
        </select></label>
        <p>The period includes today.</p>
        <button disabled={busy}>{busy ? "Preparing PDF…" : "Download PDF"}</button>
      </form>
      {error && <p className="error-message" role="alert">{error}</p>}
      {done && <p className="success-message" role="status">PDF download started.</p>}
    </section>
  </div>;
}