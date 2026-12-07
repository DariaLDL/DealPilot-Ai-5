import { useState } from "react";
import { Link } from "wouter";
import {
  Command,
  Search,
  Radar,
  SlidersHorizontal,
  Check,
  X,
  LayoutDashboard,
  GitBranch,
  Wallet,
  ChevronRight,
} from "lucide-react";
import { opportunities, industries } from "../data/opportunities";
import { defaultProfile, scoreOpportunity } from "../lib/scoring";
import ContractModel from "../components/ContractModel";
const stages = ["Найдено", "В работе", "Отправлено", "Успешно"];
const money = (n: number) =>
  new Intl.NumberFormat("ru-RU", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(n) + " ₽";
export default function Landing({ embedded = false }: { embedded?: boolean }) {
  const [tab, setTab] = useState("radar"),
    [query, setQuery] = useState(""),
    [industry, setIndustry] = useState(""),
    [selected, setSelected] = useState(opportunities[2]);
  const [profileId, setProfileId] = useState(opportunities[2].id);
  const profileRecord = opportunities.find((x) => x.id === profileId)!;
  const [pipeline, setPipeline] = useState([0, 1, 1, 2]);
  const profile = {
    ...defaultProfile,
    industry: profileRecord.industry,
    homeRegion: profileRecord.region,
    targetRegions: [profileRecord.region],
    minBudgetRub: 0,
    maxBudgetRub: 1e9,
    productsServices: profileRecord.keywords.join(", "),
    keywords: profileRecord.keywords.join(", "),
  };
  const fit = scoreOpportunity(selected, profile);
  const filtered = opportunities.filter(
    (x) =>
      (!industry || x.industry === industry) &&
      (!query ||
        `${x.title} ${x.buyer}`.toLowerCase().includes(query.toLowerCase())),
  );
  return (
    <div className={`product-site ${embedded ? "embedded" : ""}`}>
      <header className="site-nav">
        <Link href="/landing" className="dp-logo">
          <Command size={24} strokeWidth={1.6} />
          dealpilot<span>AI</span>
        </Link>
        <nav aria-label="О продукте">
          <a href="#product">Продукт</a>
          <a href="#economics">Экономика</a>
          <a href="#process">Рабочий процесс</a>
        </nav>
        <Link href="/login" className="site-signin">
          Войти в аккаунт
        </Link>
      </header>
      <main>
        <section className="editorial-hero">
          <div className="release-label">
            <span />
            DEALPILOT / PROCUREMENT WORKSPACE
          </div>
          <div className="hero-grid">
            <h1>
              Закупки.
              <br />
              <span>
                В цифрах
                <br />и решениях.
              </span>
            </h1>
            <div className="hero-brief">
              <p>
                Оцените соответствие закупки, рассчитайте затраты и проведите
                заявку до контракта. Без переключения между таблицами и чатами.
              </p>
              <Link className="action-primary" href="/register">
                Создать аккаунт
              </Link>
              <a className="text-action" href="#product">
                Посмотреть интерфейс
              </a>
              <small>
                Реальные закупки — из вашего импорта.
                <br />
                Публичная демонстрация — на примерах.
              </small>
            </div>
          </div>
        </section>
        <section
          className="product-demo"
          id="product"
          aria-label="Интерактивная демонстрация DealPilot"
        >
          <header className="demo-chrome">
            <span>
              <Command size={17} />
              dealpilot / preview
            </span>
            <span className="demo-label">Демонстрационные данные</span>
          </header>
          <div className="demo-body">
            <nav className="demo-tabs" aria-label="Раздел демонстрации">
              {[
                { id: "radar", Icon: Radar, label: "AI Radar" },
                {
                  id: "pipeline",
                  Icon: GitBranch,
                  label: "Динамика контрактов",
                },
                { id: "finance", Icon: Wallet, label: "Финансовая модель" },
              ].map(({ id, Icon, label }) => (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  aria-pressed={tab === id}
                >
                  <Icon size={16} />
                  {label}
                </button>
              ))}
            </nav>
            <div className="demo-view" key={tab}>
              {tab === "radar" && (
                <>
                  <div className="demo-title">
                    <div>
                      <span className="eyebrow">ПОДБОР ПО ПРОФИЛЮ</span>
                      <h2>Проверьте, что подходит компании.</h2>
                    </div>
                    <b>
                      {filtered.length}
                      <small>из {opportunities.length} примеров</small>
                    </b>
                  </div>
                  <div className="demo-filters">
                    <label>
                      <Search size={16} />
                      <input
                        aria-label="Поиск в демонстрации"
                        placeholder="Название закупки или заказчик"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                      />
                    </label>
                    <select
                      aria-label="Отрасль в демонстрации"
                      value={industry}
                      onChange={(e) => setIndustry(e.target.value)}
                    >
                      <option value="">Все отрасли</option>
                      {industries.map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                    <select
                      aria-label="Профиль демо-компании"
                      value={profileId}
                      onChange={(e) => setProfileId(e.target.value)}
                    >
                      {[
                        opportunities[2],
                        opportunities[0],
                        opportunities[1],
                      ].map((x) => (
                        <option key={x.id} value={x.id}>
                          Компания: {x.industry}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="demo-procurements">
                    <div className="demo-list">
                      {filtered.slice(0, 5).map((x) => (
                        <button
                          key={x.id}
                          className={selected.id === x.id ? "chosen" : ""}
                          onClick={() => setSelected(x)}
                          aria-pressed={selected.id === x.id}
                        >
                          <span>
                            {x.industry}
                            <small>{x.region}</small>
                          </span>
                          <strong>
                            {x.title}
                            <small>{x.buyer}</small>
                          </strong>
                          <b>
                            {money(x.budgetPrice ?? x.budgetMax ?? 0)}
                            <ChevronRight size={14} />
                          </b>
                        </button>
                      ))}
                      {!filtered.length && (
                        <p className="demo-empty">
                          Нет совпадений. Измените поиск или отрасль.
                        </p>
                      )}
                    </div>
                    <aside className="demo-assessment">
                      <span className="eyebrow">ОЦЕНКА СООТВЕТСТВИЯ</span>
                      <strong>
                        {fit.total === null ? "—" : fit.total + "%"}
                      </strong>
                      <p>
                        Профиль примера: {profileRecord.industry},{" "}
                        {profileRecord.region}. Товары и услуги заданы профилем
                        демо-компании.
                      </p>
                      {fit.criteria.slice(0, 4).map((x) => (
                        <div key={x.id}>
                          {x.passed ? <Check size={14} /> : <X size={14} />}
                          <span>{x.label}</span>
                        </div>
                      ))}
                      <small>
                        Оценка по правилам DealPilot. Не вероятность победы.
                      </small>
                    </aside>
                  </div>
                </>
              )}
              {tab === "pipeline" && (
                <>
                  <div className="demo-title">
                    <div>
                      <span className="eyebrow">ПРИМЕР ПОРТФЕЛЯ</span>
                      <h2>Как меняется воронка.</h2>
                    </div>
                    <span className="demo-label">
                      Изменения только в демонстрации
                    </span>
                  </div>
                  <div className="demo-pipeline-chart">
                    {stages.map((s, i) => (
                      <div key={s}>
                        <b>{pipeline.filter((n) => n === i).length}</b>
                        <div>
                          <i
                            style={{
                              height:
                                (pipeline.filter((n) => n === i).length / 4) *
                                  100 +
                                "%",
                            }}
                          />
                        </div>
                        <span>{s}</span>
                      </div>
                    ))}
                  </div>
                  <div className="demo-contracts">
                    {opportunities.slice(0, 4).map((x, i) => (
                      <div key={x.id}>
                        <strong>{x.title}</strong>
                        <select
                          aria-label={"Этап примера " + (i + 1)}
                          value={pipeline[i]}
                          onChange={(e) =>
                            setPipeline((p) =>
                              p.map((n, j) =>
                                j === i ? Number(e.target.value) : n,
                              ),
                            )
                          }
                        >
                          {stages.map((s, j) => (
                            <option key={s} value={j}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </>
              )}
              {tab === "finance" && <ContractModel />}
            </div>
          </div>
          <footer>
            Попробуйте фильтры, выберите закупку или измените этап. Данные
            демонстрации не сохраняются в аккаунт.
          </footer>
        </section>
        <section className="radar-story">
          <div className="story-index">01 / ОЦЕНКА</div>
          <div>
            <h2>
              Баллы можно
              <br />
              объяснить.
            </h2>
            <p>
              Отрасль, продукция, регион и бюджет. DealPilot показывает причины
              совпадений и отказов, чтобы вы могли проверить решение.
            </p>
            <Link href="/radar" className="text-action">
              Открыть AI Radar
            </Link>
          </div>
          <div className="criteria-ledger">
            {[
              {
                name: "Обязательные условия",
                text: "Регион, бюджет, исключающие слова",
                value: "Допуск",
              },
              {
                name: "Категория компании",
                text: "Совпадение отрасли",
                value: "30",
              },
              {
                name: "Товары и услуги",
                text: "Совпадение конкретной продукции",
                value: "50",
              },
              {
                name: "Ключевые слова",
                text: "Дополнительные совпадения",
                value: "20",
              },
            ].map((x) => (
              <div key={x.name}>
                <div>
                  <strong>{x.name}</strong>
                  <small>{x.text}</small>
                </div>
                <b>{x.value}</b>
              </div>
            ))}
          </div>
        </section>
        <section className="economics-story" id="economics">
          <header>
            <span className="story-index">02 / ЭКОНОМИКА</span>
            <h2>
              Цена контракта —<br />
              ещё не прибыль.
            </h2>
            <p>
              Измените значения: результат, маржа и точка безубыточности
              пересчитываются сразу. Та же модель доступна в рабочем
              пространстве.
            </p>
          </header>
          <ContractModel />
        </section>
        <section className="process-story" id="process">
          <span className="story-index">03 / ИСПОЛНЕНИЕ</span>
          <h2>
            Отобрать. Проверить.
            <br />
            Довести до результата.
          </h2>
          <div className="process-steps">
            {[
              {
                title: "Собрать контекст",
                text: "Импорт CSV, критерии компании, документы и профиль заказчика.",
                href: "/import",
              },
              {
                title: "Оценить участие",
                text: "Сопоставление требований, экономический сценарий и вопросы AI-ассистенту.",
                href: "/assistant",
              },
              {
                title: "Контролировать работу",
                text: "Канбан, сроки, платежи и расходы в карточках ваших проектов.",
                href: "/board",
              },
            ].map((x) => (
              <Link key={x.title} href={x.href}>
                <h3>{x.title}</h3>
                <p>{x.text}</p>
                <ChevronRight size={19} />
              </Link>
            ))}
          </div>
        </section>
        <section className="site-close">
          <h2>
            Соберите рабочий
            <br />
            процесс вашей компании.
          </h2>
          <Link href="/register" className="action-primary">
            Начать работу
          </Link>
        </section>
      </main>
      <footer className="site-footer">
        <span>DealPilot AI / 5.0</span>
        <span>Закупки · сделки · финансы</span>
        <Link href="/login">Войти</Link>
      </footer>
    </div>
  );
}
