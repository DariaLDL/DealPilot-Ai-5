import test from 'node:test';
import assert from 'node:assert/strict';
import { opportunities } from '../data/opportunities.ts';
import { defaultProfile, scoreOpportunity, type CompanyProfile } from './scoring.ts';

const baseProfile = (): CompanyProfile => ({
  ...defaultProfile,
  companyName: 'Тестовая компания',
  industry: 'Строительство',
  homeRegion: 'Самарская область',
  targetRegions: [],
  productsServices: 'вентиляции',
  keywords: 'вентиляции',
  exclusionKeywords: '',
  minBudgetRub: 0,
  maxBudgetRub: 20_000_000,
});
const constructionRecord = opportunities.find((item) => item.id === 'dp-002')!;
assert.ok(typeof constructionRecord.budgetMin === 'number' && typeof constructionRecord.budgetMax === 'number');
const opportunity = { ...constructionRecord, budgetMin: constructionRecord.budgetMin, budgetMax: constructionRecord.budgetMax };

test('positive keyword matches add predictable keyword points', () => {
  const profile = baseProfile();
  profile.keywords = 'вентиляции';
  const result = scoreOpportunity(opportunity, profile);
  assert.equal(result.keywords, 20);
  assert.deepEqual(result.matchedKeywords, ['вентиляции']);
});

test('unmatched positive keyword terms contribute zero and dilute keyword points', () => {
  const profile = baseProfile();
  profile.keywords = 'вентиляции, космический двигатель';
  const result = scoreOpportunity(opportunity, profile);
  assert.equal(result.keywords, 10);
  assert.deepEqual(result.matchedKeywords, ['вентиляции']);
});

test('product and service terms participate in positive text matches', () => {
  const profile = baseProfile();
  profile.productsServices = 'пусконаладкой';
  const result = scoreOpportunity(opportunity, profile);
  assert.equal(result.products, 50);
  assert.deepEqual(result.matchedProducts, ['пусконаладкой']);
});

test('repeating terms inside either profile field does not inflate its factor', () => {
  const profile = baseProfile();
  profile.keywords = 'вентиляции, вентиляции, космический двигатель';
  profile.productsServices = 'вентиляции, вентиляции';
  assert.equal(scoreOpportunity(opportunity, profile).keywords, 10);
  assert.equal(scoreOpportunity(opportunity, profile).products, 50);
});

test('exact industry match scores while another category does not', () => {
  const profile = baseProfile();
  assert.equal(scoreOpportunity(opportunity, profile).industry, 30);
  profile.industry = 'ИТ и телеком';
  const mismatch = scoreOpportunity(opportunity, profile);
  assert.equal(mismatch.industry, 0);
  assert.equal(mismatch.total, null);
  assert.equal(mismatch.suitable, false);
});

test('home and target regions match exactly', () => {
  const profile = baseProfile();
  profile.homeRegion = 'Другой регион';
  assert.equal(scoreOpportunity(opportunity, profile).total, null);
  profile.targetRegions = [opportunity.region];
  assert.equal(scoreOpportunity(opportunity, profile).total, 100);
});

test('budget overlap is inclusive and partial overlap never adds points or rejects automatically', () => {
  const profile = baseProfile();
  profile.minBudgetRub = opportunity.budgetMin;
  profile.maxBudgetRub = opportunity.budgetMax;
  assert.equal(scoreOpportunity(opportunity, profile).total, 100);
  profile.maxBudgetRub = opportunity.budgetMax - 1;
  assert.equal(scoreOpportunity(opportunity, profile).total, 100);
  assert.equal(scoreOpportunity(opportunity, profile).budget.status, 'partial');
  profile.maxBudgetRub = opportunity.budgetMax;
  profile.minBudgetRub = opportunity.budgetMin + 1;
  assert.equal(scoreOpportunity(opportunity, profile).total, 100);
  assert.equal(scoreOpportunity(opportunity, profile).budget.status, 'partial');
  profile.minBudgetRub = opportunity.budgetMax + 1;
  profile.maxBudgetRub = opportunity.budgetMax + 1000;
  assert.equal(scoreOpportunity(opportunity, profile).total, null);
});

test('one exclusion term rejects even an otherwise perfect opportunity', () => {
  const profile = baseProfile();
  profile.exclusionKeywords = 'вентиляции';
  const oneMatch = scoreOpportunity(opportunity, profile);
  assert.equal(oneMatch.suitable, false);
  assert.equal(oneMatch.hardConstraintsPassed, false);
  assert.equal(oneMatch.total, null);
  assert.equal(oneMatch.products, 0);
  assert.equal(oneMatch.keywords, 0);
  profile.exclusionKeywords = 'вентиляции, монтаж, проектирование, поставка';
  assert.equal(scoreOpportunity(opportunity, profile).total, null);
});

test('final score is clamped to 0–100', () => {
  const high = baseProfile();
  high.industry = opportunity.industry;
  high.homeRegion = opportunity.region;
  high.targetRegions = [opportunity.region];
  high.keywords = 'вентиляции, монтаж, проектирование, поставка';
  high.productsServices = 'пусконаладкой, промышленной вентиляции';
  assert.equal(scoreOpportunity(opportunity, high).total, 100);
  high.exclusionKeywords = 'вентиляции, монтаж, проектирование, поставка, корпус';
  high.industry = 'Несовпадающая категория';
  high.homeRegion = 'Несовпадающий регион';
  high.targetRegions = [];
  high.minBudgetRub = opportunity.budgetMax + 1;
  high.maxBudgetRub = opportunity.budgetMax + 10;
  assert.equal(scoreOpportunity(opportunity, high).total, null);
});

const procurement = (id: string) => opportunities.find((item) => item.id === id)!;

for (const { id, industry, product, keyword } of [
  { id: 'dp-003', industry: 'Мебель и оснащение', product: 'мебель', keyword: 'офис' },
  { id: 'dp-004', industry: 'Медицина', product: 'медицинское оборудование', keyword: 'диагностика' },
  { id: 'dp-001', industry: 'ИТ и телеком', product: 'серверы', keyword: 'ЦОД' },
]) {
  test(`${industry}: matching business profile qualifies and receives 100`, () => {
    const record = procurement(id);
    const profile = { ...baseProfile(), industry, homeRegion: record.region, productsServices: product, keywords: keyword };
    const result = scoreOpportunity(record, profile);
    assert.equal(result.suitable, true);
    assert.equal(result.total, 100);
    assert.equal(result.blockingReasons.length, 0);
  });

  test(`${industry}: engineering company cannot qualify through budget, region or generic keywords`, () => {
    const record = procurement(id);
    const profile = { ...baseProfile(), homeRegion: record.region, keywords: 'оборудование, монтаж, поставка, обслуживание' };
    const result = scoreOpportunity(record, profile);
    assert.equal(result.hardConstraintsPassed, true);
    assert.equal(result.suitable, false);
    assert.equal(result.total, null);
    assert.equal(result.industry + result.products + result.keywords, 0);
    assert.ok(result.criteria.some((criterion) => criterion.id === 'industry' && !criterion.passed));
    assert.ok(result.criteria.some((criterion) => criterion.id === 'products' && !criterion.passed));
  });
}

test('matching industry alone or industry plus generic product words is insufficient', () => {
  const record = procurement('dp-003');
  for (const productsServices of ['', 'поставка, оборудование, услуги']) {
    const profile = { ...baseProfile(), industry: record.industry, homeRegion: record.region, productsServices, keywords: 'поставка, оборудование' };
    assert.equal(scoreOpportunity(record, profile).total, null);
  }
});

test('keywords cannot override a populated product field with different products', () => {
  const record = procurement('dp-001');
  const profile = { ...baseProfile(), industry: record.industry, homeRegion: record.region, productsServices: 'коммутаторы', keywords: 'ЦОД' };
  const result = scoreOpportunity(record, profile);
  assert.deepEqual(result.matchedKeywords, ['цод']);
  assert.equal(result.total, null);
  assert.equal(result.suitable, false);
});

test('empty product field can use specific keywords, but not general words', () => {
  const record = procurement('dp-003');
  const profile = { ...baseProfile(), industry: record.industry, homeRegion: record.region, productsServices: '', keywords: 'мебель' };
  assert.equal(scoreOpportunity(record, profile).total, 100);
  profile.keywords = 'поставка';
  assert.equal(scoreOpportunity(record, profile).total, null);
});

test('text match is case insensitive, bounded and never based on buyer or region names', () => {
  const record = procurement('dp-003');
  const profile = { ...baseProfile(), industry: record.industry, homeRegion: record.region, productsServices: '  МЕБЕЛЬ  ', keywords: 'МЕБЕЛЬ' };
  assert.equal(scoreOpportunity(record, profile).total, 100);
  for (const term of ['меб', 'Москва', 'Городская среда']) {
    profile.productsServices = term;
    assert.equal(scoreOpportunity(record, profile).total, null);
  }
});

test('criteria explain successful and failed checks, including every blocking reason', () => {
  const profile = { ...baseProfile(), industry: 'ИТ и телеком', homeRegion: 'Москва', maxBudgetRub: 1, exclusionKeywords: 'вентиляции' };
  const result = scoreOpportunity(opportunity, profile);
  assert.equal(result.criteria.length, 6);
  assert.ok(result.criteria.every((criterion) => criterion.explanation.length > 0));
  assert.equal(result.blockingReasons.length, 4);
  assert.equal(result.criteria.find((criterion) => criterion.id === 'products')?.passed, true);
  assert.equal(result.total, null);
});

test('invalid budgets fail closed; a profile with no allowed regions does not qualify', () => {
  const profile = { ...baseProfile(), minBudgetRub: 10, maxBudgetRub: 1 };
  assert.equal(scoreOpportunity(opportunity, profile).total, null);
  profile.minBudgetRub = 0;
  profile.maxBudgetRub = Number.NaN;
  assert.equal(scoreOpportunity(opportunity, profile).total, null);
  profile.maxBudgetRub = 20_000_000;
  profile.homeRegion = '';
  assert.equal(scoreOpportunity(opportunity, profile).total, null);
});

test('all demo results are deterministic: valid bounded score or explicit rejection', () => {
  for (const record of opportunities) {
    const result = scoreOpportunity(record, defaultProfile);
    assert.deepEqual(scoreOpportunity(record, defaultProfile), result);
    assert.equal(result.suitable, result.total !== null);
    if (result.total !== null) assert.ok(result.total >= 0 && result.total <= 100);
    else assert.ok(result.blockingReasons.length > 0);
  }
});

// Regression snapshot of the diagnosed settings. Never write this fixture to DB.
const furnitureProfile: CompanyProfile = {
  companyName: 'Мебельная компания — контроль',
  industry: 'Мебель и оснащение',
  homeRegion: 'Санкт-Петербург',
  productsServices: 'Офисная мебель, школьная мебель, переговорные кабины',
  keywords: 'мебель, столы, шкафы, кабины',
  targetRegions: ['Санкт-Петербург', 'Москва', 'Ленинградская область'],
  minBudgetRub: 100_000,
  maxBudgetRub: 1_000_000,
  exclusionKeywords: 'ремонт автомобилей, продукты питания',
};

test('100000–1000000 company and 850000–1450000 furniture procurement: partial match requires review, not rejection', () => {
  const result = scoreOpportunity(procurement('dp-003'), furnitureProfile);
  assert.deepEqual(result.matchedProducts, ['офисная мебель']);
  assert.deepEqual(result.matchedKeywords, ['мебель']);
  assert.deepEqual(result.criteria.filter((item) => item.critical && !item.passed).map((item) => item.id), []);
  assert.equal(result.budget.status, 'partial');
  assert.equal(result.budget.label, 'Частичное соответствие — требуется проверка');
  assert.equal(result.budget.requiresReview, true);
  assert.deepEqual(result.budget.overlap, { min: 850_000, max: 1_000_000 });
  assert.match(result.budget.explanation, /не доказывает возможность заключить контракт/);
  assert.equal(result.total, 51.7);
  assert.equal(result.suitable, true);
});

test('children furniture: partial budget does not override region or specific product failures', () => {
  const result = scoreOpportunity(procurement('dp-017'), furnitureProfile);
  assert.deepEqual(result.matchedKeywords, ['мебель', 'столы']);
  assert.deepEqual(result.matchedProducts, []);
  assert.deepEqual(result.criteria.filter((item) => item.critical && !item.passed).map((item) => item.id), ['region', 'products']);
  assert.equal(result.budget.status, 'partial');
  assert.equal(result.total, null);
});

test('office furniture within the unchanged company limits is no longer falsely rejected', () => {
  // Synthetic in-range procurement, not an alteration of the demo or saved profile.
  const record = { ...procurement('dp-003'), budgetMax: 1_000_000 };
  const result = scoreOpportunity(record, furnitureProfile);
  assert.equal(result.suitable, true);
  assert.equal(result.total, 51.7);
  assert.deepEqual(result.blockingReasons, []);
});

test('school furniture with inflected adjectives and compliant conditions qualifies', () => {
  const record = {
    ...procurement('dp-017'),
    title: 'Поставка школьной мебели для учебных групп',
    region: 'Москва',
    budgetMax: 1_000_000,
  };
  const result = scoreOpportunity(record, furnitureProfile);
  assert.equal(result.suitable, true);
  assert.deepEqual(result.matchedProducts, ['школьная мебель']);
});

test('both actual furniture demo subjects qualify for a company supplying general furniture when conditions are met', () => {
  // An independent broad test profile, not the diagnosed saved workspace.
  const profile = { ...furnitureProfile, companyName: 'Тест общего мебельного профиля', productsServices: 'мебель', maxBudgetRub: 2_000_000, targetRegions: ['Москва', 'Свердловская область'] };
  for (const id of ['dp-003', 'dp-017']) {
    assert.equal(scoreOpportunity(procurement(id), profile).suitable, true);
  }
});

for (const id of ['dp-001', 'dp-004']) {
  test(`${id}: furniture company rejects IT/medical subjects independently of their budget`, () => {
    const actual = scoreOpportunity(procurement(id), furnitureProfile);
    assert.equal(actual.suitable, false);
    assert.deepEqual(actual.matchedProducts, []);
    assert.deepEqual(actual.matchedKeywords, []);
    // Remove ONLY the procurement's budget blocker in a synthetic fixture:
    // its unrelated subject must remain rejected under unchanged company limits.
    const inRange = { ...procurement(id), budgetMin: 200_000, budgetMax: 900_000 };
    const result = scoreOpportunity(inRange, furnitureProfile);
    assert.equal(result.hardConstraintsPassed, true);
    assert.equal(result.suitable, false);
    assert.equal(result.total, null);
    assert.ok(result.criteria.some((item) => item.id === 'industry' && !item.passed));
    assert.ok(result.criteria.some((item) => item.id === 'products' && !item.passed));
  });
}

test('word forms are recognized even without exact keyword tags', () => {
  const profile = { ...furnitureProfile, productsServices: '', keywords: 'мебель' };
  const record = { ...procurement('dp-003'), title: 'Поставка мебели', description: 'Оснащение рабочих мест', keywords: [], budgetMax: 1_000_000 };
  assert.equal(scoreOpportunity(record, profile).total, 100);
});

test('a morphological exclusion still blocks relevant in-range furniture', () => {
  const record = { ...procurement('dp-003'), description: 'Офисная мебель для компании по ремонту автомобиля', budgetMax: 1_000_000 };
  const result = scoreOpportunity(record, furnitureProfile);
  assert.deepEqual(result.matchedProducts, ['офисная мебель']);
  assert.deepEqual(result.matchedExclusions, ['ремонт автомобилей']);
  assert.equal(result.total, null);
});

test('inflected generic terms cannot become evidence of product relevance', () => {
  const profile = { ...furnitureProfile, industry: 'ИТ и телеком', productsServices: 'оборудования', keywords: 'поставками' };
  const record = { ...procurement('dp-001'), budgetMin: 200_000, budgetMax: 900_000 };
  const result = scoreOpportunity(record, profile);
  assert.deepEqual(result.profileProducts, []);
  assert.deepEqual(result.profileKeywords, []);
  assert.equal(result.total, null);
});

test('inflection duplicates do not inflate keyword weights or product denominators', () => {
  const profile = { ...furnitureProfile, productsServices: 'офисная мебель, офисной мебели', keywords: 'мебель, мебели, шкафы' };
  const result = scoreOpportunity({ ...procurement('dp-003'), budgetMax: 1_000_000 }, profile);
  assert.deepEqual(result.profileProducts, ['офисная мебель']);
  assert.deepEqual(result.profileKeywords, ['мебель', 'шкафы']);
  assert.equal(result.products, 50);
  assert.equal(result.keywords, 10);
});

test('diagnostics never mutate the profile limits or demo records', () => {
  const beforeProfile = JSON.stringify(furnitureProfile);
  const beforeRecords = JSON.stringify(opportunities);
  for (const record of opportunities) scoreOpportunity(record, furnitureProfile);
  assert.equal(JSON.stringify(furnitureProfile), beforeProfile);
  assert.equal(JSON.stringify(opportunities), beforeRecords);
});

test('unknown budget is explicitly unconfirmed, not a fake zero or confirmed budget match', () => {
  const result = scoreOpportunity({ ...procurement('dp-003'), budgetMin: null, budgetMax: null }, furnitureProfile);
  assert.equal(result.budget.status, 'unknown');
  assert.equal(result.budget.label, 'Бюджет неизвестен');
  assert.equal(result.budget.requiresReview, true);
  assert.equal(result.budget.overlap, null);
  assert.equal(result.suitable, true);
  assert.equal(result.criteria.find((item) => item.id === 'budget')?.passed, false);
  assert.equal(result.criteria.find((item) => item.id === 'budget')?.critical, false);
});

test('exact prices are checked against the profile instead of stale range endpoints', () => {
  const record = { ...procurement('dp-003'), budgetPrice: 900_000 };
  const result = scoreOpportunity(record, furnitureProfile);
  assert.equal(result.budget.status, 'fits');
  assert.equal(result.suitable, true);
  assert.equal(scoreOpportunity({ ...record, budgetPrice: 1_000_001 }, furnitureProfile).budget.status, 'outside');
  assert.equal(scoreOpportunity({ ...record, budgetPrice: 1_000_001 }, furnitureProfile).total, null);
});
