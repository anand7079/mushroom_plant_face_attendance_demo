import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/authState";
import LoginForm from "../components/auth/LoginForm";
import type { Role } from "../types/auth";

const ROLE_LANDING: Record<Role, string> = {
  ADMIN: "/admin",
  EMPLOYEE: "/employee",
};

export default function LoginPage() {
  const { status, user, loginWithCredentials } = useAuth();
  const navigate = useNavigate();
  const loading = status === "loading";

  useEffect(() => {
    if (status === "authenticated" && user) {
      const landing = ROLE_LANDING[user.role as Role];
      navigate(landing, { replace: true });
    }
  }, [status, user, navigate]);

  async function handleLogin(email: string, password: string) {
    const loggedInUser = await loginWithCredentials({ email, password });
    navigate(ROLE_LANDING[loggedInUser.role], { replace: true });
  }

  return (
    <main className="page">
      <section className="panel">
        <p className="eyebrow">MASHCOD</p>
        <h1>Sign in</h1>
        <LoginForm
          onLogin={handleLogin}
          loading={loading}
          error={null}
        />
      </section>
    </main>
  );
}
