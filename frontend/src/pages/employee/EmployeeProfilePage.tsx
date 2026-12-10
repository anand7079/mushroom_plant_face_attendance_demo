import { useState, useEffect } from "react";
import { getCurrentUser } from "../../services/authService";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import ErrorState from "../../components/common/ErrorState";
import type { AuthUser } from "../../types/auth";

export default function EmployeeProfilePage() {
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
    return <LoadingSpinner message="Loading profile..." />;
  }

  if (error) {
    return <ErrorState message={error} />;
  }

  if (!profile) {
    return <ErrorState message="Profile not found." />;
  }

  return (
    <div className="employee-profile-page">
      <div className="page-header-row">
        <h1>Profile</h1>
      </div>

      <div className="profile-card panel">
        <h2>Account Information</h2>
        <table className="detail-table">
          <tbody>
          <tr>
            <th>Email</th>
            <td>{profile.email}</td>
          </tr>
          <tr>
            <th>Role</th>
            <td><span className="badge badge-active">{profile.role}</span></td>
          </tr>
          <tr>
            <th>User ID</th>
            <td>{profile.id}</td>
          </tr>
          <tr>
            <th>Company ID</th>
            <td>{profile.companyId || "Not assigned"}</td>
          </tr>
          </tbody>
        </table>
      </div>

      <div className="profile-notice panel">
        <h3>Note</h3>
        <p>
          This profile information comes from the <code>/api/v1/auth/me</code> endpoint.
          Additional employee details (employee code, department, designation, joining date,
          face enrollment status) are only available through Admin endpoints
          (<code>/api/v1/admin/employees/&lbrace;employeeId&rbrace;</code>) and are not exposed to
          employee users in the current backend implementation.
        </p>
        <p>
          If you need to view or update your employee record, please contact your administrator.
        </p>
      </div>
    </div>
  );
}
