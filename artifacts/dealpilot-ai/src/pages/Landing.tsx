import { Link } from "wouter";
import {
  ChartNoAxesCombined,
  Layers3,
  Radar,
  ShieldCheck,
  Command,
  SlidersHorizontal,
  PanelTop,
  LockKeyhole,
} from "lucide-react";
import LiquidObject from "../components/LiquidObject";

export default function Landing({ embedded = false }: { embedded?: boolean }) {
  return (
    <div className={`premium-landing ${embedded ? "embedded-landing" : ""}`}>
      <header className="public-nav">
        <Link href="/landing" className="dp-logo">
          <span className="dp-symbol">
            <Command size={22} strokeWidth={1.5} />
          </span>
          dealpilot<span className="logo-ai">AI</span>
        </Link>
        <nav aria-label="О продукте">
          <a href="#possibilities">Возможности</a>
          <a href="#workflow">Как это работает</a>
        </nav>
        <Link href="/login" className="public-login">
          Войти
        </Link>
      </header>
      <main>
        <section className="public-hero">
          <div className="public-hero-copy">
            <span className="eyebrow">РАБОЧЕЕ ПРОСТРАНСТВО / 5.0</span>
            <h1>
              Каждая сделка.
              <br />
              Под вашим
              <br />
              <span>контролем.</span>
            </h1>
            <p>
              От первой возможности до финансового результата. Закупки,
              AI-анализ и работа с контрактами — в одном ясном интерфейсе.
            </p>
            <div className="public-actions">
              <Link href="/register" className="glass-button primary">
                Создать аккаунт
              </Link>
              <Link href="/login" className="glass-button secondary">
                Открыть DealPilot
              </Link>
            </div>
            <div className="hero-caption">
              <LockKeyhole size={13} />
              Личное пространство. Ваши данные под вашим контролем.
            </div>
          </div>
          <div className="public-sculpture">
            <LiquidObject />
            <div className="sculpture-label label-top">
              <Radar size={17} />
              <div>
                <strong>Точность в деталях</strong>
                <small>Прозрачная оценка соответствия</small>
              </div>
            </div>
            <div className="sculpture-label label-bottom">
              <ChartNoAxesCombined size={17} />
              <div>
                <strong>Ясность в решениях</strong>
                <small>Экономика каждого контракта</small>
              </div>
            </div>
            <span className="object-caption">Clarity, by design.</span>
          </div>
        </section>
        <div className="public-principles">
          <span>
            <ShieldCheck size={17} />
            Личный аккаунт
          </span>
          <span>
            <SlidersHorizontal size={17} />
            Управляемые критерии
          </span>
          <span>
            <Layers3 size={17} />
            Единый рабочий процесс
          </span>
        </div>
        <section className="public-features" id="possibilities">
          <div className="section-intro">
            <span className="eyebrow">МЕНЬШЕ ШУМА. БОЛЬШЕ СМЫСЛА.</span>
            <h2>
              Всё важное.
              <br />
              <span>В поле зрения.</span>
            </h2>
            <p>
              Инструменты связаны между собой, чтобы вы могли сосредоточиться на
              следующем решении.
            </p>
          </div>
          <div className="feature-cards">
            {[
              {
                Icon: Radar,
                title: "Найти своё",
                body: "Сравнивайте закупки с профилем компании. Смотрите критерии, бюджетные ограничения и причины оценки.",
                tag: "AI RADAR",
              },
              {
                Icon: Layers3,
                title: "Довести до результата",
                body: "Ведите заявки по этапам, следите за сроками и сохраняйте контекст работы с клиентами.",
                tag: "СДЕЛКИ И ЗАЯВКИ",
              },
              {
                Icon: ChartNoAxesCombined,
                title: "Видеть экономику",
                body: "Учитывайте поступления и расходы. Оценивайте сценарии контракта до принятия решения.",
                tag: "ФИНАНСЫ",
              },
            ].map(({ Icon, title, body, tag }) => (
              <article key={title}>
                <div className="feature-icon">
                  <Icon size={24} strokeWidth={1.4} />
                </div>
                <span className="eyebrow">{tag}</span>
                <h3>{title}</h3>
                <p>{body}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="public-workflow" id="workflow">
          <div>
            <span className="eyebrow">ОТ КОНТЕКСТА К ДЕЙСТВИЮ</span>
            <h2>
              Ваш процесс.
              <br />
              Один DealPilot.
            </h2>
          </div>
          <div>
            {[
              {
                Icon: PanelTop,
                title: "Настройте профиль",
                text: "Опишите компанию и критерии подходящих закупок.",
              },
              {
                Icon: Radar,
                title: "Добавьте данные",
                text: "Импортируйте реальные закупки. Демо-каталог всегда помечен отдельно.",
              },
              {
                Icon: ChartNoAxesCombined,
                title: "Принимайте решения",
                text: "Проверяйте соответствие, работайте с заявками и следите за финансами.",
              },
            ].map(({ Icon, title, text }) => (
              <article key={title}>
                <Icon size={20} />
                <div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>
      <footer className="public-footer">
        <span>DealPilot AI 5.0</span>
        <span>Создан для осознанных решений.</span>
        <Link href="/register">Начать работу</Link>
      </footer>
    </div>
  );
}
