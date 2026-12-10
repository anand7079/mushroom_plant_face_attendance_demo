import { Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/authState";

const NAV_ITEMS = [
  { to: "/employee/dashboard", label: "Dashboard" },
  { to: "/employee/attendance", label: "Mark Attendance" },
  { to: "/employee/history", label: "Attendance History" },
  { to: "/employee/profile", label: "Profile" },
];

export default function EmployeeLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="employee-layout">
      <aside className="sidebar">
        <div className="sidebar-brand">MASHCOD</div>
        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.to}
              type="button"
              className="nav-item"
              onClick={() => navigate(item.to)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <p className="sidebar-user">{user?.email}</p>
          <p className="sidebar-role">{user?.role}</p>
          <button type="button" className="nav-item logout-item" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </aside>
      <main className="employee-main">
        <header className="employee-header">
          <div className="header-user">{user?.email}</div>
        </header>
        <div className="employee-content">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
