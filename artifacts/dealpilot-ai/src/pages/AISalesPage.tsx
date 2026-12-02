import { useMemo, useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  getGetDealPilotClientsQueryKey,
  useCreateDealPilotClientAIAssist,
  useCreateDealPilotClientActivity,
  useGetDealPilotClients,
  type DealPilotClientAIAssistInput,
  type DealPilotClientAIAssistMode,
  type DealPilotClientAIAssistResponse,
} from "@workspace/api-client-react";
import { ArrowRight, Check, ChevronDown, CircleAlert, Clock3, Copy, FileText, Mail, MessageCircle, Phone, Save, Send, Sparkles, Target } from "lucide-react";
import "./ai-sales.css";

const modes: { id: DealPilotClientAIAssistMode; title: string; description: string; icon: typeof MessageCircle }[] = [
  { id: "first_message", title: "Первое сообщение", description: "Персональный старт диалога", icon: MessageCircle },
  { id: "email", title: "Письмо", description: "Деловое письмо с темой", icon: Mail },
  { id: "telegram", title: "Telegram", description: "Короткое сообщение", icon: Send },
  { id: "call_script", title: "Сценарий звонка", description: "Вопросы, возражения и шаги", icon: Phone },
  { id: "analyze_reply", title: "Анализ ответа", description: "Разберите ответ клиента", icon: FileText },
  { id: "follow_up", title: "Повторное сообщение", description: "Если клиент не ответил", icon: Clock3 },
  { id: "deal_score", title: "Перспективность сделки", description: "Оценка с объяснением", icon: Target },
];

function errorMessage(error: unknown): string {
  if (typeof error === "object" && error !== null && "data" in error) {
    const data = (error as { data?: { error?: string } }).data;
    if (typeof data?.error === "string") return data.error;
  }
  return error instanceof Error ? error.message : "Не удалось выполнить AI-запрос. Повторите попытку.";
}

const dateLabel = (value: string) => new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  year: "numeric",
}).format(new Date(`${value}T12:00:00`));

function resultContent(result: DealPilotClientAIAssistResponse): string {
  return [
    result.title,
    result.body,
    result.nextAction ? `Следующий шаг: ${result.nextAction}` : "",
    result.score !== null ? `Перспективность сделки: ${result.score}/100. ${result.scoreExplanation}` : "",
    result.missingInformation.length ? `Нужно уточнить: ${result.missingInformation.join("; ")}` : "",
  ].filter(Boolean).join("\n\n");
}

export default function AISalesPage() {
  const queryClient = useQueryClient();
  const clientsQuery = useGetDealPilotClients();
  const generation = useCreateDealPilotClientAIAssist();
  const saveActivity = useCreateDealPilotClientActivity();
  const clients = clientsQuery.data?.clients ?? [];
  const [clientId, setClientId] = useState("");
  const [mode, setMode] = useState<DealPilotClientAIAssistMode>("first_message");
  const [clientReply, setClientReply] = useState("");
  const [daysWithoutReply, setDaysWithoutReply] = useState("");
  const [additionalContext, setAdditionalContext] = useState("");
  const [result, setResult] = useState<DealPilotClientAIAssistResponse | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const selected = useMemo(() => clients.find((client) => client.id === clientId) ?? null, [clients, clientId]);
  const selectedMode = modes.find((item) => item.id === mode)!;
  const Icon = selectedMode.icon;

  const request: DealPilotClientAIAssistInput = {
    mode,
    clientReply,
    daysWithoutReply: daysWithoutReply === "" ? null : Number(daysWithoutReply),
    additionalContext,
  };
  const generate = () => {
    if (!selected) return;
    setError("");
    setSaved(false);
    setResult(null);
    generation.mutate({ clientId: selected.id, data: request }, {
      onSuccess: (response) => setResult(response),
      onError: (cause) => setError(errorMessage(cause)),
    });
  };
  const saveResult = () => {
    if (!selected || !result) return;
    setError("");
    saveActivity.mutate({
      clientId: selected.id,
      data: { type: "ai_text", content: resultContent(result) },
    }, {
      onSuccess: () => {
        setSaved(true);
        void queryClient.invalidateQueries({ queryKey: getGetDealPilotClientsQueryKey() });
      },
      onError: (cause) => setError(errorMessage(cause)),
    });
  };
  const copyResult = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(resultContent(result));
      setSaved(false);
    } catch {
      setError("Браузер не разрешил копирование. Выделите текст и скопируйте вручную.");
    }
  };
  const changeMode = (nextMode: DealPilotClientAIAssistMode) => {
    setMode(nextMode);
    setResult(null);
    setError("");
    setSaved(false);
  };

  if (clientsQuery.isLoading) return <div className="ai-sales-page ai-sales-state">Загружаем клиентов…</div>;
  if (clientsQuery.isError) return <div className="ai-sales-page ai-sales-state error"><CircleAlert size={18} />{errorMessage(clientsQuery.error)}<button className="ai-button primary" onClick={() => void clientsQuery.refetch()}>Повторить</button></div>;

  return <div className="ai-sales-page page-enter">
    <header className="ai-sales-heading">
      <div><span className="ai-sales-kicker">CRM · ИНСТРУМЕНТЫ ПРОДАЖ</span><h1>AI-продажи</h1><p>Создавайте черновики и разбирайте ответы на основе данных карточки клиента.</p></div>
      <div className="ai-provider-state"><span /><div><strong>OpenAI через Replit AI Integrations</strong><small>Серверный вызов · ключ не показывается в приложении</small></div></div>
    </header>

    {!clients.length ? <section className="ai-empty">
      <span><Sparkles size={21} /></span><h2>Сначала добавьте клиента</h2><p>AI-продажи использует данные реальной карточки, а не демонстрационные примеры.</p><Link className="ai-button primary" href="/my-clients">Перейти в «Мои клиенты»<ArrowRight size={14} /></Link>
    </section> : <div className="ai-sales-grid">
      <section className="ai-compose-panel">
        <div className="ai-panel-heading"><div><span className="ai-sales-kicker">ПОДГОТОВКА</span><h2>Что сделать?</h2></div><span className="ai-step">01</span></div>
        <label className="ai-field"><span>Клиент</span><span className="ai-select"><select value={clientId} onChange={(event) => { setClientId(event.target.value); setResult(null); setSaved(false); }} data-testid="select-ai-client"><option value="">Выберите клиента</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.name}{client.service ? ` — ${client.service}` : ""}</option>)}</select><ChevronDown size={14} /></span></label>
        {selected && <div className="ai-client-context"><strong>{selected.name}</strong><span>{selected.service || "Услуга не указана"} · {selected.stage}</span><small>{selected.budget === null ? "Бюджет не указан" : `Бюджет ${new Intl.NumberFormat("ru-RU").format(selected.budget)} ₽`}{selected.lastContactDate ? ` · контакт ${dateLabel(selected.lastContactDate)}` : ""}</small><Link href={`/my-clients?open=${encodeURIComponent(selected.id)}`}>Открыть карточку <ArrowRight size={11} /></Link></div>}
        <div className="ai-field"><span>Сценарий</span><div className="ai-mode-grid" role="group" aria-label="Сценарий AI-продаж">
          {modes.map((item) => { const ModeIcon = item.icon; return <button type="button" key={item.id} className={`ai-mode-card ${mode === item.id ? "active" : ""}`} onClick={() => changeMode(item.id)} aria-pressed={mode === item.id} data-testid={`ai-mode-${item.id}`}><ModeIcon size={15} /><span><strong>{item.title}</strong><small>{item.description}</small></span></button>; })}
        </div></div>
        {mode === "analyze_reply" && <label className="ai-field"><span>Ответ клиента <i>*</i></span><textarea value={clientReply} onChange={(event) => setClientReply(event.target.value)} rows={5} maxLength={8000} placeholder="Вставьте ответ, полученный вручную. Ничего не отправляется автоматически." data-testid="input-ai-client-reply" /></label>}
        {mode === "follow_up" && <label className="ai-field"><span>Дней без ответа</span><input type="number" min={0} max={3650} step={1} value={daysWithoutReply} onChange={(event) => setDaysWithoutReply(event.target.value)} placeholder={selected?.lastContactDate ? "Будет учтена дата последнего контакта" : "Неизвестно — не называем срок"} data-testid="input-ai-days-without-reply" /></label>}
        <label className="ai-field"><span>Дополнительный контекст <small>(необязательно)</small></span><textarea value={additionalContext} onChange={(event) => setAdditionalContext(event.target.value)} rows={3} maxLength={3000} placeholder="Например: тон общения, конкретная услуга или ограничение" data-testid="input-ai-additional-context" /></label>
        <div className="ai-privacy-note"><CircleAlert size={14} /><span>Для обработки передаются название клиента, услуга, этап, заметки, недавняя история и введённый вами ответ. Email, Telegram и телефон не передаются модели.</span></div>
        {error && <div className="ai-error" role="alert" data-testid="ai-sales-error"><CircleAlert size={15} />{error}</div>}
        <button type="button" className="ai-button primary ai-generate" onClick={generate} disabled={!selected || generation.isPending || (mode === "analyze_reply" && !clientReply.trim())} data-testid="button-generate-ai">
          <Sparkles size={15} />{generation.isPending ? "Готовим ответ AI…" : "Сгенерировать"}
        </button>
      </section>

      <section className="ai-result-panel" aria-live="polite" data-testid="ai-sales-result">
        <div className="ai-panel-heading"><div><span className="ai-sales-kicker">РЕЗУЛЬТАТ</span><h2>{result ? result.title || selectedMode.title : "AI-черновик"}</h2></div><span className="ai-step">02</span></div>
        {!result && <div className="ai-result-empty"><span><Icon size={21} /></span><strong>Здесь появится ответ модели</strong><p>Выберите клиента и сценарий. AI создаст персональный черновик или разбор по введённым данным.</p></div>}
        {result && <div className="ai-result-content">
          {result.score !== null && <div className={`ai-score ${result.score >= 70 ? "score-good" : result.score >= 40 ? "score-mid" : "score-low"}`}><strong>{result.score}<small>/100</small></strong><span>Оценка перспективности AI</span></div>}
          <div className="ai-result-body">{result.body}</div>
          {result.scoreExplanation && <div className="ai-explanation"><strong>{result.score !== null ? "Почему такая оценка" : "Анализ"}</strong><p>{result.scoreExplanation}</p></div>}
          {result.nextAction && <div className="ai-next-action"><ArrowRight size={15} /><div><strong>Следующее действие</strong><p>{result.nextAction}</p></div></div>}
          {!!result.missingInformation.length && <div className="ai-missing"><strong>Что стоит уточнить</strong><ul>{result.missingInformation.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul></div>}
          <div className="ai-result-actions">
            <button type="button" className="ai-button secondary" onClick={() => void copyResult()}><Copy size={14} />Скопировать</button>
            <button type="button" className="ai-button primary" onClick={saveResult} disabled={saved || saveActivity.isPending} data-testid="button-save-ai-draft"><Save size={14} />{saved ? "Сохранено в карточке" : saveActivity.isPending ? "Сохраняем…" : "Сохранить в карточке"}</button>
          </div>
        </div>}
        <footer className="ai-result-disclaimer"><CircleAlert size={13} /><span>Результат создан AI и требует проверки. Он не отправляется клиенту и не является гарантией сделки.</span></footer>
      </section>
    </div>}
  </div>;
}
