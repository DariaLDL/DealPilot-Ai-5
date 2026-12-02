import type { DealPilotApplicationInput } from "@workspace/api-client-react";
import { initialApplicationChecklist } from "./application-preparation.ts";

export type ProcurementSource = "demo" | "imported";

export interface ProcurementApplicationSeed {
  source: ProcurementSource;
  id: string;
  title: string;
  buyer: string;
  procurementNumber?: string | null;
  amount?: number | null;
  currency?: string | null;
  deadline?: string | null;
  sourceUrl?: string | null;
}

export function procurementApplicationInput(
  seed: ProcurementApplicationSeed,
): DealPilotApplicationInput {
  return {
    title: seed.title,
    category: "Закупка",
    organization: seed.buyer,
    link: seed.sourceUrl ?? "",
    status: "Найдено",
    sentDate: null,
    lastContactDate: null,
    deadlineDate: seed.deadline?.slice(0, 10) ?? null,
    nextActionText: "",
    nextActionDate: null,
    reminderSnoozedUntil: null,
    reminderCompletedDate: null,
    orderAmount: null,
    paidAmount: null,
    responseDate: null,
    responseResult: null,
    completionDate: null,
    comment: "",
    procurementNumber: seed.procurementNumber ?? null,
    procurementAmount: seed.amount ?? null,
    procurementCurrency: seed.currency ?? null,
    procurementDeadline: seed.deadline?.slice(0, 10) ?? null,
    linkedProcurementSource: seed.source,
    linkedProcurementId: seed.id,
    preparationChecklist: initialApplicationChecklist(),
    participationDecision: null,
    participationReason: "",
  };
}

export function procurementApplicationHref(
  source: ProcurementSource,
  id: string,
  tab?: "finance",
): string {
  const params = new URLSearchParams({ open: id, ...(tab ? { tab } : {}) });
  return source === "imported" ? `/real?${params}` : `/?${params}`;
}

export const PROCUREMENT_APPLICATION_DRAFT_KEY =
  "dealpilot:new-application-from-procurement";
