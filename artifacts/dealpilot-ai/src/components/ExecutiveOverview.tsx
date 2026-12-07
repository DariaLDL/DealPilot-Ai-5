import { useState } from "react";
import { Link } from "wouter";
import {
  useGetDealPilotApplications,
  type OpportunityState,
} from "@workspace/api-client-react";
import {
  BriefcaseBusiness,
  Wallet,
  Heart,
  Radar,
  FileUp,
  CalendarDays,
  Scale,
  ChevronRight,
  Plus,
  Layers3,
} from "lucide-react";
import { opportunities } from "../data/opportunities";
import { scoreOpportunity, type CompanyProfile } from "../lib/scoring";
import { getApplicationReminder, localToday } from "../lib/my-applications";

const stages = [
  "Найдено",
  "Отправлено",
  "Ожидаю ответа",
  "В работе",
  "Успешно",
  "Отказ",
];
const money = (value: number) =>
  new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(value) +
  " ₽";
export default function ExecutiveOverview({
  profile,
  states,
}: {
  profile: CompanyProfile;
  states: OpportunityState[];
}) {
  const query = useGetDealPilotApplications();
  const items = query.data?.applications ?? [];
  const [stage, setStage] = useState<string | null>(null);
  const selected = stage
    ? items.filter((item) => item.status === stage)
    : items;
  const ranked = opportunities
    .map((item) => ({ item, fit: scoreOpportunity(item, profile) }))
    .filter(({ fit }) => fit.suitable && fit.total !== null)
    .sort((a, b) => (b.fit.total ?? 0) - (a.fit.total ?? 0));
  const reminders = items
    .map((item) => ({
      item,
      reminder: getApplicationReminder(item, localToday()),
    }))
    .filter(({ reminder }) => reminder.level !== "none");
  const known = items.filter((item) => item.orderAmount !== null);
  return (
    <section className="executive page-enter">
      <header className="executive-heading">
        <div>
          <span className="eyebrow">ВАШ ОБЗОР</span>
          <h1>Рабочий центр</h1>
          <p>Заявки по этапам, суммы договоров и ближайшие сроки.</p>
        </div>
        <Link href="/my-applications" className="glass-button primary">
          <Plus size={16} />
          Добавить заявку
        </Link>
      </header>
      <div className="executive-metrics">
        {[
          {
            Icon: BriefcaseBusiness,
            label: "Заявок в работе",
            value: query.isError
              ? "—"
              : query.isLoading
                ? "…"
                : items.filter((x) => !["Успешно", "Отказ"].includes(x.status))
                    .length,
            meta: "По вашим сохранённым заявкам",
            href: "/board",
          },
          {
            Icon: Wallet,
            label: "Объём заявок",
            value: query.isError
              ? "—"
              : query.isLoading
                ? "…"
                : known.length
                  ? money(
                      known.reduce((sum, x) => sum + (x.orderAmount ?? 0), 0),
                    )
                  : "Нет данных",
            meta: "Только известные суммы договоров",
            href: "/finances",
          },
          {
            Icon: Heart,
            label: "В избранном",
            value: states.filter((x) => x.favorite).length,
            meta: "Демонстрационный каталог",
            href: "/favorites",
          },
        ].map(({ Icon, label, value, meta, href }) => (
          <Link
            className="executive-metric glass-panel"
            key={label}
            href={href}
          >
            <div>
              <span>{label}</span>
              <Icon size={18} />
            </div>
            <strong>{value}</strong>
            <small>
              {meta}
              <ChevronRight size={14} />
            </small>
          </Link>
        ))}
      </div>
      <div className="executive-grid">
        <article className="pipeline-panel glass-panel">
          <header className="panel-title">
            <div>
              <span className="eyebrow">ОТ ВОЗМОЖНОСТИ К РЕЗУЛЬТАТУ</span>
              <h2>Пульс заявок</h2>
            </div>
            <Layers3 size={20} />
          </header>
          <div
            className="pipeline-chart"
            aria-label="Распределение ваших заявок по этапам"
          >
            {stages.map((name, index) => {
              const count = items.filter((x) => x.status === name).length;
              return (
                <button
                  key={name}
                  onClick={() => setStage(stage === name ? null : name)}
                  aria-pressed={stage === name}
                  className={stage === name ? "selected" : ""}
                >
                  <span>{name}</span>
                  <div className="pipeline-track">
                    <i
                      style={{
                        width: items.length
                          ? `${(count / items.length) * 100}%`
                          : "0%",
                        opacity: 1 - index * 0.08,
                      }}
                    />
                  </div>
                  <b>{count}</b>
                </button>
              );
            })}
          </div>
          <div className="pipeline-list">
            <div className="panel-subheading">
              <strong>{stage || "Последние заявки"}</strong>
              <span>{selected.length}</span>
              {stage && (
                <button onClick={() => setStage(null)}>Все этапы</button>
              )}
            </div>
            {query.isError ? (
              <p role="alert">
                Не удалось загрузить заявки. Проверьте подключение.
              </p>
            ) : query.isLoading ? (
              <p>Загружаем заявки…</p>
            ) : selected.length ? (
              selected.slice(0, 3).map((item) => (
                <Link key={item.id} href="/board" className="pipeline-item">
                  <div>
                    <strong>{item.title}</strong>
                    <span>{item.organization}</span>
                  </div>
                  <span className="glass-tag">{item.status}</span>
                </Link>
              ))
            ) : (
              <div className="premium-empty">
                <BriefcaseBusiness size={26} />
                <strong>
                  {stage
                    ? "На этом этапе пока пусто"
                    : "Здесь начинается ваша следующая сделка"}
                </strong>
                <p>Добавьте заявку или перенесите её на нужный этап.</p>
                <Link href="/my-applications">Создать заявку</Link>
              </div>
            )}
          </div>
        </article>
        <aside className="executive-side">
          <article className="radar-panel glass-panel">
            <div className="panel-title">
              <span className="eyebrow">AI RADAR</span>
              <Radar size={20} />
            </div>
            <h2>В фокусе вашего профиля</h2>
            <p>
              Совпадения из демо-каталога. Оценка соответствия, а не вероятность
              победы.
            </p>
            {ranked.slice(0, 3).map(({ item, fit }) => (
              <Link
                href={`/catalog?open=${encodeURIComponent(item.id)}`}
                className="radar-pick"
                key={item.id}
              >
                <strong>{item.title}</strong>
                <b>{fit.total}%</b>
              </Link>
            ))}
            {!ranked.length && (
              <p>Пока нет подходящих демо-закупок. Уточните профиль.</p>
            )}
            <Link className="panel-link" href="/radar">
              Открыть радар
              <ChevronRight size={15} />
            </Link>
          </article>
          <article className="deadline-panel glass-panel">
            <div className="panel-title">
              <span className="eyebrow">ТРЕБУЕТ ВНИМАНИЯ</span>
              <CalendarDays size={18} />
            </div>
            <h2>
              {query.isError
                ? "Нет данных"
                : query.isLoading
                  ? "Подключаем данные…"
                  : reminders.length
                    ? `${reminders.length} напоминаний`
                    : "Нет актуальных напоминаний"}
            </h2>
            <p>
              {query.isError
                ? "Не удалось проверить сроки заявок."
                : reminders.length
                  ? reminders[0].reminder.label
                  : "Актуальные напоминания появятся здесь после добавления сроков."}
            </p>
            <Link className="panel-link" href="/alerts">
              Центр уведомлений
              <ChevronRight size={15} />
            </Link>
          </article>
        </aside>
      </div>
      <div className="executive-tools">
        {[
          {
            Icon: FileUp,
            title: "Импорт данных",
            text: "Ваши реальные закупки",
            href: "/import",
          },
          {
            Icon: Scale,
            title: "Поставщики",
            text: "Сравнить предложения",
            href: "/supplier-comparison",
          },
          {
            Icon: CalendarDays,
            title: "Календарь",
            text: "Следующий важный срок",
            href: "/calendar",
          },
        ].map(({ Icon, title, text, href }) => (
          <Link href={href} key={href} className="glass-panel">
            <Icon size={21} />
            <div>
              <strong>{title}</strong>
              <span>{text}</span>
            </div>
            <ChevronRight size={16} />
          </Link>
        ))}
      </div>
    </section>
  );
}
