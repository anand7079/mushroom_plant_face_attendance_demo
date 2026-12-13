import { useCallback, useEffect, useRef, useState } from "react";
import { getBackendHealth, getPythonHealth } from "../../services/healthService";

type Status = "checking" | "up" | "down";

interface ServiceStatusProps {
  onJavaUp?: () => void;
}

export default function ServiceStatus({ onJavaUp }: ServiceStatusProps) {
  const [java, setJava] = useState<Status>("checking");
  const [python, setPython] = useState<Status>("checking");
  const [isChecking, setIsChecking] = useState(false);
  const checking = useRef(false);
  const mounted = useRef(true);
  const javaWasUp = useRef(false);

  const refresh = useCallback(async () => {
    if (checking.current) return;
    checking.current = true;
    setIsChecking(true);
    setJava("checking"); setPython("checking");
    const deadline = Date.now() + 180_000;
    const pause = () => new Promise<void>((resolve) => window.setTimeout(resolve, 5_000));
    const waitForService = async (check: () => Promise<unknown>, update: (status: Status) => void,
      onUp?: () => void, onDown?: () => void) => {
      while (mounted.current && Date.now() < deadline) {
        try {
          await check();
          if (mounted.current) { update("up"); onUp?.(); }
          return;
        } catch {
          if (mounted.current) update("checking");
          await pause();
        }
      }
      if (mounted.current) { update("down"); onDown?.(); }
    };
    await Promise.all([
      waitForService(getBackendHealth, setJava,
        () => { if (!javaWasUp.current) { javaWasUp.current = true; onJavaUp?.(); } },
        () => { javaWasUp.current = false; }),
      waitForService(getPythonHealth, setPython),
    ]);
    checking.current = false;
    if (mounted.current) setIsChecking(false);
  }, [onJavaUp]);

  useEffect(() => {
    mounted.current = true;
    void refresh();
    const timer = window.setInterval(() => { void refresh(); }, 60_000);
    return () => { mounted.current = false; window.clearInterval(timer); };
  }, [refresh]);

  const label = (status: Status) => status === "checking" ? "Checking" : status === "up" ? "Online" : "Offline";
  const upCount = Number(java === "up") + Number(python === "up");
  const countClass = upCount === 2 ? "all-up" : upCount === 1 ? "part-up" : "all-down";
  return <section aria-label="Service status" className={`service-status ${countClass}`}>
    <button type="button" className="service-refresh" onClick={() => void refresh()} disabled={isChecking} aria-label="Refresh Java and Python service status">
      <span aria-hidden="true">⟳</span>
      <strong>{isChecking ? "Waiting for services…" : "Refresh services"}</strong>
    </button>
    <p className="service-count" role="status" aria-live="polite">Services {upCount}/2 up</p>
    <p className="service-details">Java: {label(java)} · Python: {label(python)}</p>
  </section>;
}
