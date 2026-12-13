import { useCallback, useEffect, useState } from "react";
import { getBackendHealth, getPythonHealth } from "../../services/healthService";

type Status = "checking" | "up" | "down";

export default function ServiceStatus() {
  const [java, setJava] = useState<Status>("checking");
  const [python, setPython] = useState<Status>("checking");

  const pingJava = useCallback(async () => {
    setJava("checking");
    try { await getBackendHealth(); setJava("up"); } catch { setJava("down"); }
  }, []);
  const pingPython = useCallback(async () => {
    setPython("checking");
    try { await getPythonHealth(); setPython("up"); } catch { setPython("down"); }
  }, []);

  useEffect(() => {
    void pingJava(); void pingPython();
    const timer = window.setInterval(() => { void pingJava(); void pingPython(); }, 15000);
    return () => window.clearInterval(timer);
  }, [pingJava, pingPython]);

  const label = (status: Status) => status === "checking" ? "Checking" : status === "up" ? "Online" : "Offline";
  return <section aria-label="Service status" className="service-status">
    <h2>Service status</h2>
    <div><span>Java API: <strong>{label(java)}</strong></span><button type="button" onClick={() => void pingJava()}>Ping Java</button></div>
    <div><span>Python face service: <strong>{label(python)}</strong></span><button type="button" onClick={() => void pingPython()}>Ping Python</button></div>
  </section>;
}
