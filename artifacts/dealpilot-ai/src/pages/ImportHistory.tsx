import { useGetProcurementImportLogs } from '@workspace/api-client-react';
import { saveCsv } from '../lib/csv-export';

export default function ImportHistory() {
  const history = useGetProcurementImportLogs();
  const logs = history.data?.logs ?? [];
  return <section className="real-card" data-testid="import-history">
    <h2>Журнал импорта и ошибок</h2>
    <p className="text-xs text-muted-foreground">Последние 100 попыток сохранены в базе. Ошибки предпросмотра можно записать кнопкой «Записать ошибки в журнал». Содержимое CSV не сохраняется в журнале.</p>
    {history.isLoading && <p role="status">Загружаем журнал…</p>}
    {history.isError && <div role="alert">Не удалось загрузить журнал. <button className="button-secondary" onClick={() => void history.refetch()}>Повторить</button></div>}
    <div className="real-actions"><button type="button" className="button-secondary" disabled={!logs.length} data-testid="export-import-log" onClick={() => saveCsv('dealpilot-import-log.csv',
      ['дата получения CSV', 'файл', 'тип данных', 'добавлено', 'обновлено', 'дубликатов', 'строка', 'поле', 'тип', 'сообщение'],
      logs.flatMap((log) => (log.report.issues.length ? log.report.issues : [{ row: 0, field: '', kind: '', message: 'Без ошибок' }]).map((issue) =>
        [log.receivedAt, log.fileName, log.isTest ? 'ТЕСТ' : 'Импорт пользователя', log.report.imported, log.report.updated, log.report.duplicates, issue.row, issue.field, issue.kind, issue.message]))) }>Скачать журнал CSV</button></div>
    {!logs.length && !history.isLoading && !history.isError && <p>Попыток импорта пока нет. Импорты до появления журнала здесь не отображаются.</p>}
    {logs.map((log) => <details key={log.id} className="real-import-log">
      <summary>{new Date(log.receivedAt).toLocaleString('ru-RU')} · {log.fileName} · {log.isTest ? 'ТЕСТ' : 'CSV пользователя'} · добавлено {log.report.imported}, обновлено {log.report.updated}, ошибок {log.report.issues.filter((i) => i.kind === 'error').length}</summary>
      <div className="real-issues"><table><thead><tr><th>Строка</th><th>Поле</th><th>Тип</th><th>Сообщение</th></tr></thead><tbody>{log.report.issues.map((issue, index) => <tr key={index}><td>{issue.row || 'Файл'}</td><td>{issue.field}</td><td>{issue.kind}</td><td>{issue.message}</td></tr>)}</tbody></table></div>
      {!log.report.issues.length && <p>Ошибок не обнаружено. Подлинность извещений и текущий статус не проверены.</p>}
    </details>)}
  </section>;
}
