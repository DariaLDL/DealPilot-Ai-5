export type ProcurementQuality = {
  score: number;
  level: "high" | "medium" | "low";
  issues: string[];
};

export function evaluateProcurementQuality(procurement: {
  title?: string | null;
  buyer?: string | null;
  price?: number | string | null;
  deadline?: string | Date | null;
  sourceUrl?: string | null;
}): ProcurementQuality {
  let score = 0;
  const issues: string[] = [];

  if (procurement.title?.trim()) {
    score += 20;
  } else {
    issues.push("Отсутствует название закупки");
  }

  if (procurement.buyer?.trim()) {
    score += 20;
  } else {
    issues.push("Не указан заказчик");
  }

  if (procurement.price != null && Number(procurement.price) > 0) {
    score += 20;
  } else {
    issues.push("Не указана корректная цена");
  }

  if (
    procurement.deadline &&
    !Number.isNaN(new Date(procurement.deadline).getTime())
  ) {
    score += 20;
  } else {
    issues.push("Не указан корректный дедлайн");
  }

  let validSourceUrl = false;

  try {
    const url = new URL(procurement.sourceUrl ?? "");

    validSourceUrl = url.protocol === "https:" || url.protocol === "http:";
  } catch {
    validSourceUrl = false;
  }

  if (validSourceUrl) {
    score += 20;
  } else {
    issues.push("Некорректная ссылка на источник");
  }
  return {
    score,
    level: score >= 80 ? "high" : score >= 50 ? "medium" : "low",
    issues,
  };
}
