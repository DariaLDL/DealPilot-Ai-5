import { setFetchImplementation } from "@workspace/api-client-react";

export type Account = { id: string; email: string; name: string };
type Session = { user: Account; token: string | null; expiresAt: number };
declare global {
  interface Window {
    DEALPILOT_CONFIG?: { apiBaseUrl?: string };
  }
}
const configured = window.DEALPILOT_CONFIG?.apiBaseUrl?.trim() || "";
const backend = configured
  ? new URL(configured)
  : new URL(window.location.origin);
if (
  !["https:", "http:"].includes(backend.protocol) ||
  backend.username ||
  backend.password ||
  backend.pathname !== "/" ||
  backend.search ||
  backend.hash ||
  (backend.protocol === "http:" &&
    !["localhost", "127.0.0.1"].includes(backend.hostname))
) {
  throw new Error(
    "В config.js укажите HTTPS origin API без пути или секретов.",
  );
}
export const API_ORIGIN = backend.origin;
export const crossOriginApi = API_ORIGIN !== window.location.origin;
const storageKey = `dealpilot-session:${API_ORIGIN}`;
let session: Session | null = null;
try {
  const stored = JSON.parse(sessionStorage.getItem(storageKey) || "null");
  if (
    stored?.expiresAt > Date.now() &&
    typeof stored.user?.id === "string" &&
    typeof stored.user?.email === "string" &&
    typeof stored.user?.name === "string" &&
    (stored.token === null || /^[a-f0-9]{64}$/.test(stored.token))
  )
    session = stored;
  else sessionStorage.removeItem(storageKey);
} catch {
  /* Storage may be disabled; keep the session in memory. */
}

export const cachedAccount = () =>
  session?.expiresAt && session.expiresAt > Date.now() ? session.user : null;
export const sessionToken = () =>
  session && session.expiresAt > Date.now() ? session.token : null;
export function clearSession() {
  session = null;
  try {
    sessionStorage.removeItem(storageKey);
  } catch {
    /* In-memory session cleared. */
  }
}
export function rememberAccount(
  data: Account & { sessionToken?: string; sessionExpiresAt?: string },
) {
  if (
    typeof data.id !== "string" ||
    typeof data.email !== "string" ||
    typeof data.name !== "string"
  )
    throw new Error("Некорректный ответ аккаунта.");
  const token = data.sessionToken ?? session?.token ?? null;
  if (crossOriginApi && !token)
    throw new Error(
      "Сервер не выдал сессию для этого сайта. Обновите backend DealPilot и проверьте настройки доступа.",
    );
  if (token && !/^[a-f0-9]{64}$/.test(token))
    throw new Error("Некорректный ответ сессии.");
  const expiresAt = data.sessionExpiresAt
    ? Date.parse(data.sessionExpiresAt)
    : (session?.expiresAt ?? Date.now() + 7 * 86400000);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now())
    throw new Error("Сессия истекла. Войдите ещё раз.");
  session = {
    user: { id: data.id, email: data.email, name: data.name },
    token,
    expiresAt,
  };
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(session));
  } catch {
    /* Retain in memory. */
  }
  return session.user;
}

export function apiUrl(path: string) {
  const url = new URL(path, API_ORIGIN);
  if (url.origin !== API_ORIGIN || !url.pathname.startsWith("/api/"))
    throw new Error("Недопустимый адрес API.");
  return url.href;
}
function connectionEvent(type: string) {
  window.dispatchEvent(new Event(type));
}
export class ApiConnectionError extends Error {
  constructor(public readonly reason: "starting" | "configuration") {
    super(
      reason === "starting"
        ? "Сервер ещё запускается. Попробуйте после подключения."
        : "По адресу API получен ответ сайта вместо JSON API. Проверьте config.js и адрес backend.",
    );
  }
}
export async function apiFetch(
  input: RequestInfo | URL,
  options: RequestInit & { timeoutMs?: number } = {},
): Promise<Response> {
  const { timeoutMs = 45000, ...init } = options;
  const original = input instanceof Request ? input : null;
  const url = apiUrl(original ? original.url : String(input));
  const request = new Request(
    original ? new Request(url, original) : url,
    init,
  );
  const headers = new Headers(request.headers);
  const token = sessionToken();
  if (token && !headers.has("Authorization"))
    headers.set("Authorization", `Bearer ${token}`);
  const pathname = new URL(url).pathname;
  if (crossOriginApi && /^\/api\/auth\/(login|register)$/.test(pathname))
    headers.set("X-DealPilot-Auth", "bearer");
  const controller = new AbortController();
  const abort = () => controller.abort(request.signal.reason);
  if (request.signal.aborted) abort();
  else request.signal.addEventListener("abort", abort, { once: true });
  const timer = window.setTimeout(
    () =>
      controller.abort(
        new Error("Сервер долго отвечает. Повторите после подключения."),
      ),
    timeoutMs,
  );
  try {
    const response = await fetch(request, {
      headers,
      signal: controller.signal,
      credentials: crossOriginApi ? "omit" : "same-origin",
    });
    const json = (response.headers.get("content-type") || "").includes("json");
    if (
      response.ok &&
      (response.headers.get("content-type") || "").includes("text/html")
    ) {
      const html = await response.text();
      throw new ApiConnectionError(
        /\brender\b/i.test(html) ? "starting" : "configuration",
      );
    }
    if (response.status >= 500 && !json)
      throw new ApiConnectionError("starting");
    if (pathname !== "/api/healthz" && json && response.status < 500)
      connectionEvent("dealpilot:server-reached");
    if (pathname !== "/api/healthz" && response.status >= 500)
      connectionEvent("dealpilot:server-unavailable");
    if (
      response.status === 401 &&
      !/^\/api\/auth\/(login|register)$/.test(pathname)
    ) {
      clearSession();
      connectionEvent("dealpilot:session-expired");
    }
    return response;
  } catch (error) {
    if (!request.signal.aborted && pathname !== "/api/healthz")
      connectionEvent("dealpilot:server-unavailable");
    throw error;
  } finally {
    clearTimeout(timer);
    request.signal.removeEventListener("abort", abort);
  }
}
setFetchImplementation(apiFetch);

export async function downloadApiFile(path: string, filename: string) {
  const response = await apiFetch(path);
  if (!response.ok) throw new Error("Не удалось скачать файл.");
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
