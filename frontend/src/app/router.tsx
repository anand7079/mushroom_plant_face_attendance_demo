import { createBrowserRouter, Navigate } from "react-router-dom";
import HomePage from "../pages/HomePage";
import LoginPage from "../pages/LoginPage";
import UnauthorizedPage from "../pages/UnauthorizedPage";
import { ProtectedRoute } from "../auth/ProtectedRoute";
import { RoleRoute } from "../auth/RoleRoute";
import AdminLayout from "../layouts/AdminLayout";
import EmployeeLayout from "../layouts/EmployeeLayout";
import DashboardPage from "../pages/admin/DashboardPage";
import EmployeesPage from "../pages/admin/EmployeesPage";
import EmployeeDetailPage from "../pages/admin/EmployeeDetailPage";
import EnrollmentPage from "../pages/admin/EnrollmentPage";
import EnrollmentCapturePage from "../pages/admin/EnrollmentCapturePage";
import OfficesPage from "../pages/admin/OfficesPage";
import EmployeeDashboardPage from "../pages/employee/EmployeeDashboardPage";
import AttendancePage from "../pages/employee/AttendancePage";
import AttendanceHistoryPage from "../pages/employee/AttendanceHistoryPage";
import EmployeeProfilePage from "../pages/employee/EmployeeProfilePage";
import KioskPage from "../pages/KioskPage";
import AdminPanelPage from "../pages/AdminPanelPage";

export const router = createBrowserRouter([
  {
    path: "/",
    element: <HomePage />,
  },
  {
    path: "/login",
    element: <LoginPage />,
  },
  {
    path: "/kiosk",
    element: <ProtectedRoute><RoleRoute roles={["ADMIN"]}><KioskPage /></RoleRoute></ProtectedRoute>,
  },
  {
    path: "/admin-panel",
    element: <ProtectedRoute><RoleRoute roles={["ADMIN"]}><AdminPanelPage /></RoleRoute></ProtectedRoute>,
  },
  {
    path: "/unauthorized",
    element: <UnauthorizedPage />,
  },
  {
    path: "/admin",
    element: <Navigate to="/admin/dashboard" replace />,
  },
  {
    path: "/admin",
    element: (
      <ProtectedRoute>
        <RoleRoute roles={["ADMIN"]}>
          <AdminLayout />
        </RoleRoute>
      </ProtectedRoute>
    ),
    children: [
      {
        path: "dashboard",
        element: <DashboardPage />,
      },
      {
        path: "employees",
        element: <EmployeesPage />,
      },
      {
        path: "employees/create",
        element: <EmployeesPage />,
      },
      {
        path: "employees/:employeeId",
        element: <EmployeeDetailPage />,
      },
      {
        path: "enrollment",
        element: <EnrollmentPage />,
      },
      {
        path: "enrollment/capture",
        element: <EnrollmentCapturePage />,
      },
      {
        path: "offices",
        element: <OfficesPage />,
      },
    ],
  },
  {
    path: "/employee",
    element: <Navigate to="/employee/dashboard" replace />,
  },
  {
    path: "/employee",
    element: (
      <ProtectedRoute>
        <RoleRoute roles={["EMPLOYEE"]}>
          <EmployeeLayout />
        </RoleRoute>
      </ProtectedRoute>
    ),
    children: [
      {
        path: "dashboard",
        element: <EmployeeDashboardPage />,
      },
      {
        path: "attendance",
        element: <AttendancePage />,
      },
      {
        path: "history",
        element: <AttendanceHistoryPage />,
      },
      {
        path: "profile",
        element: <EmployeeProfilePage />,
      },
    ],
  },
]);
