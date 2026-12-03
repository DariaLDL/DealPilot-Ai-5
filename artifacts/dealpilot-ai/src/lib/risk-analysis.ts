import type { Opportunity } from '../data/opportunities';
import { calculateEconomics, calculateScenario, type EconomicsInput } from './economics.ts';

export type RiskLevel = 'low' | 'medium' | 'high' | 'unknown';
export type RiskCategory = 'financial' | 'timing' | 'requirements' | 'data';
export type RiskSourceKind = 'demo' | 'test-import' | 'user-import';

export type RiskSourceContext = {
  kind: RiskSourceKind;
  sourceUrl?: string | null;
  receivedAt?: string | null;
  sourceVerified?: boolean;
  statusVerified?: boolean;
};

export type SavedRiskScenario = {
  discountPercent: number;
  initialPrice: number;
  productCost: number;
  logistics: number;
  installation: number;
  bankGuarantee: number;
  otherCosts: number;
};

export type OpportunityRisk = {
  id: string;
  category: RiskCategory;
  title: string;
  level: RiskLevel;
  explanation: string;
  recommendation: string;
};

export const RISK_CHECKLIST = [
  { id: 'source-status', label: 'Сверить первоисточник, статус извещения, дату публикации и дедлайн.' },
  { id: 'documents', label: 'Открыть и проверить документацию, приложения и проект контракта.' },
  { id: 'qualifications', label: 'Проверить требования к лицензиям, допускам и аналогичному опыту.' },
  { id: 'security', label: 'Проверить виды, размеры, сроки и условия обеспечения.' },
  { id: 'execution', label: 'Подтвердить сроки поставки или исполнения, приёмку и логистику.' },
  { id: 'economics', label: 'Сохранить актуальную экономику и сравнить сценарии дисконта.' },
  { id: 'record-data', label: 'Сверить заказчика, предмет, сумму и регион с первоисточником.' },
] as const;

export type RiskChecklistItemId = typeof RISK_CHECKLIST[number]['id'];

const unknownRisk = (
  id: string,
  category: RiskCategory,
  title: string,
  explanation: string,
  recommendation: string,
): OpportunityRisk => ({ id, category, title, level: 'unknown', explanation, recommendation });

const knownRisk = (
  id: string,
  category: RiskCategory,
  title: string,
  levelOrExplanation: string,
  explanationOrRecommendation: string,
  recommendationOrLevel?: string,
): OpportunityRisk => {
  const levels = ['low', 'medium', 'high'] as const;
  const isLevelFirst = levels.includes(levelOrExplanation as typeof levels[number]);
  const level = isLevelFirst
    ? levelOrExplanation as Exclude<RiskLevel, 'unknown'>
    : levels.includes(recommendationOrLevel as typeof levels[number])
      ? recommendationOrLevel as Exclude<RiskLevel, 'unknown'>
      : 'medium';
  return {
    id,
    category,
    title,
    level,
    explanation: isLevelFirst ? explanationOrRecommendation : levelOrExplanation,
    recommendation: isLevelFirst ? recommendationOrLevel ?? 'Проверьте условие в первоисточнике.' : explanationOrRecommendation,
  };
};

function dateOnly(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const parsed = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return parsed.getFullYear() === Number(match[1])
    && parsed.getMonth() === Number(match[2]) - 1
    && parsed.getDate() === Number(match[3])
    ? parsed
    : null;
}

function daysBetween(a: Date, b: Date): number {
  const utc = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((utc(b) - utc(a)) / 86_400_000);
}

function explicitExecutionDays(text: string): number | null {
  const match = /(?:срок\s+(?:исполнения|выполнения|поставки)|период\s+(?:исполнения|поставки|выполнения))[^\d]{0,32}(\d{1,4})\s*(?:(?:календарн|рабоч)[а-яё]*\s*)?дн(?:ей|я)?/i.exec(text);
  return match ? Number(match[1]) : null;
}

function requirementRisk(
  id: string,
  title: string,
  text: string,
  pattern: RegExp,
): OpportunityRisk {
  const match = pattern.exec(text);
  if (!match) {
    return unknownRisk(
      id,
      'requirements',
      title,
      'В доступном описании не найдено явного условия. Это не подтверждает, что требования нет.',
      'Проверьте разделы извещения и документации по этому требованию.',
    );
  }
  const matchIndex = match.index;
  const boundaries = ['.', '!', '?', ';', '\n'];
  const clauseStart = Math.max(-1, ...boundaries.map((boundary) => text.lastIndexOf(boundary, matchIndex - 1)));
  const nextBoundaries = boundaries
    .map((boundary) => text.indexOf(boundary, matchIndex + match[0].length))
    .filter((index) => index >= 0);
  const clauseEnd = nextBoundaries.length > 0 ? Math.min(...nextBoundaries) : text.length;
  const relatedText = text.slice(clauseStart + 1, clauseEnd);
  const explicitlyMandatory = /обязательн[а-яё]*|обязателен|требу(?:ется|ются|ет)|необходим[а-яё]*/i.test(relatedText);
  return knownRisk(
    id,
    'requirements',
    title,
    explicitlyMandatory ? 'high' : 'medium',
    explicitlyMandatory
      ? 'В доступном тексте есть прямое указание на обязательное требование; применимость к вашей компании не оценивалась.'
      : 'В доступном тексте упомянуто это требование, но его точные условия нужно сверить с документацией.',
    'Сопоставьте условие с документами компании и подтвердите его точный объём в первоисточнике.',
  );
}

export function analyzeOpportunityRisks({
  opportunity,
  economics,
  scenarios = [],
  source,
  now = new Date(),
}: {
  opportunity: Pick<Opportunity, 'id' | 'title' | 'description' | 'deadline'>;
  economics?: EconomicsInput | null;
  scenarios?: SavedRiskScenario[];
  source: RiskSourceContext;
  now?: Date;
}): OpportunityRisk[] {
  const text = `${opportunity.title}\n${opportunity.description}`;
  const risks: OpportunityRisk[] = [];

  if (!economics || economics.initialPrice === null || [
    economics.productCost,
    economics.logistics,
    economics.installation,
    economics.bankGuarantee,
    economics.otherCosts,
  ].some((value) => value === null)) {
    risks.push(unknownRisk(
      'financial-profit',
      'financial',
      'Прибыль и рентабельность',
      'Сохранённого полного расчёта экономики нет; прибыль и рентабельность неизвестны.',
      'Заполните экономику закупки, включая расходы; если расхода нет, явно укажите 0 ₽.',
    ));
  } else {
    const result = calculateEconomics(economics);
    if (result.profit === null) {
      risks.push(unknownRisk(
        'financial-profit',
        'financial',
        'Прибыль и рентабельность',
        'По сохранённым параметрам показатель рассчитать нельзя.',
        'Проверьте начальную цену, дисконт и все расходы в калькуляторе.',
      ));
    } else if (result.profit < 0) {
      risks.push(knownRisk(
        'financial-profit',
        'financial',
        'Отрицательная прибыль',
        `По сохранённому плану ожидаемая прибыль ${result.profit.toLocaleString('ru-RU')} ₽; это убыточный расчёт.`,
        'Пересмотрите себестоимость, расходы и дисконт до решения об участии.',
        'high',
      ));
    } else if (result.salesMarginPercent === null) {
      risks.push(knownRisk(
        'financial-profit',
        'financial',
        'Нулевой запас прибыли',
        `Расчёт показывает прибыль ${result.profit.toLocaleString('ru-RU')} ₽, но рентабельность определить нельзя при нулевой цене предложения.`,
        'Уточните начальную цену и рассчитайте экономику по фактической стоимости закупки.',
        'high',
      ));
    } else if (result.salesMarginPercent < 5) {
      risks.push(knownRisk(
        'financial-profit',
        'financial',
        'Низкая рентабельность',
        `Рентабельность по сохранённому плану ${result.salesMarginPercent}%, ниже внутреннего порога 5%.`,
        'Проверьте, учтены ли все расходы и чувствительность цены к дополнительным затратам.',
        'high',
      ));
    } else if (result.salesMarginPercent < 10) {
      risks.push(knownRisk(
        'financial-profit',
        'financial',
        'Ограниченный запас рентабельности',
        `Рентабельность ${result.salesMarginPercent}%; внутренний ориентир DealPilot считает диапазон 5–10% требующим проверки.`,
        'Перепроверьте смету, логистику, гарантию и резерв на непредвиденные расходы.',
        'medium',
      ));
    } else {
      risks.push(knownRisk(
        'financial-profit',
        'financial',
        'Прибыль и рентабельность',
        `Сохранённый расчёт показывает прибыль ${result.profit.toLocaleString('ru-RU')} ₽ и рентабельность ${result.salesMarginPercent}%. Это плановая оценка, не гарантия.`,
        'Сверьте исходные цены и расходы с актуальными коммерческими предложениями.',
        'low',
      ));
    }
  }

  if (!economics || economics.bankGuarantee === null || economics.initialPrice === null || economics.initialPrice <= 0) {
    risks.push(unknownRisk(
      'financial-guarantee',
      'financial',
      'Стоимость обеспечения в расчёте',
      'Стоимость банковской гарантии в сохранённой экономике неизвестна или её долю нельзя рассчитать.',
      'Уточните требуемое обеспечение в извещении, а его стоимость внесите в экономику. 0 ₽ в расчёте не означает, что обеспечение не требуется.',
    ));
  } else {
    const offer = calculateEconomics(economics).offerPrice;
    if (offer === null || offer <= 0) {
      risks.push(unknownRisk(
        'financial-guarantee',
        'financial',
        'Стоимость обеспечения в расчёте',
        'Цена предложения равна нулю или не рассчитана; долю расходов на гарантию определить нельзя.',
        'Проверьте цену и отдельно сверьте условия обеспечения с документацией.',
      ));
    } else {
      const sharePercent = (economics.bankGuarantee / offer) * 100;
      const level = sharePercent > 3 ? 'high' : sharePercent > 1 ? 'medium' : 'low';
      risks.push(knownRisk(
        'financial-guarantee',
        'financial',
        'Стоимость обеспечения в расчёте',
        `Введённая стоимость гарантии составляет ${sharePercent.toLocaleString('ru-RU', { maximumFractionDigits: 2 })}% цены предложения. Пороги 1% и 3% — внутренние ориентиры, не норматив.`,
        'Проверьте размер, срок действия, способ обеспечения и тариф банка в первоисточнике и у банка.',
        level,
      ));
    }
  }

  if (scenarios.length === 0) {
    risks.push(unknownRisk(
      'financial-scenarios',
      'financial',
      'Сценарии дисконта',
      'Сохранённых сценариев участия нет; устойчивость прибыли к снижению цены не оценена.',
      'Сохраните несколько сценариев дисконта и проверьте каждый на убыточность.',
    ));
  } else {
    const lossCount = scenarios.filter((scenario) => {
      const result = calculateScenario({
        initialPrice: scenario.initialPrice,
        plannedDiscountPercent: scenario.discountPercent,
        productCost: scenario.productCost,
        logistics: scenario.logistics,
        installation: scenario.installation,
        bankGuarantee: scenario.bankGuarantee,
        otherCosts: scenario.otherCosts,
      }, scenario.discountPercent);
      return result.profit !== null && result.profit < 0;
    }).length;
    risks.push(knownRisk(
      'financial-scenarios',
      'financial',
      'Сценарии дисконта',
      lossCount > 0 ? 'high' : 'low',
      lossCount > 0
        ? `${lossCount} из ${scenarios.length} сохранённых сценариев дают отрицательную прибыль. У сценариев сохранены собственные исходные допущения.`
        : `${scenarios.length} сохранённых сценариев не показывают отрицательную прибыль по своим сохранённым допущениям.`,
      lossCount > 0
        ? 'Не используйте убыточный вариант без пересчёта расходов и цены.'
        : 'Перед решением обновите сценарии, если изменились цены или расходы.',
    ));
  }

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const deadline = dateOnly(opportunity.deadline);
  if (!deadline) {
    risks.push(unknownRisk(
      'timeline-deadline',
      'timing',
      'Дедлайн подачи заявки',
      'Корректная дата подачи заявки отсутствует.',
      'Сверьте дедлайн и часовой пояс на первоисточнике.',
    ));
  } else {
    const daysLeft = daysBetween(today, deadline);
    const level = daysLeft < 0 || daysLeft <= 3 ? 'high' : daysLeft <= 7 ? 'medium' : 'low';
    risks.push(knownRisk(
      'timeline-deadline',
      'timing',
      'Дедлайн подачи заявки',
      daysLeft < 0
        ? `Указанная дата дедлайна прошла ${Math.abs(daysLeft)} дн. назад. Текущий статус извещения не проверен.`
        : daysLeft === 0
          ? 'По указанной дате дедлайн приходится на сегодня; точное время не указано.'
          : `До указанной даты дедлайна ${daysLeft} дн. Порог повышенного внимания — 3 дн., дополнительной проверки — 7 дн.`,
      'Проверьте точное время, часовой пояс, актуальный статус и возможность подготовить документы.',
      level,
    ));
  }

  const executionDays = explicitExecutionDays(text);
  if (executionDays === null) {
    risks.push(unknownRisk(
      'timeline-execution',
      'timing',
      'Срок исполнения или поставки',
      'В доступном тексте не найден явный срок исполнения; срок не предполагается.',
      'Найдите срок поставки/исполнения в извещении и проекте контракта, включая этапы и приёмку.',
    ));
  } else {
    const level = executionDays < 14 ? 'high' : executionDays <= 30 ? 'medium' : 'low';
    risks.push(knownRisk(
      'timeline-execution',
      'timing',
      'Срок исполнения или поставки',
      `В описании прямо указан срок ${executionDays} дн. Пороги 14 и 30 дн. — внутренний ориентир для первичной проверки.`,
      'Подтвердите выполнимость сроков с поставщиками и командой исполнения.',
      level,
    ));
  }

  risks.push(requirementRisk(
    'requirement-license',
    'Лицензии',
    text,
    /лицензи\w*/i,
  ));
  risks.push(requirementRisk(
    'requirement-permit',
    'Допуски и членство в СРО',
    text,
    /\bсро\b|допуск\w*/i,
  ));
  risks.push(requirementRisk(
    'requirement-experience',
    'Опыт аналогичных контрактов',
    text,
    /опыт.{0,60}(?:аналог|контракт|договор)|(?:аналогичн|сопоставим).{0,60}(?:контракт|договор)/i,
  ));
  risks.push(requirementRisk(
    'requirement-application-security',
    'Обеспечение заявки',
    text,
    /обеспечени\w*.{0,50}заявк|заявк\w*.{0,50}обеспечени\w*/i,
  ));
  risks.push(requirementRisk(
    'requirement-contract-security',
    'Обеспечение исполнения контракта',
    text,
    /обеспечени\w*.{0,60}(?:исполнени\w*.{0,25}контракт|контракт\w*.{0,30}исполнени)|(?:исполнени\w*.{0,25}контракт|контракт\w*.{0,30}исполнени).{0,60}обеспечени\w*/i,
  ));

  risks.push(unknownRisk(
    'data-documents',
    'data',
    'Документы и приложения',
    'В карточке нет загруженных документов или приложений. Их наличие и содержание неизвестны.',
    'Откройте полный комплект документов и проверьте техническое задание, проект контракта, изменения и приложения.',
  ));
  risks.push(unknownRisk(
    'data-completeness',
    'data',
    'Полнота условий закупки',
    'Карточка не содержит подтверждённых сведений обо всех условиях, объёмах, приёмке и ограничениях.',
    'Сверьте поля карточки с первоисточником; не принимайте отсутствие данных за отсутствие требования.',
  ));

  if (source.kind === 'demo') {
    risks.push(knownRisk(
      'data-source',
      'data',
      'Источник и подлинность записи',
      'Демонстрационная запись вымышлена и не является закупкой из официального источника.',
      'Не используйте эту запись для принятия решения об участии; загрузите проверенные сведения из первоисточника.',
      'high',
    ));
  } else if (source.kind === 'test-import') {
    risks.push(knownRisk(
      'data-source',
      'data',
      'Источник и подлинность записи',
      'Это тестовая запись из CSV. Она не подтверждает существование реальной закупки.',
      'Не используйте тестовую запись для решения об участии.',
      'high',
    ));
  } else if (!source.sourceUrl) {
    risks.push(knownRisk(
      'data-source',
      'data',
      'Источник и подлинность записи',
      'Ссылка на первоисточник отсутствует.',
      'Получите ссылку на исходное извещение и сверяйте данные на самой площадке.',
      'high',
    ));
  } else if (source.sourceVerified && source.statusVerified) {
    risks.push(knownRisk(
      'data-source',
      'data',
      'Источник и статус записи',
      'В данных явно отмечены проверка источника и статуса; автоматическая оценка не заменяет повторную сверку перед подачей.',
      'Перед отправкой заявки повторно откройте извещение и проверьте изменения.',
      'low',
    ));
  } else {
    risks.push(knownRisk(
      'data-source',
      'data',
      'Источник и статус записи',
      'Ссылка сохранена, но приложение не проверяло её подлинность или текущий статус закупки.',
      'Откройте официальный первоисточник и подтвердите подлинность, актуальность, изменения и статус.',
      'medium',
    ));
  }

  if (!source.receivedAt) {
    risks.push(unknownRisk(
      'data-freshness',
      'data',
      'Свежесть данных',
      'Дата получения данных отсутствует; давность сведений определить нельзя.',
      'Получите свежую выгрузку и проверьте, не менялись ли извещение и документация.',
    ));
  } else {
    const received = new Date(source.receivedAt);
    if (Number.isNaN(received.getTime())) {
      risks.push(unknownRisk(
        'data-freshness',
        'data',
        'Свежесть данных',
        'Дата получения данных имеет некорректный формат.',
        'Исправьте дату получения и сверьте извещение с первоисточником.',
      ));
    } else {
      const ageDays = Math.floor((today.getTime() - new Date(received.getFullYear(), received.getMonth(), received.getDate()).getTime()) / 86_400_000);
      const level = ageDays < 0 ? 'unknown' : ageDays > 30 ? 'high' : ageDays > 7 ? 'medium' : 'low';
      risks.push(level === 'unknown'
        ? unknownRisk('data-freshness', 'data', 'Свежесть данных', 'Дата получения данных находится в будущем относительно устройства.', 'Проверьте дату импорта и повторно сверьте первоисточник.')
        : knownRisk(
          'data-freshness',
          'data',
          'Свежесть данных',
          level,
          `С момента получения CSV прошло ${ageDays} дн. Пороги 7 и 30 дн. — внутренние ориентиры; текущий статус источника не проверялся.`,
          'Загрузите актуальные данные и проверьте изменения на первоисточнике.',
        ));
    }
  }

  return risks;
}

export function summarizeRisk(risks: OpportunityRisk[]) {
  const levels = risks.map((risk) => risk.level);
  const level: RiskLevel = levels.includes('high')
    ? 'high'
    : levels.includes('medium')
      ? 'medium'
      : levels.includes('unknown')
        ? 'unknown'
        : 'low';
  const recommendation = level === 'high'
    ? 'Высокий риск участия'
    : level === 'low'
      ? 'Можно рассматривать'
      : 'Требуется дополнительная проверка';
  const criticalFactors = risks.filter((risk) => risk.level === 'high');
  const unknownFactors = risks.filter((risk) => risk.level === 'unknown');
  return { level, recommendation, criticalFactors, unknownFactors };
}
