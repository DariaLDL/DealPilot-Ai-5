import type { ReactNode } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Funnel,
  FunnelChart,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ApplicationAnalytics, ApplicationAnalyticsPeriod } from '../lib/application-analytics';
import './application-analytics-tab.css';

const periods: Array<{ value: ApplicationAnalyticsPeriod; label: string }> = [
  { value: 'today', label: 'Сегодня' },
  { value: '7days', label: '7 дней' },
  { value: '30days', label: '30 дней' },
  { value: 'all', label: 'Всё время' },
];

const numberFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });
const moneyFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const shortDate = (value: string) => {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' })
    .format(new Date(year, month - 1, day));
};
const money = (value: number) => `${moneyFormat.format(value)} ₽`;
const percent = (value: number) => `${numberFormat.format(value)}%`;
const chartTooltipStyle = {
  border: '1px solid #e5e0d5',
  borderRadius: 6,
  background: '#fffefa',
  color: '#263a45',
  fontSize: 11,
};

function Metric({
  label,
  value,
  detail,
  tone = '',
}: {
  label: string;
  value: string | number;
  detail?: string;
  tone?: string;
}) {
  return <div className={`analytics-metric ${tone}`}>
    <span>{label}</span>
    <strong>{value}</strong>
    {detail && <small>{detail}</small>}
  </div>;
}

function ChartPanel({
  title,
  caption,
  children,
  className = '',
}: {
  title: string;
  caption: string;
  children: ReactNode;
  className?: string;
}) {
  return <section className={`analytics-chart-panel ${className}`} aria-label={title}>
    <header className="analytics-chart-heading">
      <h3>{title}</h3>
      <p>{caption}</p>
    </header>
    {children}
  </section>;
}

export interface ApplicationAnalyticsTabProps {
  analytics: ApplicationAnalytics;
  period: ApplicationAnalyticsPeriod;
  onPeriodChange: (period: ApplicationAnalyticsPeriod) => void;
}

export default function ApplicationAnalyticsTab({
  analytics,
  period,
  onPeriodChange,
}: ApplicationAnalyticsTabProps) {
  const isEmpty = analytics.sent === 0;
  const donutColors = ['#28594e', '#d6ab54', '#668779', '#a15e4a', '#72818a', '#c7c1b2'];
  const comparisonColors = {
    sent: '#8eaaa0',
    answered: '#55796d',
    successful: '#28594e',
    refusals: '#b67862',
  };

  return <section className="application-analytics" aria-labelledby="application-analytics-title" data-testid="application-analytics">
    <header className="analytics-header">
      <div>
        <span className="analytics-kicker">ПОКАЗАТЕЛИ И ДИНАМИКА</span>
        <h2 id="application-analytics-title">Аналитика заявок</h2>
        <p>Сводка по отправленным заявкам и их фактическим результатам.</p>
      </div>
      <fieldset className="analytics-periods" aria-label="Период аналитики">
        <legend className="sr-only">Период аналитики</legend>
        {periods.map((item) => <button
          key={item.value}
          type="button"
          className={period === item.value ? 'is-selected' : ''}
          aria-pressed={period === item.value}
          onClick={() => onPeriodChange(item.value)}
          data-testid={`analytics-period-${item.value}`}
        >{item.label}</button>)}
      </fieldset>
    </header>

    <div className="analytics-kpi-grid" aria-label="Ключевые показатели">
      <Metric label="Отправлено" value={analytics.sent} detail="заявок в периоде" />
      <Metric label="Получен ответ" value={analytics.answered} detail="есть зафиксированный ответ" />
      <Metric label="Положительные" value={analytics.positive} detail="ответ отмечен как положительный" tone="metric-positive" />
      <Metric label="Отказы" value={analytics.refusals} detail="отрицательный результат" tone="metric-refusal" />
      <Metric label="В работе" value={analytics.inProgress} detail="текущий статус" />
      <Metric label="Успешно" value={analytics.successful} detail="завершённые заявки" tone="metric-success" />
      <Metric label="Отправка → ответ" value={percent(analytics.sentToAnswerPercent)} detail="ответы / отправленные" tone="metric-rate" />
      <Metric label="Ответ → успех" value={percent(analytics.answerToSuccessPercent)} detail="успешные / с ответом" tone="metric-rate" />
    </div>

    {isEmpty ? <div className="analytics-empty" role="status" data-testid="analytics-empty">
      <span className="analytics-empty-mark" aria-hidden="true"><i /><i /><i /></span>
      <h3>За этот период пока нет отправленных заявок</h3>
      <p>Когда появятся записи с датой отправки, здесь отобразятся динамика, результаты и распределение по категориям.</p>
    </div> : <div className="analytics-chart-grid">
      <ChartPanel title="Отправки по дням" caption="Количество заявок по дате отправки" className="analytics-trend-panel">
        {analytics.sentTrend.length
          ? <div className="analytics-chart analytics-trend-chart" role="img" aria-label="Столбчатый график количества отправленных заявок по дням">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.sentTrend} margin={{ top: 12, right: 8, bottom: 0, left: -18 }}>
                <CartesianGrid vertical={false} stroke="#ece8df" strokeDasharray="3 3" />
                <XAxis dataKey="date" tickFormatter={shortDate} tick={{ fill: '#828b85', fontSize: 9 }} axisLine={false} tickLine={false} minTickGap={18} />
                <YAxis allowDecimals={false} tick={{ fill: '#828b85', fontSize: 9 }} axisLine={false} tickLine={false} width={32} />
                <Tooltip
                  labelFormatter={(value) => `Дата отправки: ${shortDate(String(value))}`}
                  formatter={(value) => [typeof value === 'number' ? value : '—', 'Заявок']}
                  contentStyle={chartTooltipStyle}
                  cursor={{ fill: '#f5f3ed' }}
                />
                <Bar dataKey="count" name="Заявок" fill="#3d7464" radius={[3, 3, 0, 0]} maxBarSize={28} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          : <div className="analytics-chart-empty analytics-trend-chart" role="status">Нет заявок с известной датой отправки для динамики.</div>}
      </ChartPanel>

      <ChartPanel title="Распределение по категориям" caption="Доля отправленных заявок">
        <div className="analytics-chart analytics-donut-chart" role="img" aria-label="Кольцевая диаграмма распределения заявок по категориям">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={analytics.categoryDistribution} dataKey="count" nameKey="category" innerRadius="57%" outerRadius="78%" paddingAngle={2} stroke="#fffefa" strokeWidth={2} isAnimationActive={false}>
                {analytics.categoryDistribution.map((entry, index) => <Cell key={entry.category} fill={donutColors[index % donutColors.length]} />)}
              </Pie>
              <Tooltip
                formatter={(value, _name, item) => [typeof value === 'number' ? `${value} заявок` : 'Нет данных', item.payload.category]}
                contentStyle={chartTooltipStyle}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <ul className="analytics-legend" aria-label="Категории и количество заявок">
          {analytics.categoryDistribution.map((item, index) => <li key={item.category}>
            <i style={{ backgroundColor: donutColors[index % donutColors.length] }} aria-hidden="true" />
            <span>{item.category}</span><strong>{item.count}</strong>
          </li>)}
        </ul>
      </ChartPanel>

      <ChartPanel title="Путь заявки" caption="От отправки до успешного результата" className="analytics-funnel-panel">
        <div className="analytics-chart analytics-funnel-chart" role="img" aria-label="Воронка: отправлено, ответ получен, успешно">
          <ResponsiveContainer width="100%" height="100%">
            <FunnelChart>
              <Tooltip
                formatter={(value) => [typeof value === 'number' ? `${value} заявок` : 'Нет данных', 'Количество']}
                contentStyle={chartTooltipStyle}
              />
              <Funnel dataKey="count" data={analytics.funnel} isAnimationActive={false} stroke="#fffefa" strokeWidth={2}>
                <LabelList position="right" fill="#566861" stroke="none" dataKey="count" fontSize={11} />
                {analytics.funnel.map((_, index) => <Cell key={`funnel-${index}`} fill={['#9eb4a8', '#658777', '#28594e'][index % 3]} />)}
              </Funnel>
            </FunnelChart>
          </ResponsiveContainer>
        </div>
        <div className="analytics-funnel-labels">{analytics.funnel.map((item) => <span key={item.stage}>{item.stage}</span>)}</div>
      </ChartPanel>

      <ChartPanel title="Результаты по категориям" caption="Сравнение отправленных и завершённых этапов" className="analytics-comparison-panel">
        <div className="analytics-chart analytics-comparison-chart" role="img" aria-label="Сгруппированные столбцы: отправлено, получен ответ, успешно и отказ по категориям">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={analytics.categoryComparison} margin={{ top: 8, right: 6, bottom: 0, left: -18 }} barGap={2}>
              <CartesianGrid vertical={false} stroke="#ece8df" strokeDasharray="3 3" />
              <XAxis dataKey="category" tick={{ fill: '#77827b', fontSize: 8 }} axisLine={false} tickLine={false} interval={0} />
              <YAxis allowDecimals={false} tick={{ fill: '#828b85', fontSize: 9 }} axisLine={false} tickLine={false} width={30} />
              <Tooltip
                labelFormatter={(value) => String(value)}
                formatter={(value, name) => [typeof value === 'number' ? value : '—', String(name)]}
                contentStyle={chartTooltipStyle}
                cursor={{ fill: '#f5f3ed' }}
              />
              <Bar dataKey="sent" name="Отправлено" fill={comparisonColors.sent} radius={[2, 2, 0, 0]} isAnimationActive={false} />
              <Bar dataKey="answered" name="Ответ получен" fill={comparisonColors.answered} radius={[2, 2, 0, 0]} isAnimationActive={false} />
              <Bar dataKey="successful" name="Успешно" fill={comparisonColors.successful} radius={[2, 2, 0, 0]} isAnimationActive={false} />
              <Bar dataKey="refusals" name="Отказы" fill={comparisonColors.refusals} radius={[2, 2, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="analytics-series-key" aria-label="Показатели графика">
          {[
            ['Отправлено', comparisonColors.sent],
            ['Ответ получен', comparisonColors.answered],
            ['Успешно', comparisonColors.successful],
            ['Отказы', comparisonColors.refusals],
          ].map(([label, color]) => <span key={label}><i style={{ backgroundColor: color }} aria-hidden="true" />{label}</span>)}
        </div>
      </ChartPanel>
    </div>}

    <section className="analytics-finance" aria-labelledby="analytics-finance-title">
      <div className="analytics-finance-heading">
        <div>
          <span className="analytics-kicker">ФРИЛАНС-ЗАКАЗЫ</span>
          <h3 id="analytics-finance-title">Финансовая сводка</h3>
        </div>
        <p>Только суммы, внесённые в карточки заказов</p>
      </div>
      <div className="analytics-finance-grid">
        <Metric label="Потенциал" value={money(analytics.freelanceFinance.potential)} detail={`Известна сумма у ${analytics.freelanceFinance.knownOrderAmounts} заказов`} />
        <Metric label="Подтверждено" value={money(analytics.freelanceFinance.confirmed)} detail="Заказы в работе и успешные" tone="metric-success" />
        <Metric label="Получено" value={money(analytics.freelanceFinance.received)} detail={`Известна выплата у ${analytics.freelanceFinance.knownPayments} заказов`} />
        <Metric label="Средний завершённый заказ" value={money(analytics.freelanceFinance.averageCompletedOrder)} detail={`Сумма указана у ${analytics.freelanceFinance.completedOrdersWithAmount} заказов`} />
      </div>
      <p className="analytics-finance-note">Неуказанные суммы не считаются пользовательскими нулевыми значениями: итоги включают только известные суммы. Среднее рассчитано по завершённым заказам с указанной суммой.</p>
    </section>

    <aside className="analytics-method-notes" aria-label="Как читать аналитику">
      <p><strong>Период:</strong> заявки включаются по дате отправки. В периодах «Сегодня», «7 дней» и «30 дней» отправленные записи без даты не учитываются; таких заявок в списке: <b>{analytics.undatedSent}</b>. «Всё время» включает их в суммы и счётчики, а график динамики строится только по известным датам.</p>
      <p><strong>Подсчёт:</strong> каждая заявка учитывается один раз. Статус «Ожидаю ответа» сам по себе не считается ответом — ответ фиксируется по дате, результату или статусу с полученным результатом.</p>
      <p><strong>Формулы:</strong> отправка → ответ = получившие ответ / отправленные; ответ → успех = успешные / получившие ответ. Если знаменатель равен нулю, показатель равен 0%.</p>
    </aside>
  </section>;
}
