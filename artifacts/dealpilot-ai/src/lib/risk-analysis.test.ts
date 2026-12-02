import test from 'node:test';
import assert from 'node:assert/strict';
import { opportunities } from '../data/opportunities.ts';
import { analyzeOpportunityRisks, summarizeRisk, type RiskSourceContext } from './risk-analysis.ts';

const demoSource: RiskSourceContext = { kind: 'demo' };
const today = new Date(2026, 9, 26);

test('demo furniture, server and medical records never appear safe from missing information', () => {
  for (const id of ['dp-003', 'dp-001', 'dp-004']) {
    const opportunity = opportunities.find((item) => item.id === id)!;
    const risks = analyzeOpportunityRisks({ opportunity, source: demoSource, now: today });
    const summary = summarizeRisk(risks);
    assert.ok(risks.some((risk) => risk.level === 'unknown'));
    assert.ok(risks.some((risk) => risk.id === 'data-source' && risk.level === 'high'));
    assert.equal(summary.recommendation, 'Высокий риск участия');
    assert.ok(summary.criticalFactors.length > 0);
  }
});

test('requirements not mentioned in a description remain unknown instead of being invented', () => {
  const opportunity = opportunities.find((item) => item.id === 'dp-003')!;
  const risks = analyzeOpportunityRisks({ opportunity, source: demoSource, now: today });
  for (const id of [
    'requirement-license',
    'requirement-permit',
    'requirement-experience',
    'requirement-application-security',
    'requirement-contract-security',
    'timeline-execution',
    'data-documents',
  ]) {
    assert.equal(risks.find((risk) => risk.id === id)?.level, 'unknown', id);
  }
});

test('explicit license, experience, and execution terms are surfaced with recommendations', () => {
  const opportunity = {
    id: 'dp-003',
    title: 'Поставка оборудования',
    deadline: '2026-11-24',
    description: 'Обязательна лицензия. Требуется опыт исполнения аналогичных контрактов. Срок исполнения: 10 рабочих дней.',
  };
  const risks = analyzeOpportunityRisks({ opportunity, source: demoSource, now: today });
  assert.equal(risks.find((risk) => risk.id === 'requirement-license')?.level, 'high');
  assert.equal(risks.find((risk) => risk.id === 'requirement-experience')?.level, 'high');
  assert.equal(risks.find((risk) => risk.id === 'timeline-execution')?.level, 'high');
  assert.ok(risks.find((risk) => risk.id === 'requirement-license')?.recommendation.includes('документами компании'));
});

test('permit and security requirements are detected only when they appear in the supplied text', () => {
  const opportunity = {
    id: 'dp-003',
    title: 'Поставка оборудования',
    deadline: '2026-11-24',
    description: 'Лицензия по профилю. Обязателен допуск СРО. Обеспечение заявки предусмотрено. Обеспечение исполнения контракта обязательно.',
  };
  const risks = analyzeOpportunityRisks({ opportunity, source: demoSource, now: today });
  assert.equal(risks.find((risk) => risk.id === 'requirement-license')?.level, 'medium');
  assert.equal(risks.find((risk) => risk.id === 'requirement-permit')?.level, 'high');
  assert.equal(risks.find((risk) => risk.id === 'requirement-application-security')?.level, 'medium');
  assert.equal(risks.find((risk) => risk.id === 'requirement-contract-security')?.level, 'high');
});

test('deadline thresholds are explicit and a passed date does not claim the procurement is closed', () => {
  const base = opportunities.find((item) => item.id === 'dp-003')!;
  const dueSoon = analyzeOpportunityRisks({
    opportunity: { ...base, deadline: '2026-10-28' }, source: demoSource, now: today,
  }).find((risk) => risk.id === 'timeline-deadline');
  assert.equal(dueSoon?.level, 'high');
  const passed = analyzeOpportunityRisks({
    opportunity: { ...base, deadline: '2026-10-20' }, source: demoSource, now: today,
  }).find((risk) => risk.id === 'timeline-deadline');
  assert.equal(passed?.level, 'high');
  assert.match(passed?.explanation ?? '', /Текущий статус извещения не проверен/);
});

test('saved economics and scenarios identify losses without treating a non-loss as guaranteed', () => {
  const opportunity = opportunities.find((item) => item.id === 'dp-003')!;
  const economics = {
    initialPrice: 1_000_000, plannedDiscountPercent: 0,
    productCost: 800_000, logistics: 100_000, installation: 50_000,
    bankGuarantee: 40_000, otherCosts: 10_000,
  };
  const risks = analyzeOpportunityRisks({
    opportunity, economics,
    scenarios: [{ ...economics, discountPercent: 10 }],
    source: { kind: 'user-import', sourceUrl: 'https://example.invalid', receivedAt: '2026-10-24T10:00:00Z' },
    now: today,
  });
  assert.equal(risks.find((risk) => risk.id === 'financial-profit')?.level, 'high');
  assert.equal(risks.find((risk) => risk.id === 'financial-guarantee')?.level, 'high');
  assert.match(risks.find((risk) => risk.id === 'financial-guarantee')?.explanation ?? '', /1% и 3%/);
  assert.equal(risks.find((risk) => risk.id === 'financial-scenarios')?.level, 'high');
  assert.equal(risks.find((risk) => risk.id === 'data-source')?.level, 'medium');
  assert.equal(summarizeRisk(risks).recommendation, 'Высокий риск участия');
});

test('a zero-price calculation with known negative profit is a high financial risk', () => {
  const opportunity = opportunities.find((item) => item.id === 'dp-003')!;
  const risks = analyzeOpportunityRisks({
    opportunity,
    economics: {
      initialPrice: 0, plannedDiscountPercent: 0,
      productCost: 10_000, logistics: 0, installation: 0,
      bankGuarantee: 0, otherCosts: 0,
    },
    source: demoSource,
    now: today,
  });
  assert.equal(risks.find((risk) => risk.id === 'financial-profit')?.level, 'high');
  assert.match(risks.find((risk) => risk.id === 'financial-profit')?.title ?? '', /Отрицательная прибыль/);
});
