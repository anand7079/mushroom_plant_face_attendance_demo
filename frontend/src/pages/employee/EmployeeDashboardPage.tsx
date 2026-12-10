import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import ErrorState from "../../components/common/ErrorState";
import { getCurrentUser } from "../../services/authService";
import type { AuthUser } from "../../types/auth";

export default function EmployeeDashboardPage() {
  const [profile, setProfile] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadProfile() {
      setLoading(true);
      setError(null);
      try {
        const currentUser = await getCurrentUser();
        if (!cancelled) {
          setProfile(currentUser);
        }
      } catch {
        if (!cancelled) {
          setError("Unable to load your profile. Please try again.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadProfile();

    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return <LoadingSpinner message="Loading dashboard..." />;
  }

  if (error) {
    return <ErrorState message={error} />;
  }

  return (
    <div className="employee-dashboard">
      <div className="dashboard-header">
        <h1>Employee Dashboard</h1>
        <p>Welcome back, {profile?.email || "Employee"}.</p>
      </div>

      <div className="dashboard-section">
        <h2>Today's Attendance</h2>
        <div className="panel attendance-status-blocked">
          <p className="info-message">
            <strong>Today's attendance status is not available via the current backend API.</strong>
          </p>
          <p>
            The backend does not provide a dedicated endpoint to retrieve the current day's
            attendance state for an employee. This feature is blocked until the backend
            implements an employee-facing attendance status endpoint.
          </p>
        </div>
      </div>

      <div className="dashboard-section">
        <h2>Quick Actions</h2>
        <div className="action-cards">
          <Link to="/employee/attendance" className="action-card">
            <h3>Mark Attendance</h3>
            <p>Start face + GPS verification (requires camera and location access)</p>
          </Link>
          <Link to="/employee/history" className="action-card">
            <h3>Attendance History</h3>
            <p>View past attendance records (blocked - no API available)</p>
          </Link>
          <Link to="/employee/profile" className="action-card">
            <h3>Profile</h3>
            <p>View your account information</p>
          </Link>
        </div>
      </div>

    </div>
  );
}
