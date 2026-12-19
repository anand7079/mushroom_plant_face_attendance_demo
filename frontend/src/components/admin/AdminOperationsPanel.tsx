import { useEffect, useState, type FormEvent } from "react";
import axios from "axios";
import CameraPreview from "../attendance/CameraPreview";
import { useCamera } from "../../hooks/useCamera";
import { getApiErrorMessage } from "../../services/apiClient";
import {
  createKioskEmployee,
  getAttendanceForDate,
  getAttendanceRange,
  generatePayroll,
  getEmployeeOptions,
  getEmployeeRate,
  listPayrollRecords,
  markManualAttendance,
  removeEmployeeAndDownloadPayroll,
  replaceEmployeePhoto,
  type EmployeeOption,
  type PayrollRecord,
  type AttendanceDay,
  type EmployeeRate,
} from "../../services/kioskService";
import { blobToFile } from "../../types/capture";

interface Props {
  adminPanelToken: string;
  onAuthorizationExpired: () => void;
  onAttendanceChanged: () => Promise<void>;
  action: "attendance" | "employee" | "payroll" | "lookup" | null;
  onClose: () => void;
  initialEmployeeId?: string;
}

const localDate = () => {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
};

function apiError(error: unknown, fallback: string, onExpired: () => void): string {
  if (axios.isAxiosError(error) && error.response?.status === 403) {
    onExpired();
    return "Admin panel authorization expired. Enter the admin credentials again.";
  }
  return getApiErrorMessage(error, fallback);
}

export default function AdminOperationsPanel({ adminPanelToken, onAuthorizationExpired, onAttendanceChanged, action, onClose, initialEmployeeId }: Props) {
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [employeeLoading, setEmployeeLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [employeeBusy, setEmployeeBusy] = useState(false);
  const [employeeForm, setEmployeeForm] = useState({ employeeCode: "", fullName: "", department: "", designation: "", joiningDate: "" });
  const [photo, setPhoto] = useState<File | null>(null);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [requestedFacingMode, setRequestedFacingMode] = useState<"user" | "environment">("environment");
  const [cameraVisible, setCameraVisible] = useState(false);
  const [cameraTarget, setCameraTarget] = useState<"enrollment" | "replacement">("enrollment");
  const [{ stream, error: cameraError, isActive, facingMode, videoRef }, { start, stop, capture }] = useCamera();
  const [manualEmployeeId, setManualEmployeeId] = useState(initialEmployeeId ?? "");
  const [manualDate, setManualDate] = useState(localDate);
  const [manualIn, setManualIn] = useState("");
  const [manualOut, setManualOut] = useState("");
  const [manualBusy, setManualBusy] = useState(false);
  const [payrollEmployeeId, setPayrollEmployeeId] = useState("");
  const [dateFrom, setDateFrom] = useState(localDate);
  const [dateTo, setDateTo] = useState(localDate);
  const [payrollBusy, setPayrollBusy] = useState(false);
  const [payroll, setPayroll] = useState<PayrollRecord | null>(null);
  const [payrollRate, setPayrollRate] = useState<EmployeeRate | null>(null);
  const [newRateType, setNewRateType] = useState<"HOURLY" | "DAILY">("HOURLY");
  const [newRateAmount, setNewRateAmount] = useState("");
  const [payrollRecords, setPayrollRecords] = useState<PayrollRecord[]>([]);
  const [lookupDate, setLookupDate] = useState(localDate);
  const [lookupMode, setLookupMode] = useState<"day" | "period">("day");
  const [lookupFrom, setLookupFrom] = useState(localDate);
  const [lookupTo, setLookupTo] = useState(localDate);
  const [rangeRows, setRangeRows] = useState<AttendanceDay[] | null>(null);
  const [lookupEmployeeId, setLookupEmployeeId] = useState("");
  const [lookupRows, setLookupRows] = useState<Record<string, unknown>[] | null>(null);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [photoEmployeeId, setPhotoEmployeeId] = useState("");
  const [replacementPhoto, setReplacementPhoto] = useState<File | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [removeEmployeeId, setRemoveEmployeeId] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [removeBusy, setRemoveBusy] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([getEmployeeOptions(adminPanelToken), listPayrollRecords(adminPanelToken)])
      .then(([options, records]) => {
        if (active) { setEmployees(options); setPayrollRecords(records); }
      })
      .catch((cause) => { if (active) setError(apiError(cause, "Could not load employee or payroll lists.", onAuthorizationExpired)); })
      .finally(() => { if (active) setEmployeeLoading(false); });
    return () => { active = false; };
  }, [adminPanelToken, onAuthorizationExpired]);

  useEffect(() => () => stop(), [stop]);

  useEffect(() => {
    if (!payrollEmployeeId) return;
    let active = true;
    void getEmployeeRate(payrollEmployeeId, adminPanelToken)
      .then(rate => { if (active) setPayrollRate(rate); })
      .catch(cause => { if (active) setError(apiError(cause, "Could not load the saved rate.", onAuthorizationExpired)); });
    return () => { active = false; };
  }, [payrollEmployeeId, adminPanelToken, onAuthorizationExpired]);

  const openCamera = async (target: "enrollment" | "replacement", facing: "user" | "environment" = "environment") => {
    setCameraTarget(target);
    setRequestedFacingMode(facing);
    setError(null); setCameraStarting(true); setCameraVisible(true);
    const ok = await start(facing);
    setCameraStarting(false);
    if (!ok) setError(cameraError ?? "Could not open the camera. Check browser camera permission.");
  };

  const toggleCamera = async () => {
    if (cameraStarting || !isActive) return;
    const nextFacingMode = requestedFacingMode === "user" ? "environment" : "user";
    setCameraStarting(true);
    setRequestedFacingMode(nextFacingMode);
    try { await start(nextFacingMode); }
    finally { setCameraStarting(false); }
  };

  const captureEmployeePhoto = async () => {
    const blob = await capture();
    if (!blob) { setError("Camera is not ready yet. Wait for the preview and try again."); return; }
    setPhoto(blobToFile(blob, `employee-enrollment-${Date.now()}.jpg`));
    stop(); setCameraVisible(false);
  };

  const captureReplacementPhoto = async () => {
    const blob = await capture();
    if (!blob) { setError("Camera is not ready yet. Wait for the preview and try again."); return; }
    setReplacementPhoto(blobToFile(blob, `employee-photo-update-${Date.now()}.jpg`));
    stop(); setCameraVisible(false);
  };

  const chooseUpload = (file: File | null) => {
    stop(); setCameraVisible(false); setPhoto(file);
  };

  const submitEmployee = async (event: FormEvent) => {
    event.preventDefault(); setError(null); setSuccess(null); setEmployeeBusy(true);
    const employeeCode = employeeForm.employeeCode.trim();
    const existingEmployeeIds = new Set(employees
      .filter((employee) => employee.employeeCode.toLowerCase() === employeeCode.toLowerCase())
      .map((employee) => employee.id));
    const resetEmployeeForm = () => {
      setEmployeeForm({ employeeCode: "", fullName: "", department: "", designation: "", joiningDate: "" });
      setNewRateType("HOURLY"); setNewRateAmount("");
      setPhoto(null);
    };
    try {
      const result = await createKioskEmployee({
        employeeCode, fullName: employeeForm.fullName.trim(),
        department: employeeForm.department.trim() || undefined,
        designation: employeeForm.designation.trim() || undefined,
        joiningDate: employeeForm.joiningDate, rateType: newRateType, rateAmount: Number(newRateAmount || 0),
      }, photo, adminPanelToken);
      resetEmployeeForm();
      setSuccess(result.faceEnrolled
        ? `${result.employee.employeeCode} was created and the face photo was enrolled.`
        : `${result.employee.employeeCode} was created. Add a face photo later before kiosk attendance.`);
      try { setEmployees(await getEmployeeOptions(adminPanelToken)); }
      catch { setError("Employee created successfully, but the employee list could not refresh. Reload the page to see the updated list."); }
    } catch (cause) {
      // If the create response was lost after the database commit, reconcile by
      // employee code before telling the administrator that creation failed.
      try {
        const updatedEmployees = await getEmployeeOptions(adminPanelToken);
        setEmployees(updatedEmployees);
        const created = updatedEmployees.find((employee) =>
          employee.employeeCode.toLowerCase() === employeeCode.toLowerCase()
          && !existingEmployeeIds.has(employee.id));
        if (created) {
          resetEmployeeForm();
          setSuccess(`${created.employeeCode} was added. The create response was interrupted; check that face enrollment completed.`);
        } else {
          setError(apiError(cause, "Could not create the employee. Check the employee code and face-service connection.", onAuthorizationExpired));
        }
      } catch {
        setError(apiError(cause, "The server did not confirm whether the employee was created. Reload the employee list before retrying.", onAuthorizationExpired));
      }
    }
    finally { setEmployeeBusy(false); }
  };

  const submitReplacementPhoto = async (event: FormEvent) => {
    event.preventDefault();
    if (!replacementPhoto) { setError("Choose or capture the new face photo first."); return; }
    setError(null); setSuccess(null); setPhotoBusy(true);
    try {
      await replaceEmployeePhoto(photoEmployeeId, replacementPhoto, adminPanelToken);
      const employee = employees.find((item) => item.id === photoEmployeeId);
      setSuccess(`Registered face photo for ${employee?.employeeCode ?? "employee"} was replaced successfully.`);
      setReplacementPhoto(null);
      setPhotoEmployeeId("");
      setEmployees(await getEmployeeOptions(adminPanelToken));
    } catch (cause) { setError(apiError(cause, "Could not replace the employee face photo.", onAuthorizationExpired)); }
    finally { setPhotoBusy(false); }
  };

  const submitEmployeeRemoval = async () => {
    const employee = employees.find((item) => item.id === removeEmployeeId);
    if (!employee) { setError("Select an employee to remove."); return; }
    setError(null); setSuccess(null); setRemoveBusy(true);
    try {
      await removeEmployeeAndDownloadPayroll(employee.id, employee.employeeCode, adminPanelToken);
      setEmployees((current) => current.filter((item) => item.id !== employee.id));
      setRemoveEmployeeId("");
      setConfirmRemove(false);
      setSuccess(`${employee.employeeCode} was removed. The last 30 days of payroll details were downloaded as a PDF.`);
      void getEmployeeOptions(adminPanelToken).then(setEmployees).catch(() => undefined);
      void onAttendanceChanged().catch(() => undefined);
    } catch (cause) {
      setError(apiError(cause, "Could not remove the employee. No employee records were removed unless the server completed the operation.", onAuthorizationExpired));
    } finally { setRemoveBusy(false); }
  };

  const submitManualAttendance = async (event: FormEvent) => {
    event.preventDefault(); setError(null); setSuccess(null); setManualBusy(true);
    try {
      const result = await markManualAttendance({ employeeId: manualEmployeeId, workDate: manualDate,
        checkInTime: manualIn, checkOutTime: manualOut }, adminPanelToken);
      setSuccess(result.replacedIncompleteAttendance
        ? `Incomplete attendance for ${result.employeeCode} was replaced with the admin-entered times.`
        : `Manual check-in and check-out recorded for ${result.employeeCode}.`);
      await onAttendanceChanged();
    } catch (cause) { setError(apiError(cause, "Could not save manual attendance.", onAuthorizationExpired)); }
    finally { setManualBusy(false); }
  };

  const submitAttendanceLookup = async (event: FormEvent) => {
    event.preventDefault(); setError(null); setSuccess(null); setLookupBusy(true); setLookupRows(null); setRangeRows(null);
    try {
      if (lookupMode === "period") {
        const rows = await getAttendanceRange(lookupEmployeeId, lookupFrom, lookupTo, adminPanelToken);
        setRangeRows(rows);
        return;
      }
      const rows = await getAttendanceForDate(lookupDate, lookupEmployeeId || null, adminPanelToken);
      setLookupRows(rows);
      setSuccess(`Loaded attendance for ${rows.length} employee${rows.length === 1 ? "" : "s"} on ${lookupDate}.`);
    } catch (cause) { setError(apiError(cause, "Could not load attendance for this date.", onAuthorizationExpired)); }
    finally { setLookupBusy(false); }
  };

  const submitPayroll = async (event: FormEvent) => {
    event.preventDefault(); setError(null); setSuccess(null); setPayrollBusy(true); setPayroll(null);
    try {
      const record = await generatePayroll({ employeeId: payrollEmployeeId, dateFrom, dateTo }, adminPanelToken);
      setPayroll(record);
      setPayrollRecords(await listPayrollRecords(adminPanelToken));
      setSuccess("Payroll record generated and saved.");
    } catch (cause) { setError(apiError(cause, "Could not generate payroll.", onAuthorizationExpired)); }
    finally { setPayrollBusy(false); }
  };

  const employeeSelect = (value: string, onChange: (id: string) => void) => (
    <select value={value} onChange={(event) => onChange(event.target.value)} required>
      <option value="">Select employee</option>
      {employees.map((employee) => <option key={employee.id} value={employee.id}>
        {employee.employeeCode} — {employee.fullName}
      </option>)}
    </select>
  );

  const closeAndReset = () => { setError(null); setSuccess(null); setPhoto(null); setReplacementPhoto(null); setLookupRows(null); setRemoveEmployeeId(""); setConfirmRemove(false); setCameraVisible(false); stop(); onClose(); };

  return <div className="admin-operations">
    {action && <div className="admin-form-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !employeeBusy && !manualBusy && !payrollBusy && !photoBusy && !lookupBusy && !removeBusy) closeAndReset(); }}>
      <section className="admin-form-modal panel" role="dialog" aria-modal="true" aria-labelledby="admin-form-title">
        <header className="admin-form-modal-header"><div><span className="eyebrow">ADMIN TOOLS</span><h2 id="admin-form-title">{action === "attendance" ? "Mark attendance" : action === "employee" ? "Employee management" : action === "lookup" ? "Check attendance" : "Generate payroll"}</h2></div>
          <button type="button" className="button-secondary" onClick={closeAndReset} disabled={employeeBusy || manualBusy || payrollBusy || photoBusy || lookupBusy || removeBusy}>Close</button></header>
        {error && <p className="error-message" role="alert">{error}</p>}
        {success && <p className="success-message" role="status">{success}</p>}

    {action === "attendance" && <section>
      <h2>Mark attendance manually</h2>
      <p>Enter both times. A complete day already on file is protected from duplicate marking. An incomplete day can be replaced with these times.</p>
      <form className="admin-operation-form" onSubmit={submitManualAttendance}>
        <label>Employee{employeeSelect(manualEmployeeId, setManualEmployeeId)}</label>
        <label>Attendance date<input type="date" value={manualDate} onChange={(event) => setManualDate(event.target.value)} required /></label>
        <label>Check-in time<input type="time" value={manualIn} onChange={(event) => setManualIn(event.target.value)} required /></label>
        <label>Check-out time<input type="time" value={manualOut} onChange={(event) => setManualOut(event.target.value)} required /></label>
        <button type="submit" disabled={manualBusy || employeeLoading || employees.length === 0}>{manualBusy ? "Saving attendance…" : "Mark attendance"}</button>
      </form>
    </section>}

    {action === "employee" && <section>
      <h2>Add employee</h2>
      <form className="admin-operation-form" onSubmit={submitEmployee}>
        <label>Employee number<input value={employeeForm.employeeCode} onChange={(event) => setEmployeeForm({ ...employeeForm, employeeCode: event.target.value })} maxLength={40} required /></label>
        <label>Full name<input value={employeeForm.fullName} onChange={(event) => setEmployeeForm({ ...employeeForm, fullName: event.target.value })} maxLength={150} required /></label>
        <label>Department<input value={employeeForm.department} onChange={(event) => setEmployeeForm({ ...employeeForm, department: event.target.value })} maxLength={100} /></label>
        <label>Designation<input value={employeeForm.designation} onChange={(event) => setEmployeeForm({ ...employeeForm, designation: event.target.value })} maxLength={100} /></label>
        <label>Joining date<input type="date" required value={employeeForm.joiningDate} onChange={(event) => setEmployeeForm({ ...employeeForm, joiningDate: event.target.value })} /></label>
        <label>Rate type<select value={newRateType} onChange={e => setNewRateType(e.target.value as "HOURLY" | "DAILY")}>
          <option value="HOURLY">Per hour</option><option value="DAILY">Per day</option></select></label>
        <label>Rate amount<input type="number" min="0" max="99999999.99" step="0.01" placeholder="0" value={newRateAmount} onChange={e => setNewRateAmount(e.target.value)} /></label>
        <label>Registered face photo (optional)
          <input type="file" accept="image/jpeg,image/png" onChange={(event) => chooseUpload(event.target.files?.[0] ?? null)} />
        </label>
        {photo && <p className="selected-photo-name">Selected photo: {photo.name}</p>}
        <div className="camera-choice"><button type="button" className="button-secondary" onClick={() => void openCamera("enrollment")} disabled={cameraStarting || isActive}>Capture from camera</button>
          {photo && <button type="button" className="button-secondary" onClick={() => setPhoto(null)}>Remove selected photo</button>}</div>
        <button type="submit" disabled={employeeBusy || employeeLoading}>{employeeBusy ? "Creating employee…" : "Create employee"}</button>
      </form>
      <hr />
      <h2>Replace registered photo</h2>
      <p>Select an existing employee and upload or capture a replacement. This also updates the face embedding used for verification.</p>
      <form className="admin-operation-form" onSubmit={submitReplacementPhoto}>
        <label>Employee{employeeSelect(photoEmployeeId, setPhotoEmployeeId)}</label>
        <label>New registered photo<input type="file" accept="image/jpeg,image/png" onChange={(event) => setReplacementPhoto(event.target.files?.[0] ?? null)} /></label>
        <div className="camera-choice"><button type="button" className="button-secondary" onClick={() => void openCamera("replacement")} disabled={cameraStarting || isActive}>Capture from camera</button>
          {replacementPhoto && <button type="button" className="button-secondary" onClick={() => setReplacementPhoto(null)}>Remove photo</button>}</div>
        {replacementPhoto && <p className="selected-photo-name">Selected photo: {replacementPhoto.name}</p>}
        <button type="submit" disabled={photoBusy || employeeLoading || !photoEmployeeId || !replacementPhoto}>{photoBusy ? "Replacing photo…" : "Replace registered photo"}</button>
      </form>
      <hr />
      <h2>Remove employee</h2>
      <p>Download a 30-day payroll report, then permanently remove the employee, face enrollment, attendance, review photos, and saved payroll records.</p>
      <div className="admin-operation-form">
        <label>Employee{employeeSelect(removeEmployeeId, setRemoveEmployeeId)}</label>
        <button type="button" className="button-danger" disabled={!removeEmployeeId || employeeLoading || removeBusy} onClick={() => { setError(null); setConfirmRemove(true); }}>Remove employee</button>
      </div>
    </section>}

    {action === "payroll" && <section>
      <h2>Generate payroll</h2>
      <p>Payroll uses completed check-in/check-out pairs only. Incomplete days contribute zero hours until corrected.</p>
      <form className="admin-operation-form" onSubmit={submitPayroll}>
        <label>Employee{employeeSelect(payrollEmployeeId, id => { setPayrollRate(null); setPayrollEmployeeId(id); })}</label>
        <label>Date from<input type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} required /></label>
        <label>Date to<input type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} min={dateFrom} required /></label>
        {payrollRate && <p>Saved rates · Hourly {payrollRate.hourlyRate.toFixed(2)} · Daily {payrollRate.dailyRate.toFixed(2)}</p>}
        <button type="submit" disabled={payrollBusy || employeeLoading || employees.length === 0}>{payrollBusy ? "Generating…" : "Generate payroll"}</button>
      </form>
      {payroll && <div className="payroll-result" role="status">
        <strong>{payroll.employeeCode} — {payroll.employeeName}</strong>
        <span>{payroll.dateFrom} to {payroll.dateTo}</span>
        <span>{payroll.hoursWorked.toFixed(2)} hours × {payroll.hourlyRate.toFixed(2)} = {payroll.totalAmount.toFixed(2)}</span>
        <span>{payroll.daysWorked} present days × {payroll.dailyRate.toFixed(2)} = {payroll.dailyAmount.toFixed(2)}</span>
      </div>}
    </section>}
    {action === "lookup" && <section>
      <h2>Attendance lookup</h2>
      <p>Review one day for everyone or a date range for one employee.</p>
      <form className="admin-operation-form" onSubmit={submitAttendanceLookup}>
        <label>View<select value={lookupMode} onChange={(e) => { setLookupMode(e.target.value as "day" | "period"); setLookupRows(null); setRangeRows(null); }}>
          <option value="day">Particular day</option><option value="period">Employee date range</option>
        </select></label>
        {lookupMode === "day" ? <label>Attendance date<input type="date" value={lookupDate} onChange={(event) => setLookupDate(event.target.value)} required /></label>
          : <><label>From<input type="date" value={lookupFrom} onChange={(e) => setLookupFrom(e.target.value)} required /></label>
            <label>To<input type="date" min={lookupFrom} value={lookupTo} onChange={(e) => setLookupTo(e.target.value)} required /></label></>}
        <label>Employee<select required={lookupMode === "period"} value={lookupEmployeeId} onChange={(event) => setLookupEmployeeId(event.target.value)}>
          <option value="">{lookupMode === "day" ? "All employees" : "Select employee"}</option>
          {employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.employeeCode} — {employee.fullName}</option>)}
        </select></label>
        <button type="submit" disabled={lookupBusy || employeeLoading}>{lookupBusy ? "Loading attendance…" : "Check attendance"}</button>
      </form>
      {rangeRows && <div className="table-scroll lookup-results"><table><thead><tr><th>Date</th><th>Check in</th><th>Check out</th><th>Status</th></tr></thead><tbody>
        {rangeRows.map((row) => <tr key={row.date}><td>{row.date}</td>
          <td>{row.checkInTime ? new Date(row.checkInTime).toLocaleTimeString() : "—"}</td>
          <td>{row.checkOutTime ? new Date(row.checkOutTime).toLocaleTimeString() : "—"}</td><td>{row.status}</td></tr>)}
      </tbody></table></div>}
      {lookupRows && <div className="table-scroll lookup-results">
        {lookupRows.length === 0 ? <p>No active employees matched this selection.</p> : <table><thead><tr><th>Employee</th><th>Check in</th><th>Check out</th><th>Status</th></tr></thead><tbody>
          {lookupRows.map((row, index) => {
            const checkIn = row.checkintime ?? row.checkInTime;
            const checkOut = row.checkouttime ?? row.checkOutTime;
            const status = checkIn && checkOut ? "Present" : checkIn || checkOut ? "Incomplete" : "Absent";
            return <tr key={String(row.employeeId ?? index)}>
              <td>{String(row.employeeCode ?? row.employeecode ?? "")} — {String(row.fullName ?? row.fullname ?? "Employee")}</td>
              <td>{checkIn ? new Date(String(checkIn)).toLocaleTimeString() : "—"}</td>
              <td>{checkOut ? new Date(String(checkOut)).toLocaleTimeString() : "—"}</td>
              <td><span className={`attendance-status status-${status.toLowerCase()}`}>{status}</span></td>
            </tr>;
          })}
        </tbody></table>}
      </div>}
    </section>}
      </section>
    </div>}
    {confirmRemove && <div className="admin-form-backdrop removal-confirm-backdrop" role="presentation">
      <section className="admin-confirm-modal panel" role="alertdialog" aria-modal="true" aria-labelledby="remove-employee-title" aria-describedby="remove-employee-description">
        <span className="eyebrow">PERMANENT ACTION</span>
        <h2 id="remove-employee-title">Are you sure you want to remove this employee?</h2>
        <p id="remove-employee-description">This downloads the employee’s payroll details for the last 30 days, then permanently deletes their employee record, face enrollment, attendance events, failed review photos, and saved payroll records.</p>
        {employees.find((employee) => employee.id === removeEmployeeId) && <p className="removal-employee-label"><strong>{employees.find((employee) => employee.id === removeEmployeeId)?.employeeCode}</strong> — {employees.find((employee) => employee.id === removeEmployeeId)?.fullName}</p>}
        <div className="admin-confirm-actions">
          <button type="button" className="button-secondary" disabled={removeBusy} onClick={() => setConfirmRemove(false)}>Cancel</button>
          <button type="button" className="button-danger" disabled={removeBusy} onClick={() => void submitEmployeeRemoval()}>{removeBusy ? "Downloading report and removing…" : "Yes, download and remove"}</button>
        </div>
      </section>
    </div>}
    {cameraVisible && <div className="admin-camera-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !cameraStarting) { stop(); setCameraVisible(false); }
    }}>
      <section className="admin-camera-modal panel" role="dialog" aria-modal="true" aria-labelledby="admin-camera-title">
        <header className="admin-form-modal-header"><div><span className="eyebrow">FACE PHOTO</span><h2 id="admin-camera-title">Capture registered photo</h2></div>
          <button type="button" className="button-secondary" disabled={cameraStarting} onClick={() => { stop(); setCameraVisible(false); }}>Close</button></header>
        {cameraStarting && <p className="camera-starting-message" role="status">Starting camera… Keep this popup open.</p>}
        <CameraPreview stream={stream} error={cameraError} isActive={isActive} videoRef={videoRef} className="admin-enrollment-camera" />
        {cameraError && <p className="error-message" role="alert">{cameraError}</p>}
        <div className="kiosk-actions">
          {isActive && <button type="button" className="button-secondary" disabled={cameraStarting} onClick={() => void toggleCamera()}>
            {cameraStarting ? "Switching camera…" : `Switch to ${facingMode === "user" ? "back" : "front"} camera`}
          </button>}
          {cameraError && <button type="button" disabled={cameraStarting} onClick={() => void openCamera(cameraTarget, requestedFacingMode)}>Try camera again</button>}
          <button type="button" disabled={!isActive || cameraStarting} onClick={() => void (cameraTarget === "enrollment" ? captureEmployeePhoto() : captureReplacementPhoto())}>
            {cameraTarget === "enrollment" ? "Use this photo for new employee" : "Use this replacement photo"}
          </button>
          <button type="button" className="button-secondary" disabled={cameraStarting} onClick={() => { stop(); setCameraVisible(false); }}>Cancel</button>
        </div>
      </section>
    </div>}
    <section className="panel admin-payroll-history"><h2>Recent saved payroll records</h2>
      {payrollRecords.length === 0 ? <p>No payroll records generated yet.</p> : <div className="table-scroll"><table><thead><tr><th>Employee</th><th>Date range</th><th>Hours</th><th>Days</th><th>Hourly amount</th><th>Daily amount</th></tr></thead><tbody>
        {payrollRecords.map((record) => <tr key={record.id}><td>{record.employeeCode} — {record.employeeName}</td><td>{record.dateFrom} – {record.dateTo}</td><td>{record.hoursWorked.toFixed(2)}</td><td>{record.daysWorked}</td><td>{record.totalAmount.toFixed(2)}</td><td>{record.dailyAmount.toFixed(2)}</td></tr>)}
      </tbody></table></div>}
    </section>
  </div>;
}
