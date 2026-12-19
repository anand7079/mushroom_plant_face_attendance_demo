import { useState, useEffect, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  listEmployees,
  createEmployee,
  deactivateEmployee,
  activateEmployee,
} from "../../services/employeeService";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import ErrorState from "../../components/common/ErrorState";
import EmptyState from "../../components/common/EmptyState";
import StatCard from "../../components/common/StatCard";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import type { EmployeeSummary, CreateEmployeeRequest } from "../../types/employee";
import { getApiErrorMessage } from "../../services/apiClient";

export default function EmployeesPage() {
  const navigate = useNavigate();
  const [employees, setEmployees] = useState<EmployeeSummary[]>([]);
  const [totalElements, setTotalElements] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const size = 10;
  const [activeFilter, setActiveFilter] = useState<boolean | null>(null);
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const [createForm, setCreateForm] = useState<{
    employeeCode: string;
    fullName: string;
    department: string;
    designation: string;
    joiningDate: string;
  }>({
    employeeCode: "",
    fullName: "",
    department: "",
    designation: "",
    joiningDate: "",
  });
  const [createError, setCreateError] = useState<string | null>(null);
  const [rateType, setRateType] = useState<"HOURLY" | "DAILY">("HOURLY");
  const [rateAmount, setRateAmount] = useState("");
  const [creatingLoading, setCreatingLoading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deletingType, setDeletingType] = useState<"deactivate" | "activate">("deactivate");
  const [updatingEmployeeId, setUpdatingEmployeeId] = useState<string | null>(null);

  const fetchEmployees = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await listEmployees({
        page,
        size,
        active: activeFilter === null ? undefined : activeFilter,
      });
      setEmployees(result.content);
      setTotalElements(result.totalElements);
    } catch {
      setError("Unable to load employees. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [page, activeFilter]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchEmployees();
  }, [fetchEmployees]);

  const handleCreateChange = (key: string, value: string) => {
    setCreateForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleCreateSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setCreateError(null);

    if (!createForm.employeeCode.trim()) {
      setCreateError("Employee code is required.");
      return;
    }
    if (!createForm.fullName.trim()) {
      setCreateError("Full name is required.");
      return;
    }

    setCreatingLoading(true);
    try {
      const request: CreateEmployeeRequest = {
        employeeCode: createForm.employeeCode.trim(),
        fullName: createForm.fullName.trim(),
        department: createForm.department.trim() || undefined,
        designation: createForm.designation.trim() || undefined,
        joiningDate: createForm.joiningDate,
        rateType,
        rateAmount: Number(rateAmount || 0),
      };
      const employee = await createEmployee(request);
      setCreating(false);
      setRateType("HOURLY"); setRateAmount("");
      setCreateForm({
        employeeCode: "",
        fullName: "",
        department: "",
        designation: "",
        joiningDate: "",
      });
      navigate(`/admin/employees/${employee.id}`);
    } catch (err) {
      setCreateError(getApiErrorMessage(err, "Unable to create employee. Please check the details and try again."));
    } finally {
      setCreatingLoading(false);
    }
  };

  const handleActivateDeactivate = async (employeeId: string, type: "deactivate" | "activate") => {
    setUpdatingEmployeeId(employeeId);
    try {
      if (type === "deactivate") {
        await deactivateEmployee(employeeId);
      } else {
        await activateEmployee(employeeId);
      }
      await fetchEmployees();
    } catch (err) {
      setError(getApiErrorMessage(err, `Unable to ${type} employee. Please try again.`));
    } finally {
      setUpdatingEmployeeId(null);
    }
  };

  if (loading) {
    return <LoadingSpinner message="Loading employees..." />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={fetchEmployees} />;
  }

  return (
    <div className="employees-page">
      {creating ? (
        <div className="panel">
          <h2>Add Employee</h2>
          <form onSubmit={handleCreateSubmit} className="create-form">
            <div className="field">
              <label>Employee Code</label>
              <input
                type="text"
                value={createForm.employeeCode}
                onChange={(e) => handleCreateChange("employeeCode", e.target.value)}
                required
                disabled={creatingLoading}
              />
            </div>
            <div className="field">
              <label>Full Name</label>
              <input
                type="text"
                value={createForm.fullName}
                onChange={(e) => handleCreateChange("fullName", e.target.value)}
                required
                disabled={creatingLoading}
              />
            </div>
            <div className="field">
              <label>Department</label>
              <input
                type="text"
                value={createForm.department}
                onChange={(e) => handleCreateChange("department", e.target.value)}
                disabled={creatingLoading}
              />
            </div>
            <div className="field">
              <label>Designation</label>
              <input
                type="text"
                value={createForm.designation}
                onChange={(e) => handleCreateChange("designation", e.target.value)}
                disabled={creatingLoading}
              />
            </div>
            <div className="field">
              <label>Joining Date</label>
              <input
                type="date"
                value={createForm.joiningDate}
                required
                onChange={(e) => handleCreateChange("joiningDate", e.target.value)}
                disabled={creatingLoading}
              />
            </div>
            <div className="field"><label>Rate type</label>
              <select value={rateType} onChange={e => setRateType(e.target.value as "HOURLY" | "DAILY")} disabled={creatingLoading}>
                <option value="HOURLY">Per hour</option><option value="DAILY">Per day</option>
              </select>
            </div>
            <div className="field"><label>Rate amount</label>
              <input type="number" min="0" max="99999999.99" step="0.01" placeholder="0"
                value={rateAmount} onChange={e => setRateAmount(e.target.value)} disabled={creatingLoading} />
            </div>
            {createError && <p className="error-message">{createError}</p>}
            <div className="form-actions">
              <button type="button" className="button" onClick={() => setCreating(false)} disabled={creatingLoading}>
                Cancel
              </button>
              <button type="submit" className="button button-primary" disabled={creatingLoading}>
                {creatingLoading ? "Creating..." : "Create Employee"}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <>
          <div className="page-header-row">
            <h1>Employees</h1>
            <button type="button" className="button button-primary" onClick={() => setCreating(true)}>
              Add Employee
            </button>
          </div>

          <div className="stat-grid">
            <StatCard label="Matching employees" value={totalElements} />
            <StatCard label="Active on this page" value={employees.filter((e) => e.active).length} />
            <StatCard label="Inactive on this page" value={employees.filter((e) => !e.active).length} />
          </div>

          <div className="controls">
            <div className="field">
              <label>Search</label>
              <input
                type="text"
                placeholder="Search this page by name or code"
                aria-label="Search employees on the current page"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Status</label>
              <select
                value={activeFilter === null ? "all" : activeFilter ? "active" : "inactive"}
                onChange={(e) => {
                  const val = e.target.value;
                  setPage(0);
                  setActiveFilter(val === "all" ? null : val === "active");
                }}
              >
                <option value="all">All</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>

          {employees.length === 0 ? (
            <EmptyState
              message="No employees found."
              actionLabel={creating ? "" : "Add Employee"}
              onAction={() => setCreating(true)}
            />
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Employee Code</th>
                  <th>Full Name</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {employees
                  .filter((emp) => {
                    if (!search) return true;
                    const q = search.toLowerCase();
                    return emp.fullName.toLowerCase().includes(q) || emp.employeeCode.toLowerCase().includes(q);
                  })
                  .map((emp) => (
                    <tr key={emp.id}>
                      <td>{emp.employeeCode}</td>
                      <td>{emp.fullName}</td>
                      <td>
                        <span className={`badge ${emp.active ? "badge-active" : "badge-inactive"}`}>
                          {emp.status}
                        </span>
                      </td>
                      <td>
                        <Link to={`/admin/employees/${emp.id}`} className="button button-small">
                          View
                        </Link>
                        {emp.active ? (
                          <button
                            type="button"
                            className="button button-small button-danger"
                            disabled={updatingEmployeeId === emp.id}
                            onClick={() => {
                              setDeletingId(emp.id);
                              setDeletingType("deactivate");
                            }}
                          >
                            Deactivate
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="button button-small button-success"
                            disabled={updatingEmployeeId === emp.id}
                            onClick={() => {
                              setDeletingId(emp.id);
                              setDeletingType("activate");
                            }}
                          >
                            Activate
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}

          <div className="pagination">
            <button
              type="button"
              disabled={page === 0}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </button>
            <span>Page {page + 1} of {Math.ceil(totalElements / size)}</span>
            <button
              type="button"
              disabled={(page + 1) * size >= totalElements}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>

          <ConfirmDialog
            open={deletingId !== null}
            title={deletingType === "deactivate" ? "Deactivate Employee" : "Activate Employee"}
            message={deletingType === "deactivate" ? "Are you sure you want to deactivate this employee?" : "Are you sure you want to activate this employee?"}
            confirmLabel={deletingType === "deactivate" ? "Deactivate" : "Activate"}
            cancelLabel="Cancel"
            onConfirm={() => {
              if (deletingId) {
                handleActivateDeactivate(deletingId, deletingType);
                setDeletingId(null);
              }
            }}
            onCancel={() => setDeletingId(null)}
          />
        </>
      )}
    </div>
  );
}
