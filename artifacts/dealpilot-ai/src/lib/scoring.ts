import type { CompanyProfileInput } from '@workspace/api-client-react';
import type { Opportunity } from '../data/opportunities.ts';
import { canonicalPhrase, findTermMatches as matchingTerms } from './text-matching.ts';
import { assessBudget, type BudgetAssessment } from './budget.ts';

export type CompanyProfile = CompanyProfileInput;

export type ScoreBreakdown = {
  total: number | null;
  suitable: boolean;
  hardConstraintsPassed: boolean;
  budget: BudgetAssessment;
  criteria: { id: string; label: string; passed: boolean; critical: boolean; explanation: string }[];
  blockingReasons: string[];
  industry: number;
  products: number;
  keywords: number;
  matchedKeywords: string[];
  profileKeywords: string[];
  matchedProducts: string[];
  profileProducts: string[];
  matchedExclusions: string[];
  exclusionTerms: string[];
};

export const defaultProfile: CompanyProfile = {
  companyName: 'ООО «Северная инженерная группа»',
  industry: 'Строительство',
  homeRegion: 'Санкт-Петербург',
  productsServices: 'монтаж, проектирование, инженерное оборудование, обслуживание объектов',
  targetRegions: ['Санкт-Петербург', 'Ленинградская область', 'Москва'],
  minBudgetRub: 700000,
  maxBudgetRub: 6000000,
  keywords: 'монтаж, проектирование, оборудование, обслуживание, поставка',
  exclusionKeywords: '',
};

export function normalize(value: string): string {
  return value.toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
}

function terms(value: string): string[] {
  const unique = new Map<string, string>();
  for (const term of value.split(/[,\n;]/).map(normalize).filter(Boolean)) {
    const key = canonicalPhrase(term);
    if (key && !unique.has(key)) unique.set(key, term);
  }
  return [...unique.values()];
}

// General transaction words cannot establish what a company actually supplies.
const genericTerms = new Set(['поставка', 'поставки', 'оборудование', 'услуги', 'работы', 'товары', 'монтаж', 'обслуживание', 'ремонт', 'разработка', 'проектирование', 'комплектующие', 'производство', 'настройка', 'поддержка', 'обучение']);
const genericTermStems = new Set([...genericTerms].map(canonicalPhrase));
const specificTerms = (value: string) => terms(value).filter((term) => term.length > 1 && !genericTermStems.has(canonicalPhrase(term)));

export function scoreOpportunity(opportunity: Opportunity, profile: CompanyProfile): ScoreBreakdown {
  const profileKeywords = specificTerms(profile.keywords);
  const configuredProducts = terms(profile.productsServices);
  const profileProducts = specificTerms(profile.productsServices);
  const exclusionTerms = terms(profile.exclusionKeywords);
  const subject = normalize([
    opportunity.title,
    opportunity.description,
    ...opportunity.keywords,
  ].join(' '));
  // Stage 1: mandatory constraints. No score can compensate for a failure.
  const matchedExclusions = matchingTerms(exclusionTerms, normalize([subject, opportunity.buyer, opportunity.industry, opportunity.region].join(' ')));
  const allowedRegions = [...new Set([profile.homeRegion, ...profile.targetRegions].map(normalize).filter(Boolean))];
  const regionMatch = allowedRegions.includes(normalize(opportunity.region));
  const budget = assessBudget(opportunity, profile);
  const hardConstraintsPassed = !matchedExclusions.length && regionMatch && budget.allowed;
  // Stage 2: subject relevance. Diagnose all checks, but score only after admission.
  const matchedKeywords = matchingTerms(profileKeywords, subject);
  const matchedProducts = matchingTerms(profileProducts, subject);
  const categoryMatch = !!normalize(profile.industry) && normalize(opportunity.industry) === normalize(profile.industry);
  // A populated product field must match: keywords cannot override different products.
  const productTerms = configuredProducts.length ? profileProducts : profileKeywords;
  const productMatches = configuredProducts.length ? matchedProducts : matchedKeywords;
  const productMatch = productMatches.length > 0;
  const criteria: ScoreBreakdown['criteria'] = [
    { id: 'exclusions', label: 'Исключающие слова', critical: true, passed: !matchedExclusions.length, explanation: matchedExclusions.length ? `Найдены исключения: ${matchedExclusions.join(', ')}. Это обязательный отказ.` : exclusionTerms.length ? 'Исключающие слова не найдены.' : 'Исключающие слова не заданы.' },
    { id: 'region', label: 'Допустимый регион', critical: true, passed: regionMatch, explanation: regionMatch ? `${opportunity.region} — домашний или выбранный регион компании.` : `${opportunity.region} не входит в разрешённые регионы компании.` },
    { id: 'budget', label: 'Допустимый бюджет', critical: budget.status !== 'unknown', passed: budget.allowed && budget.status !== 'unknown', explanation: budget.explanation },
    { id: 'industry', label: 'Отрасль', critical: true, passed: categoryMatch, explanation: categoryMatch ? `Отрасль совпала: ${opportunity.industry}.` : `Отрасль закупки «${opportunity.industry}» не совпадает с отраслью компании «${profile.industry}».` },
    { id: 'products', label: 'Продукция и услуги', critical: true, passed: productMatch, explanation: productMatch ? `Совпали конкретные ${configuredProducts.length ? 'товары/услуги' : 'ключевые слова (продукция не заполнена)'}: ${productMatches.join(', ')}. Не совпали: ${productTerms.filter((term) => !productMatches.includes(term)).join(', ') || 'нет'}.` : !productTerms.length ? 'Укажите конкретную продукцию или услугу: общие слова «поставка», «оборудование», «монтаж» сами по себе не подтверждают соответствие.' : `Нет совпадений с ${configuredProducts.length ? 'продукцией/услугами' : 'ключевыми словами'} компании: ${productTerms.join(', ')}.` },
    { id: 'keywords', label: 'Ключевые слова', critical: false, passed: matchedKeywords.length > 0, explanation: matchedKeywords.length ? `Совпали: ${matchedKeywords.join(', ')}. Не совпали: ${profileKeywords.filter((term) => !matchedKeywords.includes(term)).join(', ') || 'нет'}.` : profileKeywords.length ? `Не совпали: ${profileKeywords.join(', ')}.` : 'Конкретные ключевые слова не заданы; баллы за них не начисляются.' },
  ];
  const blockingReasons = criteria.filter((criterion) => criterion.critical && !criterion.passed).map((criterion) => criterion.explanation);
  const suitable = hardConstraintsPassed && categoryMatch && productMatch;
  const industry = suitable ? 30 : 0;
  const products = suitable ? 50 * productMatches.length / productTerms.length : 0;
  const keywords = suitable && profileKeywords.length ? 20 * matchedKeywords.length / profileKeywords.length : 0;
  const total = suitable ? Math.round(Math.min(100, industry + products + keywords) * 10) / 10 : null;
  return {
    total,
    suitable,
    hardConstraintsPassed,
    budget,
    criteria,
    blockingReasons,
    industry,
    products,
    keywords,
    matchedKeywords,
    profileKeywords,
    matchedProducts,
    profileProducts,
    matchedExclusions,
    exclusionTerms,
  };
}
