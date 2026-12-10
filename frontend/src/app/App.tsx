import { useEffect } from "react";
import { RouterProvider } from "react-router-dom";
import { useAuth } from "../auth/authState";
import { setAuthFailureHandler } from "../services/apiClient";
import { router } from "./router";

function App() {
  const { logout } = useAuth();

  useEffect(() => {
    setAuthFailureHandler(() => {
      logout();
      window.location.replace("/login");
    });
  }, [logout]);

  return <RouterProvider router={router} />;
}

export default App;
