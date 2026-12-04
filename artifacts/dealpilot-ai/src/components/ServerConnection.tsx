import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { apiFetch, API_ORIGIN, ApiConnectionError } from "../lib/api";
import "./server-connection.css";

type State =
  | "checking"
  | "warming"
  | "connected"
  | "unavailable"
  | "offline"
  | "configuration-error"
  | "database-error";
const ConnectionContext = createContext<{
  state: State;
  detail: string;
  retry: () => void;
}>({
  state: "checking",
  detail: "",
  retry: () => {},
});
export const useServerConnection = () => useContext(ConnectionContext);
export function ServerConnectionProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [state, setState] = useState<State>("checking");
  const [detail, setDetail] = useState("");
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
        if (disposed || current.signal.aborted) return;
        if ([401, 403, 404].includes(response.status)) {
          setState("configuration-error");
          setDetail(
            response.status === 403
              ? "Домен сайта не разрешён. Проверьте FRONTEND_ORIGINS в Render."
              : "Не найден корректный health-check API. Проверьте config.js и обновление backend в Render.",
          );
          timer = setTimeout(probe, 15000);
          return;
        }
        if (!(response.headers.get("content-type") || "").includes("json"))
          throw new ApiConnectionError("configuration");
        const data = await response.json();
        if (disposed || current.signal.aborted) return;
        if (response.status === 503 && data.status === "unavailable") {
          setState(
            data.code === "AUTH_SCHEMA_UNAVAILABLE"
              ? "configuration-error"
              : "database-error",
          );
          setDetail(
            data.code === "AUTH_SCHEMA_UNAVAILABLE"
              ? "Таблицы авторизации не готовы. В Render проверьте выполнение pnpm db:migrate перед pnpm start."
              : "API отвечает, но PostgreSQL недоступен. Проверьте DATABASE_URL и состояние существующей базы в Render.",
          );
          timer = setTimeout(probe, 15000);
          return;
        }
        if (response.ok && data?.status !== "ok") {
          setState("configuration-error");
          setDetail(
            "Не найден корректный health-check API. Проверьте config.js и обновление backend в Render.",
          );
          timer = setTimeout(probe, 15000);
          return;
        }
        if (!response.ok || data.status !== "ok") throw new Error("not ready");
        failures = 0;
        setDetail("");
        setState("connected");
        timer = setTimeout(probe, 60000);
      } catch (error) {
        if (disposed || current.signal.aborted) return;
        if (
          error instanceof ApiConnectionError &&
          error.reason === "configuration"
        ) {
          setState("configuration-error");
          setDetail(error.message);
          timer = setTimeout(probe, 15000);
          return;
        }
        failures++;
        setState(
          navigator.onLine
            ? failures < 5
              ? "warming"
              : "unavailable"
            : "offline",
        );
        setDetail(
          "Браузер не получает ответ API. Проверьте доступность backend и FRONTEND_ORIGINS в Render. Сбой сети и запрет CORS браузер сообщает одинаково.",
        );
        timer = setTimeout(probe, Math.min(15000, 2000 * failures));
      }
    }
    retry.current = () => {
      failures = 0;
      setDetail("");
      setState(navigator.onLine ? "checking" : "offline");
      void probe();
    };
    const reached = () => {
      if (!disposed) {
        setState("connected");
        setDetail("");
      }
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
    <ConnectionContext.Provider
      value={{ state, detail, retry: () => retry.current() }}
    >
      {children}
    </ConnectionContext.Provider>
  );
}
export function ServerConnectionStatus() {
  const { state, detail, retry } = useServerConnection();
  const labels = {
    checking: "Подключаемся к серверу…",
    warming: "Сервер просыпается…",
    connected: "Сервер подключён",
    unavailable: "Сервер пока недоступен",
    offline: "Нет подключения к интернету",
    "configuration-error": "Ошибка настройки подключения",
    "database-error": "База данных недоступна",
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
              : state === "configuration-error" || state === "database-error"
                ? "Серверу требуется проверка настроек. Сайт остаётся открыт."
                : "Сайт уже открыт. Данные появятся после подключения."}
          </small>
        )}
        {["unavailable", "configuration-error", "database-error"].includes(
          state,
        ) && (
          <details>
            <summary>Диагностика подключения</summary>
            <small>{detail}</small>
            <small>
              API: {API_ORIGIN}
              <br />
              Сайт: {window.location.origin}
            </small>
          </details>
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
