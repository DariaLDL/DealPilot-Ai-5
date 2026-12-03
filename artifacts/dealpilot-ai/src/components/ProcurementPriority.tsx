import type { ProcurementPriority } from "../lib/procurement-priority";
import "./procurement-priority.css";

function priorityTitle(priority: ProcurementPriority): string {
  return [
    priority.status === "rated"
      ? `Рейтинг: ${priority.score}/100`
      : priority.status === "rejected"
        ? "Не подходит по критическим условиям"
        : "Недостаточно данных для общего рейтинга",
    ...priority.criteria.map((criterion) =>
      `${criterion.label} (${criterion.weight}%): ${criterion.score === null ? "Недостаточно данных" : `${criterion.score}/100`} — ${criterion.explanation}`,
    ),
  ].join("\n");
}

export function ProcurementPriorityBadge({
  priority,
  testId,
}: {
  priority: ProcurementPriority;
  testId?: string;
}) {
  const label = priority.status === "rated"
    ? `${priority.score}/100`
    : priority.status === "rejected"
      ? "Не подходит"
      : "Недостаточно данных";
  const tone = priority.status === "rejected"
    ? "priority-rejected"
    : priority.status === "insufficient"
      ? "priority-insufficient"
      : priority.score! >= 70
        ? "priority-high"
        : priority.score! >= 40
          ? "priority-medium"
          : "priority-low";
  return (
    <span
      className={`procurement-priority-badge ${tone}`}
      title={priorityTitle(priority)}
      data-testid={testId}
      aria-label={`Приоритет закупки: ${label}`}
    >
      <strong>{label}</strong>
    </span>
  );
}

export function ProcurementPriorityBreakdown({
  priority,
}: {
  priority: ProcurementPriority;
}) {
  return (
    <section className="procurement-priority-panel" data-testid="procurement-priority-breakdown">
      <header className="procurement-priority-heading">
        <div>
          <span className="mini-label">ПРИОРИТЕТ УЧАСТИЯ</span>
          <h3>Почему такая оценка</h3>
        </div>
        <ProcurementPriorityBadge priority={priority} testId="priority-detail-total" />
      </header>
      {priority.status === "insufficient" && (
        <p className="procurement-priority-notice" role="status" data-testid="priority-insufficient-notice">
          Итоговый рейтинг не рассчитывается: недостаточно данных по критериям — {priority.missingCriteria.join(", ")}.
        </p>
      )}
      {priority.status === "rejected" && (
        <p className="procurement-priority-notice priority-notice-rejected" role="status" data-testid="priority-rejected-notice">
          Критическое несоответствие профилю нельзя компенсировать экономикой, сроком или другими факторами.
        </p>
      )}
      <div className="procurement-priority-factors">
        {priority.criteria.map((criterion) => (
          <article className="procurement-priority-factor" key={criterion.id} data-testid={`priority-factor-${criterion.id}`}>
            <div className="procurement-priority-factor-head">
              <strong>{criterion.label}</strong>
              <span>Вес {criterion.weight}%</span>
              <b>{criterion.score === null ? "Недостаточно данных" : `${criterion.score}/100`}</b>
            </div>
            <p>{criterion.explanation}</p>
          </article>
        ))}
      </div>
      <p className="procurement-priority-formula">
        Вес: соответствие 35%, прибыльность 25%, риски 20%, срок 10%, полнота 10%. Рейтинг показывается только когда доступны все пять оценок.
        Оценка помогает расставить очередь проверки, но не гарантирует участие или прибыль.
      </p>
    </section>
  );
}
