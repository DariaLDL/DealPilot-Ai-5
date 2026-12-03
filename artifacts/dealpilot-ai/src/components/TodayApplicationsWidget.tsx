import { Link } from 'wouter';
import { useGetDealPilotApplications } from '@workspace/api-client-react';
import { Bell, CalendarDays, ChevronRight, CircleAlert } from 'lucide-react';
import { getApplicationsRequiringAttention, getApplicationReminder, localToday } from '../lib/my-applications';
import './today-applications-widget.css';

const formatDate = (value: string) => {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' }).format(new Date(year, month - 1, day));
};

export default function TodayApplicationsWidget() {
  const applicationsQuery = useGetDealPilotApplications();
  const today = localToday();
  const records = applicationsQuery.data?.applications ?? [];
  const tasks = getApplicationsRequiringAttention(records, today);

  return <section className="today-applications-widget" aria-label="Задачи на сегодня" data-testid="today-applications-widget">
    <header className="today-applications-head">
      <div className="today-applications-title">
        <span><CalendarDays size={16} /></span>
        <div><h2>Задачи на сегодня</h2><p>Сроки и ответы по вашим заявкам</p></div>
      </div>
      <b>{applicationsQuery.isLoading ? '…' : tasks.length}</b>
    </header>
    {applicationsQuery.isError
      ? <p className="today-applications-empty"><CircleAlert size={14} />Не удалось загрузить заявки. Откройте раздел и повторите попытку.</p>
      : applicationsQuery.isLoading
        ? <p className="today-applications-empty" role="status">Загружаем задачи…</p>
        : tasks.length === 0
          ? <p className="today-applications-empty">На сегодня нет задач и просроченных напоминаний.</p>
          : <div className="today-applications-list">
            {tasks.slice(0, 5).map((item) => {
              const reminder = getApplicationReminder(item, today);
              return <article className={`today-application-item ${reminder.level === 'overdue' ? 'is-overdue' : ''}`} key={item.id}>
                <div className="today-application-copy">
                  <strong>{item.title}</strong>
                  <span>{item.organization || item.category} · {reminder.daysWithoutResponse === null ? item.status : `без ответа ${reminder.daysWithoutResponse} дн.`}</span>
                </div>
                <span className={`today-application-due ${reminder.level === 'overdue' ? 'is-overdue' : ''}`}><Bell size={11} />{reminder.level === 'overdue' ? 'Просрочено' : reminder.dueDate ? formatDate(reminder.dueDate) : 'Сегодня'}</span>
                <Link href={`/my-applications?open=${encodeURIComponent(item.id)}`} className="today-application-open" data-testid={`link-today-application-${item.id}`}>Открыть<ChevronRight size={13} /></Link>
              </article>;
            })}
            {tasks.length > 5 && <Link href="/my-applications" className="today-applications-more">Ещё {tasks.length - 5} заявок <ChevronRight size={13} /></Link>}
          </div>}
  </section>;
}
