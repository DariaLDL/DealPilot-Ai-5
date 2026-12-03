import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../lib/api";
import "./server-connection.css";

type State = "checking" | "warming" | "connected" | "unavailable" | "offline";
const ConnectionContext = createContext<{ state: State; retry: () => void }>({
  state: "checking",
  retry: () => {},
});
export const useServerConnection = () => useContext(ConnectionContext);
export function ServerConnectionProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [state, setState] = useState<State>("checking");
  const queries = useQueryClient();
  useEffect(() => {
    if (state === "connected") void queries.refetchQueries({ type: "active" });
  }, [state, queries]);
  const retry = useRef<() => void>(() => {});
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>,
      controller: AbortController | null = null,
      disposed = false,
      failures = 0;
    async function probe() {
      clearTimeout(timer);
      controller?.abort();
      if (disposed || document.hidden) return;
      if (!navigator.onLine) {
        setState("offline");
        return;
      }
      const current = new AbortController();
      controller = current;
      try {
        const response = await apiFetch("/api/healthz", {
          signal: current.signal,
          timeoutMs: 8000,
        });
        const data = await response.json();
        if (!response.ok || data.status !== "ok") throw new Error("not ready");
        if (disposed || current.signal.aborted) return;
        failures = 0;
        setState("connected");
        timer = setTimeout(probe, 60000);
      } catch {
        if (disposed || current.signal.aborted) return;
        failures++;
        setState(
          navigator.onLine
            ? failures < 5
              ? "warming"
              : "unavailable"
            : "offline",
        );
        timer = setTimeout(probe, Math.min(15000, 2000 * failures));
      }
    }
    retry.current = () => {
      failures = 0;
      setState(navigator.onLine ? "checking" : "offline");
      void probe();
    };
    const reached = () => {
      if (!disposed) setState("connected");
    };
    const unavailable = () => {
      setState(navigator.onLine ? "warming" : "offline");
      void probe();
    };
    const visibility = () => {
      if (document.hidden) {
        clearTimeout(timer);
        controller?.abort();
      } else void probe();
    };
    window.addEventListener("online", retry.current);
    window.addEventListener("offline", unavailable);
    window.addEventListener("dealpilot:server-reached", reached);
    window.addEventListener("dealpilot:server-unavailable", unavailable);
    document.addEventListener("visibilitychange", visibility);
    void probe();
    return () => {
      disposed = true;
      clearTimeout(timer);
      controller?.abort();
      window.removeEventListener("online", retry.current);
      window.removeEventListener("offline", unavailable);
      window.removeEventListener("dealpilot:server-reached", reached);
      window.removeEventListener("dealpilot:server-unavailable", unavailable);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);
  return (
    <ConnectionContext.Provider value={{ state, retry: () => retry.current() }}>
      {children}
    </ConnectionContext.Provider>
  );
}
export function ServerConnectionStatus() {
  const { state, retry } = useServerConnection();
  const labels = {
    checking: "Подключаемся к серверу…",
    warming: "Сервер просыпается…",
    connected: "Сервер подключён",
    unavailable: "Сервер пока недоступен",
    offline: "Нет подключения к интернету",
  };
  return (
    <aside
      className={`server-connection connection-${state}`}
      aria-label="Подключение к серверу"
      data-testid="server-connection"
    >
      <span className="connection-dot" aria-hidden="true" />
      <div role="status" aria-live="polite">
        <strong>{labels[state]}</strong>
        {state !== "connected" && (
          <small>
            {state === "offline"
              ? "Проверьте интернет. Сайт остаётся открыт."
              : "Сайт уже открыт. Данные появятся после подключения."}
          </small>
        )}
      </div>
      {state !== "connected" && (
        <button type="button" onClick={retry}>
          Повторить подключение
        </button>
      )}
    </aside>
  );
}
