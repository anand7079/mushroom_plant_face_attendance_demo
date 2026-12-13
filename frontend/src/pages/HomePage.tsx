import { Link } from "react-router-dom";
import ServiceStatus from "../components/auth/ServiceStatus";

export default function HomePage() {
  return (
    <main className="page">
      <section className="panel">
        <p className="eyebrow">MASHCOD</p>
        <h1>Face Attendance</h1>
        <p>Sign in to manage employees or record attendance.</p>
        <Link className="button button-primary" to="/login">Sign in</Link>

        <ServiceStatus />
      </section>
    </main>
  );
}
