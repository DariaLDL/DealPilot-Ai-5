import { useState } from "react";
const rub = (n: number) =>
  new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(n) + " ₽";
export default function ContractModel() {
  const [revenue, setRevenue] = useState(1000000),
    [cost, setCost] = useState(700000),
    [extra, setExtra] = useState(100000);
  const profit = revenue - cost - extra;
  return (
    <div className="contract-model">
      <div className="model-inputs">
        <span className="eyebrow">ПАРАМЕТРЫ СЦЕНАРИЯ</span>
        <h2>
          Проверьте экономику
          <br />
          до подачи заявки.
        </h2>
        {[
          { label: "Выручка", value: revenue, set: setRevenue },
          { label: "Прямые затраты", value: cost, set: setCost },
          { label: "Прочие затраты и налоги", value: extra, set: setExtra },
        ].map((x) => (
          <label key={x.label}>
            {x.label}
            <div>
              <input
                aria-label={x.label}
                type="number"
                min="0"
                inputMode="decimal"
                value={x.value}
                onChange={(e) =>
                  x.set(Math.max(0, Number(e.target.value) || 0))
                }
              />
              <span>₽</span>
            </div>
          </label>
        ))}
      </div>
      <div className="model-results" aria-live="polite">
        <span className="eyebrow">РАСЧЁТНЫЙ РЕЗУЛЬТАТ</span>
        <output
          className={profit < 0 ? "negative" : ""}
          data-testid="model-profit"
        >
          {rub(profit)}
        </output>
        <p>
          Маржа{" "}
          <b>{revenue ? ((profit / revenue) * 100).toFixed(1) + "%" : "—"}</b>
        </p>
        <div className="model-waterfall" aria-label="Структура выручки">
          {[
            { name: "Выручка", n: revenue },
            { name: "Затраты", n: cost + extra },
            { name: "Результат", n: profit },
          ].map((x, i) => (
            <div key={x.name}>
              <span>{x.name}</span>
              <div>
                <i
                  style={{
                    width:
                      Math.min(
                        100,
                        (Math.abs(x.n) / Math.max(revenue, cost + extra, 1)) *
                          100,
                      ) + "%",
                    background:
                      i === 2
                        ? profit < 0
                          ? "#b77777"
                          : "#3677ff"
                        : i === 0
                          ? "#e1e3e8"
                          : "#686e7a",
                  }}
                />
              </div>
              <b>{rub(x.n)}</b>
            </div>
          ))}
        </div>
        <small>
          Точка безубыточности: {rub(cost + extra)}. Это сценарий по введённым
          значениям, а не прогноз доходности.
        </small>
      </div>
    </div>
  );
}
