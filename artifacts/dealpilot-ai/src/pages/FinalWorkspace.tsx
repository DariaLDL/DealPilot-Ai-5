import { apiFetch } from "../lib/api";
import { useState } from "react";
import { useAccount } from "./AuthGate";
import { buildApplicationsPdfDefinition } from "../lib/applications-pdf";
import { downloadComparisonPdf } from "../lib/comparison-pdf";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetDealPilotApplications,
  useUpdateDealPilotApplication,
  getGetDealPilotApplicationsQueryKey,
  type DealPilotApplication,
  type DealPilotApplicationInput,
} from "@workspace/api-client-react";
import {
  applicationInput,
  getApplicationReminder,
  localToday,
} from "../lib/my-applications";
import { opportunities } from "../data/opportunities";
import { scoreOpportunity, type CompanyProfile } from "../lib/scoring";
import "./final-workspace.css";
const stages: DealPilotApplicationInput["status"][] = [
  "Найдено",
  "Отправлено",
  "Ожидаю ответа",
  "В работе",
  "Успешно",
  "Отказ",
];
const money = (n: number) =>
  n.toLocaleString("ru-RU", { maximumFractionDigits: 0 }) + " ₽";
export function Landing() {
  return (
    <main className="fw landing">
      <div className="fw-kicker">DEALPILOT / PROCUREMENT INTELLIGENCE</div>
      <h1>
        От возможности
        <br />к контракту.
      </h1>
      <p>
        Оценивайте закупки, управляйте заявками и моделируйте экономику сделок в
        едином рабочем пространстве.
      </p>
      <Link className="fw-button" href="/">
        Открыть рабочее пространство →
      </Link>
      <div className="fw-grid">
        {[
          "Радар закупок",
          "Контроль сделок",
          "Финансовая модель",
          "AI-помощник",
        ].map((x) => (
          <article key={x}>
            <h2>{x}</h2>
            <p>Инструменты для принятия решений.</p>
          </article>
        ))}
      </div>
    </main>
  );
}
export function FinalWorkspace({
  mode,
  profile,
}: {
  mode: string;
  profile: CompanyProfile;
}) {
  const q = useGetDealPilotApplications();
  const qc = useQueryClient();
  const update = useUpdateDealPilotApplication();
  const items = q.data?.applications ?? [];
  const [error, setError] = useState("");
  const [id, setId] = useState(opportunities[0].id);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [revenue, setRevenue] = useState(1000000);
  const [cost, setCost] = useState(700000);
  const [extra, setExtra] = useState(100000);
  const account = useAccount();
  const selected = opportunities.find((x) => x.id === id) ?? opportunities[0];
  const fit = scoreOpportunity(selected, profile);
  const move = (
    item: DealPilotApplication,
    status: DealPilotApplicationInput["status"],
  ) => {
    setError("");
    update.mutate(
      {
        id: item.id,
        data: applicationInput({
          ...item,
          status,
        }) as DealPilotApplicationInput,
      },
      {
        onSuccess: () => {
          void qc.invalidateQueries({
            queryKey: getGetDealPilotApplicationsQueryKey(),
          });
        },
        onError: (e) => setError(String(e)),
      },
    );
  };
  const ask = async () => {
    if (!question.trim()) return;
    setBusy(true);
    setError("");
    setAnswer("");
    try {
      const r = await apiFetch("/api/dealpilot/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question,
          procurement: selected,
          assessment: fit,
          profile,
        }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error ?? "Ошибка API");
      setAnswer(d.answer);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="fw">
      <div className="fw-kicker">DEALPILOT / OPERATIONS 05</div>
      <h1>
        {
          {
            board: "Канбан заявок",
            assistant: "AI Copilot",
            alerts: "Центр уведомлений",
            account: "Личный кабинет",
            model: "Экономика контракта",
            report: "Отчёт по заявкам",
          }[mode]
        }
      </h1>
      {error && <p role="alert">{error}</p>}
      {["board", "alerts", "report"].includes(mode) && q.isError && (
        <p role="alert">Не удалось загрузить заявки.</p>
      )}
      {["board", "alerts", "report"].includes(mode) && q.isLoading && (
        <p>Загрузка…</p>
      )}
      {mode === "board" && (
        <>
          <Link href="/my-applications">Создать заявку →</Link>
          <div className="fw-board">
            {stages.map((s) => (
              <article
                key={s}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  const item = items.find(
                    (x) => x.id === e.dataTransfer.getData("text/plain"),
                  );
                  if (item) move(item, s);
                }}
              >
                <h3>
                  {s} · {items.filter((x) => x.status === s).length}
                </h3>
                {items
                  .filter((x) => x.status === s)
                  .map((x) => (
                    <div
                      className="fw-ticket"
                      key={x.id}
                      draggable
                      onDragStart={(e) =>
                        e.dataTransfer.setData("text/plain", x.id)
                      }
                    >
                      <strong>{x.title}</strong>
                      <p>
                        {x.organization} · {money(x.orderAmount ?? 0)}
                      </p>
                      <select
                        aria-label="Этап"
                        value={x.status}
                        disabled={update.isPending}
                        onChange={(e) =>
                          move(
                            x,
                            e.target
                              .value as DealPilotApplicationInput["status"],
                          )
                        }
                      >
                        {stages.map((y) => (
                          <option key={y}>{y}</option>
                        ))}
                      </select>
                    </div>
                  ))}
              </article>
            ))}
          </div>
        </>
      )}
      {mode === "assistant" && (
        <article>
          <p>
            Анализ демонстрационной закупки. Не заменяет проверку документации.
          </p>
          <select
            aria-label="Закупка для анализа"
            value={id}
            onChange={(e) => setId(e.target.value)}
          >
            {opportunities.map((x) => (
              <option key={x.id} value={x.id}>
                {x.title}
              </option>
            ))}
          </select>
          <p>
            Соответствие: {fit.total === null ? "Не подходит" : fit.total + "%"}
          </p>
          {fit.criteria.map((x) => (
            <p key={x.id}>
              {x.passed ? "✓" : "!"} {x.label}: {x.explanation}
            </p>
          ))}
          <textarea
            aria-label="Вопрос помощнику"
            maxLength={4000}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Какие риски и что проверить перед участием?"
          />
          <button onClick={ask} disabled={busy || !question.trim()}>
            {busy ? "Анализ…" : "Спросить AI"}
          </button>
          <div className="fw-answer" role="status">
            {answer}
          </div>
        </article>
      )}
      {mode === "alerts" && (
        <article>
          {items
            .map((x) => ({ x, r: getApplicationReminder(x, localToday()) }))
            .filter(({ r }) => r.level !== "none")
            .map(({ x, r }) => (
              <p key={x.id}>
                <strong>{x.title}</strong> — {r.label}
              </p>
            ))}
          <Link href="/calendar">Открыть календарь →</Link>
        </article>
      )}
      {mode === "account" && (
        <article>
          <p>Данные рабочего пространства привязаны к вашему аккаунту.</p>
          <p>Имя: {account?.name || "Не указано"}</p>
          <p>Email: {account?.email}</p>
          <p>{profile.companyName}</p>
          <Link href="/profile">Настройки компании →</Link>
        </article>
      )}
      {mode === "model" && (
        <article>
          {[
            { label: "Выручка", value: revenue, set: setRevenue },
            { label: "Прямые затраты", value: cost, set: setCost },
            { label: "Прочие затраты и налоги", value: extra, set: setExtra },
          ].map((x) => (
            <label key={x.label}>
              {x.label}
              <input
                type="number"
                min="0"
                value={x.value}
                onChange={(e) =>
                  x.set(Math.max(0, Number(e.target.value) || 0))
                }
              />
            </label>
          ))}
          <h2>{money(revenue - cost - extra)}</h2>
          <p>
            Маржа:{" "}
            {revenue
              ? (((revenue - cost - extra) / revenue) * 100).toFixed(1) + "%"
              : "—"}
          </p>
          <p>Точка безубыточности: {money(cost + extra)}</p>
        </article>
      )}
      {mode === "report" && (
        <article className="fw-print">
          <button
            disabled={busy || q.isLoading || q.isError}
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                await downloadComparisonPdf(
                  buildApplicationsPdfDefinition(items),
                  "dealpilot-applications.pdf",
                );
              } catch {
                setError("Не удалось создать PDF. Повторите попытку.");
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Формируем PDF…" : "Скачать PDF"}
          </button>
          <button onClick={() => window.print()}>Печать</button>
          <h2>
            Сумма заявок:{" "}
            {money(items.reduce((a, x) => a + (x.orderAmount ?? 0), 0))}
          </h2>
          {stages.map((s) => (
            <div key={s}>
              <p>
                {s}: {items.filter((x) => x.status === s).length}
              </p>
              <div className="fw-bar">
                <i
                  style={{
                    width: `${items.length ? (items.filter((x) => x.status === s).length / items.length) * 100 : 0}%`,
                  }}
                />
              </div>
            </div>
          ))}
          {items.map((x) => (
            <p key={x.id}>
              {x.title} · {x.status} · {money(x.orderAmount ?? 0)}
            </p>
          ))}
        </article>
      )}
    </section>
  );
}
