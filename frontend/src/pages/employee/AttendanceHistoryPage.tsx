import EmptyState from "../../components/common/EmptyState";
import { useNavigate } from "react-router-dom";

export default function AttendanceHistoryPage() {
  const navigate = useNavigate();
  return (
    <div className="attendance-history-page">
      <div className="page-header-row">
        <h1>Attendance History</h1>
      </div>

      <div className="panel blocked-notice">
        <h2>⚠️ Attendance History Not Available</h2>
        <p>
          The backend does not currently provide an endpoint for employees to retrieve
          their own attendance history.
        </p>
        <p>
          The <code>AttendanceEventRepository</code> includes a method
          <code>findByCompanyIdAndEmployeeIdOrderByEventTimeDesc</code>, but no
          controller endpoint exposes this data to authenticated employees.
        </p>
        <p>
          This feature is <strong>blocked by missing backend API</strong>. Once the
          backend implements an employee-facing attendance history endpoint, this page
          will display paginated attendance records with:
        </p>
        <ul>
          <li>Attendance date</li>
          <li>Check-in timestamp</li>
          <li>Check-out timestamp (if available)</li>
          <li>Verification status (VERIFIED, REJECTED, DUPLICATE)</li>
          <li>Face match result and similarity score</li>
          <li>Distance from office</li>
          <li>Reason code for rejected attempts</li>
        </ul>
        <p>
          The page will also support server-side pagination and date filtering if
          the backend API provides those capabilities.
        </p>
      </div>

      <EmptyState
        message="No attendance history available - backend endpoint not implemented."
        actionLabel="Go to Attendance"
        onAction={() => navigate("/employee/attendance")}
      />
    </div>
  );
}
