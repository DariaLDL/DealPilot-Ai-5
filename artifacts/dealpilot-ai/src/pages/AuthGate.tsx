import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import "./auth.css";

type Account = { id: string; email: string; name: string };
const AccountContext = createContext<Account | null>(null);
export const useAccount = () => useContext(AccountContext);

export function AuthGate({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Account | null>(null);
  const [loading, setLoading] = useState(true);
  const [register, setRegister] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  useEffect(() => {
    fetch("/api/auth/me")
      .then(async (r) => {
        if (r.ok) setUser(await r.json());
        else if (r.status !== 401) setError("Сервер недоступен");
      })
      .catch(() => setError("Сервер недоступен"))
      .finally(() => setLoading(false));
  }, []);
  if (loading) return <p role="status">Загрузка аккаунта…</p>;
  if (user)
    return (
      <AccountContext.Provider value={user}>
        <div className="account-bar">
          <span>{user.name || user.email}</span>
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const r = await fetch("/api/auth/logout", { method: "POST" });
                if (!r.ok) throw new Error();
                await qc.cancelQueries();
                qc.clear();
                setUser(null);
                setPassword("");
                setError("");
              } catch {
                setError("Не удалось выйти");
              } finally {
                setBusy(false);
              }
            }}
          >
            Выйти
          </button>
          {error && <span role="alert">{error}</span>}
        </div>
        {children}
      </AccountContext.Provider>
    );
  return (
    <main className="fw auth-page">
      <section className="auth-card">
        <div className="fw-kicker">DEALPILOT AI / 5.0</div>
        <h1>DealPilot AI</h1>
        <p>
          {register ? "Создайте аккаунт" : "Войдите в рабочее пространство"}
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              const r = await fetch(
                "/api/auth/" + (register ? "register" : "login"),
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ email, password, name }),
                },
              );
              const data = await r.json();
              if (!r.ok) throw new Error(data.error || "Ошибка входа");
              qc.clear();
              setUser(data);
              setPassword("");
            } catch (e) {
              setError(e instanceof Error ? e.message : "Ошибка входа");
            } finally {
              setBusy(false);
            }
          }}
        >
          {register && (
            <label>
              Имя
              <input
                autoComplete="name"
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
          )}
          <label>
            Email
            <input
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label>
            Пароль
            <input
              type="password"
              autoComplete={register ? "new-password" : "current-password"}
              required
              minLength={10}
              maxLength={128}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <button disabled={busy}>
            {busy ? "Подождите…" : register ? "Регистрация" : "Войти"}
          </button>
        </form>
        <button
          disabled={busy}
          onClick={() => {
            setRegister(!register);
            setError("");
          }}
        >
          {register ? "Уже есть аккаунт" : "Создать аккаунт"}
        </button>
        {error && <p role="alert">{error}</p>}
      </section>
    </main>
  );
}
