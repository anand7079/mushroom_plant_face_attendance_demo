import { Link } from "react-router-dom";

export default function EnrollmentPage() {
  return (
    <div className="enrollment-page">
      <div className="page-header-row">
        <h1>Face Enrollment</h1>
      </div>

      <div className="enrollment-intro panel">
        <h2>Face Enrollment Management</h2>
        <p>
          Enroll employee faces using camera capture. The Java backend orchestrates the face
          recognition service to generate and store encrypted face embeddings.
        </p>
      </div>

      <div className="enrollment-actions panel">
        <Link to="/admin/employees" className="action-card primary">
          <h3>Select Employee to Enroll</h3>
          <p>Open an employee record to create their login and capture or re-enroll their face</p>
        </Link>

        <Link to="/admin/employees" className="action-card">
          <h3>Manage Employees</h3>
          <p>View employee list and enrollment status</p>
        </Link>
      </div>

      <div className="enrollment-info panel">
        <h2>How Enrollment Works</h2>
        <ol>
          <li>Admin selects an employee and initiates camera capture.</li>
          <li>Browser captures a live face image (with permission).</li>
          <li>Java backend generates face embedding and encrypts it.</li>
          <li>Face profile is created with ACTIVE status.</li>
          <li>Employee can then verify attendance using face + GPS.</li>
        </ol>
        <p className="note">
          <strong>Requirements:</strong> Employee must be ACTIVE and belong to the admin's company.
          Only one active enrollment per employee — re-enrollment overwrites the previous embedding.
          The browser never calls the Python face service directly; all requests go through Java.
        </p>
      </div>
    </div>
  );
}
