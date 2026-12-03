export const clientPipelineStages = [
  "Новый",
  "Написали",
  "Ответил",
  "Переговоры",
  "Договор",
  "Оплата",
  "Завершено",
] as const;

export type ClientPipelineStage = (typeof clientPipelineStages)[number];
export type ClientReminderKind = "overdue" | "today" | "planned" | "none";

export type ClientActivityLike = {
  type: string;
  content?: string;
  toStage?: string | null;
};

export type ClientLike = {
  id: string;
  name: string;
  contact: string;
  telegram: string;
  email: string;
  service: string;
  notes: string;
  stage: string;
  budget: number | null;
  inquiryDate: string;
  nextContactDate: string | null;
  reminderSnoozedUntil: string | null;
  activities: ClientActivityLike[];
};

export function getClientReminderKind(client: Pick<ClientLike, "nextContactDate" | "reminderSnoozedUntil">, today: string): ClientReminderKind {
  if (!client.nextContactDate) return "none";
  const effectiveDate = client.reminderSnoozedUntil && client.reminderSnoozedUntil > client.nextContactDate
    ? client.reminderSnoozedUntil
    : client.nextContactDate;
  if (effectiveDate < today) return "overdue";
  if (effectiveDate === today) return "today";
  return "planned";
}

export function getClientReminderLabel(kind: ClientReminderKind): string {
  return kind === "overdue" ? "Просрочено" : kind === "today" ? "Ответить сегодня" : kind === "planned" ? "Запланировано" : "Без напоминания";
}

export function sortClientsByUrgency<T extends ClientLike>(clients: readonly T[], today: string): T[] {
  const order: Record<ClientReminderKind, number> = { overdue: 0, today: 1, planned: 2, none: 3 };
  return [...clients].sort((a, b) =>
    order[getClientReminderKind(a, today)] - order[getClientReminderKind(b, today)]
    || (a.nextContactDate ?? "9999-12-31").localeCompare(b.nextContactDate ?? "9999-12-31")
    || a.name.localeCompare(b.name, "ru"),
  );
}

export function filterClients<T extends ClientLike>(
  clients: readonly T[],
  options: { query?: string; stage?: string; reminder?: string; today: string },
): T[] {
  const query = options.query?.trim().toLocaleLowerCase("ru") ?? "";
  return clients.filter((client) => {
    const haystack = [
      client.name,
      client.contact,
      client.telegram,
      client.email,
      client.service,
      client.notes,
      ...client.activities.flatMap((activity) => [activity.content ?? "", activity.toStage ?? ""]),
    ].join(" ").toLocaleLowerCase("ru");
    return (!query || haystack.includes(query))
      && (!options.stage || client.stage === options.stage)
      && (!options.reminder || getClientReminderKind(client, options.today) === options.reminder);
  });
}

export type ClientStageMetric = {
  stage: ClientPipelineStage;
  reached: number;
  conversionPercent: number;
};

export function calculateClientStageMetrics(clients: readonly Pick<ClientLike, "stage" | "activities">[]): ClientStageMetric[] {
  const highestReachedIndex = clients.map((client) => {
    const stages = [
      client.stage,
      ...client.activities
        .filter((activity) => activity.type === "этап")
        .map((activity) => activity.toStage ?? ""),
    ];
    return Math.max(0, ...stages.map((stage) => clientPipelineStages.indexOf(stage as ClientPipelineStage)));
  });
  let previousReached = clients.length;
  return clientPipelineStages.map((stage, index) => {
    const reached = highestReachedIndex.filter((highest) => highest >= index).length;
    const conversionPercent = index === 0
      ? (clients.length ? 100 : 0)
      : previousReached === 0
        ? 0
        : Math.round((reached / previousReached) * 100);
    previousReached = reached;
    return { stage, reached, conversionPercent };
  });
}
