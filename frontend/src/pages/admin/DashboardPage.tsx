import { useState, useEffect, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import { listEmployees } from "../../services/employeeService";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import ErrorState from "../../components/common/ErrorState";
import EmptyState from "../../components/common/EmptyState";
import StatCard from "../../components/common/StatCard";
import type { EmployeeSummary } from "../../types/employee";
import { getApiErrorMessage } from "../../services/apiClient";
import ServiceStatus from "../../components/auth/ServiceStatus";

export default function DashboardPage() {
  const [metrics, setMetrics] = useState<{
    totalEmployees: number;
    activeEmployees: number;
  } | null>(null);
  const [recentEmployees, setRecentEmployees] = useState<EmployeeSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadAttempt, setReloadAttempt] = useState(0);
  const navigate = useNavigate();
  const handleJavaUp = useCallback(() => setReloadAttempt((attempt) => attempt + 1), []);

  useEffect(() => {
    let cancelled = false;

    async function loadMetrics() {
      setLoading(true);
      setError(null);
      try {
        const [totalPage, activePage, recentPage] = await Promise.all([
          listEmployees({ page: 0, size: 1 }),
          listEmployees({ page: 0, size: 1, active: true }),
          listEmployees({ page: 0, size: 5 }),
        ]);

        if (!cancelled) {
          setMetrics({
            totalEmployees: totalPage.totalElements,
            activeEmployees: activePage.totalElements,
          });
          setRecentEmployees(recentPage.content);
        }
      } catch (err) {
        if (!cancelled) setError(getApiErrorMessage(err, "Unable to load dashboard data. Please try again."));
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadMetrics();

    return () => {
      cancelled = true;
    };
  }, [reloadAttempt]);

  if (loading) {
    return <><ServiceStatus onJavaUp={handleJavaUp} /><LoadingSpinner message="Loading dashboard..." /></>;
  }

  if (error) {
    return <><ServiceStatus onJavaUp={handleJavaUp} /><ErrorState message={error} onRetry={() => setReloadAttempt((attempt) => attempt + 1)} /></>;
  }

  if (!metrics) {
    return <><ServiceStatus onJavaUp={handleJavaUp} /><EmptyState message="No dashboard data available." /></>;
  }

  return (
    <div className="dashboard">
      <div className="dashboard-header">
        <h1>Admin Dashboard</h1>
        <p>Welcome back. Here is an overview of your attendance system.</p>
      </div>
      <ServiceStatus onJavaUp={handleJavaUp} />

      <div className="stat-grid">
        <StatCard label="Total Employees" value={metrics.totalEmployees} />
        <StatCard
          label="Active Employees"
          value={metrics.activeEmployees}
          subtitle={`${metrics.totalEmployees > 0 ? Math.round((metrics.activeEmployees / metrics.totalEmployees) * 100) : 0}% active`}
        />
      </div>

      <div className="dashboard-section">
        <h2>Recent Employees</h2>
        {recentEmployees.length === 0 ? (
          <EmptyState message="No employees found. Add your first employee." actionLabel="Add Employee" onAction={() => navigate("/admin/employees/create")} />
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Employee Code</th>
                <th>Full Name</th>
                <th>Status</th>
                <th>Updated</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {recentEmployees.map((emp) => (
                <tr key={emp.id}>
                  <td>{emp.employeeCode}</td>
                  <td>{emp.fullName}</td>
                  <td>
                    <span className={`badge ${emp.active ? "badge-active" : "badge-inactive"}`}>
                      {emp.status}
                    </span>
                  </td>
                  <td>{emp.updatedAt ? new Date(emp.updatedAt).toLocaleDateString() : "-"}</td>
                  <td>
                    <Link to={`/admin/employees/${emp.id}`} className="button button-small">
                      View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="dashboard-actions">
        <Link to="/admin/employees" className="button button-primary">
          Manage Employees
        </Link>
        <Link to="/admin/enrollment" className="button">
          Face Enrollment
        </Link>
        <Link to="/admin/offices" className="button">
          Offices / Geofence
        </Link>
      </div>
    </div>
  );
}
