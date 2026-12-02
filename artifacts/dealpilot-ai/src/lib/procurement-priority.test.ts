import assert from "node:assert/strict";
import test from "node:test";
import type { Opportunity } from "../data/opportunities.ts";
import { defaultProfile, scoreOpportunity } from "./scoring.ts";
import {
  calculateProcurementPriority,
  PRIORITY_WEIGHTS,
  type PriorityListingDetails,
} from "./procurement-priority.ts";
import type { EconomicsInput } from "./economics.ts";

const now = new Date(2026, 10, 4);
const purchase: Opportunity = {
  id: "priority-test-purchase",
  title: "Поставка офисной мебели",
  buyer: "Муниципальный заказчик",
  industry: "Мебель и оснащение",
  region: "Москва",
  budgetMin: 800_000,
  budgetMax: 900_000,
  deadline: "2026-12-04",
  description: "Поставка офисной мебели. Срок исполнения 45 дней.",
  keywords: ["офисная мебель"],
};
const profile = {
  ...defaultProfile,
  industry: "Мебель и оснащение",
  homeRegion: "Москва",
  targetRegions: ["Москва"],
  productsServices: "офисная мебель",
  keywords: "офисная мебель",
  minBudgetRub: 0,
  maxBudgetRub: 1_000_000,
};
const economics: EconomicsInput = {
  initialPrice: 900_000,
  plannedDiscountPercent: 0,
  productCost: 500_000,
  logistics: 0,
  installation: 0,
  bankGuarantee: 0,
  otherCosts: 0,
};
const listing: PriorityListingDetails = {
  publicationDate: "2026-10-10",
  procurementNumber: "TEST-PRIORITY-001",
  platform: "Тестовая площадка",
  sourceUrl: "https://example.org/tender/1",
  budgetKnown: true,
};
const source = {
  kind: "user-import" as const,
  sourceUrl: listing.sourceUrl,
  receivedAt: "2026-11-01",
  sourceVerified: false,
  statusVerified: false,
};

test("priority uses the five disclosed weights and explains each input", () => {
  const result = calculateProcurementPriority({
    opportunity: purchase,
    fit: scoreOpportunity(purchase, profile),
    economics,
    source,
    listing,
    now,
  });
  assert.equal(Object.values(PRIORITY_WEIGHTS).reduce((sum, weight) => sum + weight, 0), 100);
  assert.equal(result.status, "rated");
  assert.ok(result.score !== null && result.score >= 70);
  assert.equal(result.criteria.length, 5);
  assert.ok(result.criteria.every((criterion) => criterion.explanation.trim().length > 0));
  assert.match(result.criteria.find((criterion) => criterion.id === "risks")!.explanation, /неизвестных факторов/);
  assert.match(result.criteria.find((criterion) => criterion.id === "deadline")!.explanation, /30 дн/);
  assert.equal(result.isPromising, true);
});

test("missing saved economics is shown as insufficient, never assumed to be zero", () => {
  const result = calculateProcurementPriority({
    opportunity: purchase,
    fit: scoreOpportunity(purchase, profile),
    economics: null,
    source,
    listing,
    now,
  });
  assert.equal(result.status, "insufficient");
  assert.equal(result.score, null);
  assert.deepEqual(result.missingCriteria, ["Предполагаемая прибыльность"]);
  assert.match(result.criteria.find((criterion) => criterion.id === "profitability")!.explanation, /не найден/);
  assert.equal(result.isPromising, false);
});

test("critical fit rejection cannot be rescued by profit, low risk, or a long deadline", () => {
  const wrongProfile = { ...profile, industry: "Строительство", productsServices: "строительство" };
  const fit = scoreOpportunity(purchase, wrongProfile);
  const result = calculateProcurementPriority({
    opportunity: purchase,
    fit,
    economics,
    source: { ...source, sourceVerified: true, statusVerified: true },
    listing,
    now,
  });
  assert.equal(fit.suitable, false);
  assert.equal(result.status, "rejected");
  assert.equal(result.score, null);
  assert.equal(result.isPromising, false);
  assert.match(result.criteria[0]!.explanation, /не подходит/i);
});

test("unknown deadline blocks the total rather than inventing a time score", () => {
  const result = calculateProcurementPriority({
    opportunity: { ...purchase, deadline: "не указано" },
    fit: scoreOpportunity(purchase, profile),
    economics,
    source,
    listing,
    now,
  });
  assert.equal(result.status, "insufficient");
  assert.equal(result.score, null);
  assert.ok(result.missingCriteria.includes("Срок до окончания подачи"));
  assert.match(result.criteria.find((criterion) => criterion.id === "deadline")!.explanation, /неизвестна/);
});

test("known losses receive zero profitability points while missing cost inputs stay unknown", () => {
  const loss = calculateProcurementPriority({
    opportunity: purchase,
    fit: scoreOpportunity(purchase, profile),
    economics: { ...economics, productCost: 1_000_000 },
    source,
    listing,
    now,
  });
  assert.equal(loss.criteria.find((criterion) => criterion.id === "profitability")!.score, 0);
  assert.match(loss.criteria.find((criterion) => criterion.id === "profitability")!.explanation, /прибыль -100/);

  const incomplete = calculateProcurementPriority({
    opportunity: purchase,
    fit: scoreOpportunity(purchase, profile),
    economics: { ...economics, logistics: null },
    source,
    listing,
    now,
  });
  assert.equal(incomplete.criteria.find((criterion) => criterion.id === "profitability")!.score, null);
});

test("deadline urgency is deterministic and overdue deadlines receive no time points", () => {
  const results = ["2026-11-03", "2026-11-07", "2026-11-11", "2026-11-19", "2026-12-05"]
    .map((deadline) => calculateProcurementPriority({
      opportunity: { ...purchase, deadline },
      fit: scoreOpportunity(purchase, profile),
      economics,
      source,
      listing,
      now,
    }).criteria.find((criterion) => criterion.id === "deadline")!.score);
  assert.deepEqual(results, [0, 20, 40, 85, 100]);
});
