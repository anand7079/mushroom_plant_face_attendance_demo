import { useState } from "react";
import { Link } from "react-router-dom";
import { getBackendHealth } from "../services/healthService";

type CheckState =
  | { status: "idle"; message: string }
  | { status: "loading"; message: string }
  | { status: "success"; message: string }
  | { status: "error"; message: string };

export default function HomePage() {
  const [check, setCheck] = useState<CheckState>({
    status: "idle",
    message: "Backend connection has not been checked.",
  });

  async function checkBackend() {
    setCheck({
      status: "loading",
      message: "Checking Spring Boot backend...",
    });

    try {
      const result = await getBackendHealth();

      setCheck({
        status: "success",
        message: `Backend response: ${result.status}`,
      });
    } catch {
      setCheck({
        status: "error",
        message:
          "Could not reach the backend. Check the API URL, backend status and CORS configuration.",
      });
    }
  }

  return (
    <main className="page">
      <section className="panel">
        <p className="eyebrow">MASHCOD</p>
        <h1>Face Attendance</h1>
        <p>Sign in to manage employees or record attendance.</p>
        <Link className="button button-primary" to="/login">Sign in</Link>

        <button
          type="button"
          onClick={checkBackend}
          disabled={check.status === "loading"}
        >
          {check.status === "loading" ? "Checking..." : "Check backend connection"}
        </button>

        <p role="status" aria-live="polite">{check.message}</p>
      </section>
    </main>
  );
}
