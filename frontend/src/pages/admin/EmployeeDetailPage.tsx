import { useState, useEffect, useCallback } from "react";
import { Link, useParams } from "react-router-dom";
import { getEmployee, updateEmployee, deactivateEmployee, activateEmployee } from "../../services/employeeService";
import { getApiErrorMessage } from "../../services/apiClient";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import ErrorState from "../../components/common/ErrorState";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import StatCard from "../../components/common/StatCard";
import type { Employee, UpdateEmployeeRequest } from "../../types/employee";

export default function EmployeeDetailPage() {
  const { employeeId } = useParams();

  const [employee, setEmployee] = useState<Employee | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState<{
    fullName: string;
    department: string;
    designation: string;
    joiningDate: string;
  }>({ fullName: "", department: "", designation: "", joiningDate: "" });
  const [editError, setEditError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deletingType, setDeletingType] = useState<"deactivate" | "activate">("deactivate");
  const [statusUpdating, setStatusUpdating] = useState(false);

  const fetchEmployee = useCallback(async () => {
    if (!employeeId) return;
    setLoading(true);
    setError(null);
    try {
      const emp = await getEmployee(employeeId);
      setEmployee(emp);
      setEditForm({
        fullName: emp.fullName,
        department: emp.department || "",
        designation: emp.designation || "",
        joiningDate: emp.joiningDate || "",
      });
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to load employee details."));
    } finally {
      setLoading(false);
    }
  }, [employeeId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchEmployee();
  }, [fetchEmployee]);

  const handleEditChange = (key: string, value: string) => {
    setEditForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setEditError(null);

    if (!editForm.fullName.trim()) {
      setEditError("Full name is required.");
      return;
    }

    setSaving(true);
    try {
      const request: UpdateEmployeeRequest = {
        fullName: editForm.fullName.trim(),
        department: editForm.department.trim() || undefined,
        designation: editForm.designation.trim() || undefined,
        joiningDate: editForm.joiningDate || undefined,
      };
      await updateEmployee(employeeId!, request);
      setEditing(false);
      await fetchEmployee();
    } catch (err) {
      setEditError(getApiErrorMessage(err, "Unable to update employee. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  const handleActivateDeactivate = async (type: "deactivate" | "activate") => {
    if (!employeeId) return;
    setStatusUpdating(true);
    try {
      if (type === "deactivate") {
        await deactivateEmployee(employeeId);
      } else {
        await activateEmployee(employeeId);
      }
      setDeletingId(null);
      await fetchEmployee();
    } catch (err) {
      setError(getApiErrorMessage(err, `Unable to ${type} employee.`));
    } finally {
      setStatusUpdating(false);
    }
  };

  if (loading) {
    return <LoadingSpinner message="Loading employee..." />;
  }

  if (error) {
    return <ErrorState message={error} />;
  }

  if (!employee) {
    return <ErrorState message="Employee not found." />;
  }

  return (
    <div className="employee-detail-page">
      <div className="page-header-row">
        <Link to="/admin/employees" className="button button-small">Back to Employees</Link>
        <h1>{employee.fullName}</h1>
      </div>

      <div className="stat-grid">
        <StatCard label="Employee Code" value={employee.employeeCode} />
        <StatCard label="Status" value={employee.status} />
        <StatCard label="Active" value={employee.active ? "Yes" : "No"} />
        <StatCard label="Department" value={employee.department || "-"} />
      </div>

      <div className="detail-grid">
        <div className="detail-card">
          <h2>Employee Information</h2>
          <table className="detail-table">
            <tbody>
            <tr><th>Employee Code</th><td>{employee.employeeCode}</td></tr>
            <tr><th>Full Name</th><td>{employee.fullName}</td></tr>
            <tr><th>Department</th><td>{employee.department || "-"}</td></tr>
            <tr><th>Designation</th><td>{employee.designation || "-"}</td></tr>
            <tr><th>Joining Date</th><td>{employee.joiningDate || "-"}</td></tr>
            <tr><th>Status</th><td>{employee.status}</td></tr>
            <tr><th>Active</th><td>{employee.active ? "Yes" : "No"}</td></tr>
            <tr><th>Created At</th><td>{employee.createdAt ? new Date(employee.createdAt).toLocaleString() : "-"}</td></tr>
            <tr><th>Updated At</th><td>{employee.updatedAt ? new Date(employee.updatedAt).toLocaleString() : "-"}</td></tr>
            </tbody>
          </table>
        </div>

        <div className="detail-card actions-card">
          <h2>Actions</h2>
          <button type="button" className="button button-primary" onClick={() => setEditing(true)} disabled={statusUpdating}>
            Edit Details
          </button>
          <br />
          {employee.active && (
            <Link
              to={`/admin/enrollment/capture?employeeId=${encodeURIComponent(employee.id)}`}
              className="button"
            >
              Enroll / Re-enroll Face
            </Link>
          )}
          <br />
          {employee.active ? (
            <button type="button" className="button button-danger" disabled={statusUpdating} onClick={() => { setDeletingId(employeeId!); setDeletingType("deactivate"); }}>
              Deactivate Employee
            </button>
          ) : (
            <button type="button" className="button button-success" disabled={statusUpdating} onClick={() => { setDeletingId(employeeId!); setDeletingType("activate"); }}>
              Activate Employee
            </button>
          )}
        </div>
      </div>

      {editing && (
        <div className="panel edit-panel">
          <h2>Edit Employee</h2>
          <form onSubmit={handleSave} className="edit-form">
            <div className="field">
              <label>Full Name</label>
              <input
                type="text"
                value={editForm.fullName}
                onChange={(e) => handleEditChange("fullName", e.target.value)}
                required
                disabled={saving}
              />
            </div>
            <div className="field">
              <label>Department</label>
              <input
                type="text"
                value={editForm.department}
                onChange={(e) => handleEditChange("department", e.target.value)}
                disabled={saving}
              />
            </div>
            <div className="field">
              <label>Designation</label>
              <input
                type="text"
                value={editForm.designation}
                onChange={(e) => handleEditChange("designation", e.target.value)}
                disabled={saving}
              />
            </div>
            <div className="field">
              <label>Joining Date</label>
              <input
                type="date"
                value={editForm.joiningDate}
                onChange={(e) => handleEditChange("joiningDate", e.target.value)}
                disabled={saving}
              />
            </div>
            {editError && <p className="error-message">{editError}</p>}
            <div className="form-actions">
              <button type="button" className="button" onClick={() => setEditing(false)} disabled={saving}>
                Cancel
              </button>
              <button type="submit" className="button button-primary" disabled={saving}>
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={deletingId !== null}
        title={deletingType === "deactivate" ? "Deactivate Employee" : "Activate Employee"}
        message={deletingType === "deactivate" ? "Are you sure you want to deactivate this employee?" : "Are you sure you want to activate this employee?"}
        confirmLabel={deletingType === "deactivate" ? "Deactivate" : "Activate"}
        cancelLabel="Cancel"
        onConfirm={() => {
          if (deletingId) {
            handleActivateDeactivate(deletingType);
            setDeletingId(null);
          }
        }}
        onCancel={() => setDeletingId(null)}
      />
    </div>
  );
}
