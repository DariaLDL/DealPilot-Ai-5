import { ServerConnectionProvider, ServerConnectionStatus } from "./components/ServerConnection";
import {AuthGate} from "./pages/AuthGate";
import {FinalWorkspace, Landing} from './pages/FinalWorkspace';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { Link, Route, Router as WouterRouter, Switch, useLocation, useSearch } from 'wouter';
import { ArrowDownRight, ArrowUpRight, Banknote, BarChart3, Briefcase, Building2, CalendarDays, Check, ChevronDown, ChevronRight, CircleHelp, ClipboardList, Database, FileUp, FilterX, Gauge, Heart, MapPin, Menu, Scale, Search, Settings2, ShieldCheck, SlidersHorizontal, Sparkles, UsersRound, X } from 'lucide-react';
import { getGetDealPilotWorkspaceQueryKey, useGetDealPilotApplications, useGetDealPilotOpportunityEconomics, useGetDealPilotWorkspace, useSaveDealPilotProfile, useUpdateDealPilotOpportunity, type CompanyProfileInput, type FavoritePriority, type FavoriteWorkStatus, type OpportunityState, type OpportunityStatus } from '@workspace/api-client-react';
import { opportunities, industries, regions, type Opportunity } from './data/opportunities';
import { defaultProfile, scoreOpportunity, type CompanyProfile, type ScoreBreakdown } from './lib/scoring';
import { readBudget, matchesBudgetFilter } from './lib/budget';
import OpportunityEconomicsPanel from './components/OpportunityEconomicsPanel';
import FinancialAssessmentPanel from './components/FinancialAssessmentPanel';
import OpportunityRiskPanel from './components/OpportunityRiskPanel';
import OpportunityComparison from './components/OpportunityComparison';
import TodayApplicationsWidget from './components/TodayApplicationsWidget';
import { FavoriteWorkflowEditor } from './components/FavoriteWorkflowEditor';
import { canCompareSelection, toggleComparisonSelection } from './lib/opportunity-comparison';
import { favoritePriorities, favoriteWorkStatuses, matchesFavoriteWorkflowFilters, withFavoriteWorkflowDefaults } from './lib/favorite-workflow';
import type { RiskSourceContext } from './lib/risk-analysis';
import { calculateProcurementPriority, compareProcurementPriority, type ProcurementPriority } from './lib/procurement-priority';
import { ProcurementPriorityBadge, ProcurementPriorityBreakdown } from './components/ProcurementPriority';
import { PROCUREMENT_APPLICATION_DRAFT_KEY, procurementApplicationHref, procurementApplicationInput, type ProcurementSource } from './lib/procurement-application';
import NotFound from '@/pages/not-found';
import RealProcurementsPage from '@/pages/RealProcurementsPage';
import AnalyticsPage from '@/pages/AnalyticsPage';
import MyApplicationsPage from '@/pages/MyApplicationsPage';
import SupplierComparisonPage from '@/pages/SupplierComparisonPage';
import CalendarPage from '@/pages/CalendarPage';
import MyClientsPage from '@/pages/MyClientsPage';
import AISalesPage from '@/pages/AISalesPage';
import MyFinancesPage from '@/pages/MyFinancesPage';
import './scoring.css';
import './command-center.css';

const queryClient = new QueryClient();
const money = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
const rub = (value: number) => `${money.format(value)} ₽`;
const scoreText = (value: number) => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(value);
const statuses: OpportunityStatus[] = ['Новая', 'Изучаю', 'Готовлю предложение', 'Отправлено', 'Закрыта'];
type OpportunityStatePatch = Partial<Pick<OpportunityState, 'favorite' | 'status' | 'favoritePriority' | 'favoriteComment' | 'favoriteWorkStatus'>>;
const deadlineLabel = (value: string) => {
  const [year, month, day] = value.split('-').map(Number);
  return new Intl.DateTimeFormat('ru-RU').format(new Date(year, month - 1, day));
};
const initials = (name: string) => name.replace(/[^А-ЯA-Z]/g, '').slice(0, 2) || 'СГ';
const getState = (states: OpportunityState[], id: string) => states.find((state) => state.opportunityId === id) ?? { opportunityId: id, favorite: false, status: 'Новая' as OpportunityStatus, ...withFavoriteWorkflowDefaults(), updatedAt: '' };
const errorText = (error: unknown) => error instanceof Error ? error.message : 'Не удалось выполнить запрос. Проверьте соединение и попробуйте ещё раз.';

export function BudgetAmount({ opportunity, inline = false }: { opportunity: Opportunity; inline?: boolean }) {
  const bounds = readBudget(opportunity);
  if (!bounds) return <>Бюджет неизвестен</>;
  if (bounds.min === bounds.max) return <>{rub(bounds.min)}</>;
  if (inline) return <>{rub(bounds.min)} – {rub(bounds.max)}</>;
  return <>{rub(bounds.min)}<span>{rub(bounds.max)}</span></>;
}

export function ScorePill({ score, large = false, reason }: { score: number | null; large?: boolean; reason?: string }) {
  if (score === null) return <span className={`score-pill score-low score-rejected ${large ? 'score-pill-large' : ''}`} title={reason} data-testid="score-total">Не подходит</span>;
  const color = score >= 70 ? 'score-strong' : score >= 40 ? 'score-mid' : 'score-low';
  return <span className={`score-pill ${color} ${large ? 'score-pill-large' : ''}`} title={reason} data-testid="score-total">{scoreText(score)}<span className="score-percent">%</span></span>;
}

function BrandMark() {
  return <div className="flex items-center gap-3">
    <div className="brand-mark"><span /><span /><span /><span /></div>
    <div><div className="font-display text-[17px] font-extrabold leading-none tracking-[-.05em] text-sidebar-foreground">dealpilot<span className="text-accent">.</span></div><div className="mt-1 text-[9px] font-semibold uppercase tracking-[.18em] text-sidebar-foreground/50">AI · оценка закупок</div></div>
  </div>;
}

function Shell({ children, profile }: { children: ReactNode; profile: CompanyProfile }) {
  const [location] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const nav = [
    { href: '/', label: 'Обзор', icon: Gauge },
    { href: '/board', label: 'Канбан', icon: Briefcase },
    { href: '/assistant', label: 'AI Copilot', icon: Sparkles },
    { href: '/alerts', label: 'Уведомления', icon: CalendarDays },
    { href: '/account', label: 'Личный кабинет', icon: UsersRound },
    { href: '/model', label: 'Экономика контракта', icon: Banknote },
    { href: '/report', label: 'Отчёт PDF', icon: BarChart3 },
    { href: '/landing', label: 'О продукте', icon: CircleHelp },
    { href: '/catalog', label: 'Закупки (демо)', icon: ClipboardList },
    { href: '/real', label: 'Реальные закупки', icon: Database },
    { href: '/import', label: 'Импорт закупок', icon: FileUp },
    { href: '/supplier-comparison', label: 'Сравнение поставщиков', icon: Scale },
    { href: '/analytics', label: 'Аналитика', icon: BarChart3 },
    { href: '/my-applications', label: 'Мои заявки', icon: Briefcase },
    { href: '/my-clients', label: 'Мои клиенты', icon: UsersRound },
    { href: '/finances', label: 'Мои финансы', icon: Banknote },
    { href: '/ai-sales', label: 'AI-продажи', icon: Sparkles },
    { href: '/calendar', label: 'Календарь', icon: CalendarDays },
    { href: '/favorites', label: 'Избранное', icon: Heart },
    { href: '/profile', label: 'Профиль компании', icon: Building2 },
    { href: '/scoring', label: 'Как считаем', icon: Gauge },
  ];
  const pageLabel = nav.find((item) => item.href === location)?.label ?? 'Закупки';
  return <div className="min-h-[100dvh] bg-background">
    <aside className={`app-sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
      <div className="sidebar-brand"><BrandMark /><button className="mobile-close" aria-label="Закрыть меню" onClick={() => setMobileOpen(false)} data-testid="button-close-menu"><X size={18} /></button></div>
      <div className="workspace-tag"><span className="workspace-dot" /> РАБОЧЕЕ ПРОСТРАНСТВО</div>
      <nav className="sidebar-nav" aria-label="Основная навигация">
        <div className="nav-caption">РАБОЧИЙ СТОЛ</div>
        {nav.map(({ href, label, icon: Icon }) => <Link href={href} key={href} onClick={() => setMobileOpen(false)} className={`nav-link ${location === href ? 'nav-link-active' : ''}`} data-testid={`link-${href === '/' ? 'opportunities' : href.slice(1)}`}><Icon size={17} strokeWidth={1.8} /><span>{label}</span>{location === href && <ChevronRight size={14} className="nav-chevron" />}</Link>)}
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-trust"><ShieldCheck size={15} /><span>Личное рабочее пространство</span></div>
        <div className="company-mini"><div className="company-avatar">{initials(profile.companyName)}</div><div className="min-w-0"><div className="truncate text-xs font-semibold text-sidebar-foreground">{profile.companyName}</div><div className="mt-0.5 text-[10px] text-sidebar-foreground/50">Профиль для оценки</div></div><Settings2 size={14} className="ml-auto shrink-0 text-sidebar-foreground/45" /></div>
        <div className="sidebar-version">DEALPILOT AI <span>v5.0 · BETA</span></div>
      </div>
    </aside>
    {mobileOpen && <button className="sidebar-scrim" onClick={() => setMobileOpen(false)} aria-label="Закрыть меню" />}
    <main className="main-shell">
      <header className="topbar">
        <button onClick={() => setMobileOpen(true)} className="mobile-menu-button" aria-label="Открыть меню" data-testid="button-open-menu"><Menu size={19} /></button>
        <div className="breadcrumb"><span>DealPilot</span><ChevronRight size={13} /><strong>{pageLabel}</strong></div>
        <div className="topbar-right"><span className="local-indicator"><i /> Личный аккаунт</span><div className="topbar-avatar">{initials(profile.companyName)}</div></div>
      </header>
      <div className="content-area">{children}</div>
    </main>
  </div>;
}

export function ScoreBreakdownView({ breakdown }: { breakdown: ScoreBreakdown }) {
  const rows = [
    { label: 'Категория', points: breakdown.industry, max: 30, help: 'Точное совпадение категории / отрасли' },
    { label: 'Продукция и услуги', points: breakdown.products, max: 50, help: 'Доля конкретных совпавших товаров/услуг; если поле пусто — ключевых слов' },
    { label: 'Ключевые слова', points: breakdown.keywords, max: 20, help: 'Доля конкретных совпавших ключевых слов' },
  ];
  return <div className="score-breakdown" data-testid="score-breakdown">
    <div className="fit-verdict" role="status">{breakdown.suitable ? breakdown.budget.requiresReview ? 'Подходит по деятельности; бюджет требует проверки. Возможность заключения контракта по подходящей цене не подтверждена.' : 'Подходит: обязательные условия и предмет закупки совпали.' : 'Не подходит: баллы не начисляются из-за невыполненных критических условий.'}</div>
    {[{ label: '1. Обязательные ограничения', criteria: breakdown.criteria.slice(0, 3) }, { label: '2. Соответствие деятельности', criteria: breakdown.criteria.slice(3) }].map((stage) => <section className="fit-criteria" key={stage.label}>
      <h3>{stage.label}</h3>
      {stage.criteria.map((criterion) => <div className={`fit-criterion ${criterion.id === 'budget' && breakdown.budget.requiresReview ? 'criterion-review' : criterion.passed ? 'criterion-pass' : 'criterion-fail'}`} key={criterion.id} data-testid={`criterion-${criterion.id}`}>
        <div><strong>{criterion.label}</strong><span>{criterion.id === 'budget' ? breakdown.budget.label : criterion.passed ? 'Совпало / выполнено' : criterion.critical ? 'Не выполнено — отказ' : 'Нет совпадений'}</span></div>
        <p>{criterion.explanation}</p>
      </div>)}
    </section>)}
    {breakdown.suitable && rows.map((row) => <div className="score-factor" key={row.label}>
      <div className="flex items-center justify-between gap-3"><div className="min-w-0"><div className="text-sm font-semibold">{row.label}</div><div className="mt-0.5 text-xs text-muted-foreground">{row.help}</div></div><div className="score-points">{scoreText(row.points)}<span> / {row.max}</span></div></div>
      <div className="factor-track"><span style={{ width: `${Math.max(0, Math.min(100, (row.points / row.max) * 100))}%` }} /></div>
    </div>)}
    {(breakdown.profileKeywords.length > 0 || breakdown.profileProducts.length > 0) && <div className="matched-keywords">
      <span>Совпали:</span>{[...new Set([...breakdown.matchedProducts, ...breakdown.matchedKeywords])].length ? [...new Set([...breakdown.matchedProducts, ...breakdown.matchedKeywords])].map((word) => <span className="keyword-chip" key={word}>{word}</span>) : <em>пока нет совпадений</em>}
    </div>}
  </div>;
}

export function OpportunityDetails({ opportunity, profile, state, onClose, onChangeState, statePending, metadata, dataNotice, riskContext, priority, procurement }: { metadata?: ReactNode; dataNotice?: { title: string; footnote: string } | null; riskContext?: RiskSourceContext; priority?: ProcurementPriority; procurement?: { source: ProcurementSource; id: string; procurementNumber?: string | null; amount?: number | null; currency?: string | null; sourceUrl?: string | null }; opportunity: Opportunity; profile: CompanyProfile; state: OpportunityState; onClose: () => void; onChangeState: (id: string, state: Pick<OpportunityState, 'favorite' | 'status'>) => void; statePending: boolean }) {
  const score = scoreOpportunity(opportunity, profile);
  const searchString = useSearch();
  const [activeTab, setActiveTab] = useState<'overview' | 'risks' | 'finance'>(() =>
    new URLSearchParams(searchString).get('tab') === 'finance' ? 'finance' : 'overview',
  );
  const applicationsQuery = useGetDealPilotApplications();
  const [, setLocation] = useLocation();
  const riskSource = riskContext ?? { kind: 'demo' as const };
  const linkedApplication = procurement
    ? applicationsQuery.data?.applications.find((application) =>
      application.linkedProcurementSource === procurement.source
      && application.linkedProcurementId === procurement.id)
    : undefined;
  const createApplication = () => {
    if (!procurement) return;
    const draft = procurementApplicationInput({
      ...procurement,
      title: opportunity.title,
      buyer: opportunity.buyer,
      deadline: opportunity.deadline,
      sourceUrl: procurement.sourceUrl ?? null,
    });
    try {
      window.sessionStorage.setItem(PROCUREMENT_APPLICATION_DRAFT_KEY, JSON.stringify(draft));
      setLocation('/my-applications?fromProcurement=1');
    } catch {
      window.alert('Не удалось передать данные закупки. Попробуйте открыть «Мои заявки» и создать запись вручную.');
    }
  };
  const closeDetails = () => {
    if (new URLSearchParams(searchString).has('tab')) {
      setLocation(window.location.pathname);
    }
    onClose();
  };
  return <div className="drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDetails(); }} data-testid="opportunity-detail-overlay">
    <section className="detail-drawer page-enter" role="dialog" aria-modal="true" aria-labelledby="detail-title">
       <div className="drawer-top"><div className="drawer-eyebrow"><span className="eyebrow-dot" /> КАРТОЧКА ВОЗМОЖНОСТИ</div><button className="icon-button" onClick={closeDetails} aria-label="Закрыть карточку" data-testid="button-close-details"><X size={19} /></button></div>
      <div className="detail-content">
        <div className="detail-meta"><span>{opportunity.industry}</span><span className="meta-divider" /><span><MapPin size={12} />{opportunity.region}</span></div>
        <h2 id="detail-title" className="detail-title font-display">{opportunity.title}</h2>
        <div className="buyer-line"><Building2 size={15} /><span>{opportunity.buyer}</span></div>
        {dataNotice !== null && <div className="detail-demo-note"><Database size={14} /><span>{dataNotice === undefined ? 'Демо-данные — не реальные закупки' : dataNotice?.title}</span></div>}
        {procurement && <div className="procurement-application-action" data-testid="procurement-application-action">
          {linkedApplication
            ? <Link href={`/my-applications?open=${encodeURIComponent(linkedApplication.id)}`} data-testid="button-open-linked-application"><Briefcase size={15} />Открыть заявку</Link>
            : <button type="button" onClick={createApplication} disabled={applicationsQuery.isLoading} data-testid="button-create-application-from-procurement"><Briefcase size={15} />{applicationsQuery.isLoading ? 'Проверяем связь…' : 'Создать заявку'}</button>}
        </div>}
        <div className="detail-state-controls">
          <button className={`favorite-control ${state.favorite ? 'is-favorite' : ''}`} aria-pressed={state.favorite} aria-label={state.favorite ? 'Убрать из избранного' : 'Добавить в избранное'} onClick={() => onChangeState(opportunity.id, { favorite: !state.favorite, status: state.status })} disabled={statePending} data-testid="button-detail-favorite"><Heart size={16} fill={state.favorite ? 'currentColor' : 'none'} />{state.favorite ? 'В избранном' : 'В избранное'}</button>
          <label className="status-control"><span>Статус</span><select value={state.status} onChange={(event) => onChangeState(opportunity.id, { favorite: state.favorite, status: event.target.value as OpportunityStatus })} disabled={statePending} aria-label="Статус возможности" data-testid="select-detail-status">{statuses.map((status) => <option key={status}>{status}</option>)}</select><ChevronDown size={13} /></label>
        </div>
        <div className="opportunity-detail-tabs" role="tablist" aria-label="Разделы карточки закупки">
          <button type="button" role="tab" id="opportunity-overview-tab" aria-selected={activeTab === 'overview'} aria-controls="opportunity-detail-tabpanel" className={activeTab === 'overview' ? 'is-active' : ''} onClick={() => setActiveTab('overview')} data-testid="tab-opportunity-overview">Обзор</button>
          <button type="button" role="tab" id="opportunity-risks-tab" aria-selected={activeTab === 'risks'} aria-controls="opportunity-detail-tabpanel" className={activeTab === 'risks' ? 'is-active' : ''} onClick={() => setActiveTab('risks')} data-testid="tab-opportunity-risks"><ShieldCheck size={14} />Риски</button>
          <button type="button" role="tab" id="opportunity-finance-tab" aria-selected={activeTab === 'finance'} aria-controls="opportunity-detail-tabpanel" className={activeTab === 'finance' ? 'is-active' : ''} onClick={() => setActiveTab('finance')} data-testid="tab-opportunity-finance">Финансы</button>
        </div>
        <div id="opportunity-detail-tabpanel" role="tabpanel" aria-labelledby={activeTab === 'overview' ? 'opportunity-overview-tab' : activeTab === 'risks' ? 'opportunity-risks-tab' : 'opportunity-finance-tab'}>
          {activeTab === 'risks'
            ? <OpportunityRiskPanel key={opportunity.id} opportunity={opportunity} source={riskSource} />
            : activeTab === 'finance'
              ? <div className="financial-assessment-tab" data-testid="opportunity-financial-panel"><FinancialAssessmentPanel key={opportunity.id} opportunityId={opportunity.id} initialPrice={opportunity.budgetPrice ?? null} /></div>
            : <div data-testid="opportunity-overview-panel">
              {metadata}
              <div className="detail-score-card">
                <div className="detail-score-heading"><div><div className="mini-label">СОВПАДЕНИЕ С ПРОФИЛЕМ</div><div className="text-xs text-muted-foreground">Оценка обновляется с профилем</div></div><ScorePill score={score.total} large reason={score.blockingReasons.join(' ')} /></div>
              <ScoreBreakdownView breakdown={score} />
              {priority && <ProcurementPriorityBreakdown priority={priority} />}
              </div>
              <div className="detail-info-grid">
                <div className="detail-info-block"><span className="mini-label">БЮДЖЕТ ЗАКУПКИ</span><strong><BudgetAmount inline opportunity={opportunity} /></strong>{score.budget.status !== 'unknown' && <span className={`budget-assessment budget-${score.budget.status}`} title={score.budget.explanation}>{score.budget.label}</span>}</div>
                <div className="detail-info-block"><span className="mini-label">СРОК ПОДАЧИ</span><strong><CalendarDays size={14} />{deadlineLabel(opportunity.deadline)}</strong></div>
              </div>
              <section className="detail-section"><h3>О возможности</h3><p>{opportunity.description}</p></section>
              <OpportunityEconomicsPanel key={opportunity.id} opportunityId={opportunity.id} initialPrice={opportunity.budgetPrice ?? null} />
              <section className="detail-section"><h3>Ключевые слова</h3><div className="flex flex-wrap gap-2">{opportunity.keywords.map((item) => <span className="keyword-chip" key={item}>{item}</span>)}</div></section>
              {dataNotice !== null && <div className="detail-footnote">{dataNotice === undefined ? 'Запись создана для демонстрации работы DealPilot AI. Она не является официальным объявлением о закупке.' : dataNotice.footnote}</div>}
            </div>}
        </div>
      </div>
    </section>
  </div>;
}

function Dashboard({ profile, states, onChangeState, statePending, stateError = '', favoritesOnly = false }: { profile: CompanyProfile; states: OpportunityState[]; onChangeState: (id: string, state: OpportunityStatePatch) => void; statePending: boolean; stateError?: string; favoritesOnly?: boolean }) {
  const searchString = useSearch();
  const [query, setQuery] = useState('');
  const [industry, setIndustry] = useState('');
  const [region, setRegion] = useState('');
  const [minBudget, setMinBudget] = useState('');
  const [maxBudget, setMaxBudget] = useState('');
  const [minScore, setMinScore] = useState('');
  const [onlySuitable, setOnlySuitable] = useState(false);
  const [onlyPromising, setOnlyPromising] = useState(false);
  const [sortMode, setSortMode] = useState<'fit' | 'priority'>('fit');
  const [favoritePriority, setFavoritePriority] = useState<FavoritePriority | ''>('');
  const [favoriteWorkStatus, setFavoriteWorkStatus] = useState<FavoriteWorkStatus | ''>('');
  const [selected, setSelected] = useState<Opportunity | null>(null);
  const [comparisonSelection, setComparisonSelection] = useState<string[]>([]);
  const [comparisonOpen, setComparisonOpen] = useState(false);
  const economicsQuery = useGetDealPilotOpportunityEconomics();
  const profileSignature = JSON.stringify(profile);
  useEffect(() => {
    const requestedId = new URLSearchParams(searchString).get('open');
    const requested = opportunities.find((opportunity) => opportunity.id === requestedId);
    if (!requested) return;
    setSelected(requested);
    window.history.replaceState(window.history.state, '', window.location.pathname);
  }, [searchString]);
  const filtered = useMemo(() => {
    const economicsById = new Map((economicsQuery.data?.economics ?? []).map((item) => [item.opportunityId, item]));
    return opportunities.map((opportunity) => {
      const breakdown = scoreOpportunity(opportunity, profile);
      const priority = calculateProcurementPriority({
        opportunity,
        fit: breakdown,
        economics: economicsById.get(opportunity.id),
        source: { kind: 'demo' },
      });
      return { opportunity, breakdown, priority, state: getState(states, opportunity.id) };
    })
    .filter(({ opportunity, breakdown, state, priority }) => {
      const haystack = [opportunity.title, opportunity.buyer, opportunity.description, opportunity.industry, opportunity.region, ...opportunity.keywords].join(' ').toLocaleLowerCase('ru');
      return (!query || haystack.includes(query.trim().toLocaleLowerCase('ru')))
        && (!industry || opportunity.industry === industry)
        && (!region || opportunity.region === region)
        && matchesBudgetFilter(opportunity, minBudget ? Number(minBudget) : undefined, maxBudget ? Number(maxBudget) : undefined)
        && (!minScore || (breakdown.total !== null && breakdown.total >= Number(minScore)))
        && (!onlySuitable || breakdown.suitable)
        && (!onlyPromising || (breakdown.suitable && priority.isPromising))
        && (!favoritesOnly || state.favorite)
        && (!favoritesOnly || matchesFavoriteWorkflowFilters(state, { priority: favoritePriority, workStatus: favoriteWorkStatus }));
    }).sort((a, b) => (sortMode === 'priority'
      ? compareProcurementPriority(a.priority, b.priority) || (b.breakdown.total ?? -1) - (a.breakdown.total ?? -1)
      : (b.breakdown.total ?? -1) - (a.breakdown.total ?? -1)) || a.opportunity.deadline.localeCompare(b.opportunity.deadline));
  }, [query, industry, region, minBudget, maxBudget, minScore, onlySuitable, onlyPromising, sortMode, favoritePriority, favoriteWorkStatus, profileSignature, states, favoritesOnly, economicsQuery.data?.economics]);
  const reset = () => { setQuery(''); setIndustry(''); setRegion(''); setMinBudget(''); setMaxBudget(''); setMinScore(''); setOnlySuitable(false); setOnlyPromising(false); setSortMode('fit'); setFavoritePriority(''); setFavoriteWorkStatus(''); };
  const hasFilters = !!(query || industry || region || minBudget || maxBudget || minScore || onlySuitable || onlyPromising || favoritePriority || favoriteWorkStatus);
  const strongMatches = filtered.filter((item) => item.breakdown.suitable && (item.breakdown.total ?? 0) >= 70).length;
  useEffect(() => {
    const visibleIds = new Set(filtered.map((item) => item.opportunity.id));
    setComparisonSelection((current) => current.filter((id) => visibleIds.has(id)));
  }, [filtered]);
  const comparisonItems = filtered
    .filter((item) => comparisonSelection.includes(item.opportunity.id))
    .map((item) => ({ opportunity: item.opportunity, source: { kind: 'demo' as const } }));
  return <div className="page-enter">
    <div className="page-heading-row">
      <div><div className="overline"><span className="overline-mark" /> ПРОЦЕНТ ОТБОРА, А НЕ ШУМ</div><h1 className="page-title font-display">{favoritesOnly ? 'Избранное' : 'Закупки'}<span className="title-period">.</span></h1><p className="page-subtitle">{favoritesOnly ? 'Сохранённые возможности — все 20 демо-записей остаются под рукой.' : 'Оцените соответствие закупок профилю компании — до того, как тратить время на детали.'}</p></div>
      <div className="heading-stat"><div className="heading-stat-icon"><Sparkles size={17} /></div><div><strong>{strongMatches}</strong><span>высоких совпадений</span></div></div>
    </div>
      {!favoritesOnly && <TodayApplicationsWidget />}
    <div className="demo-banner" data-testid="demo-data-notice"><div className="demo-banner-icon"><Database size={16} /></div><div><strong>Демо-данные — не реальные закупки</strong><span>20 вымышленных возможностей. Сохранённые профиль и статусы общие для этого анонимного рабочего пространства.</span></div><span className="demo-banner-tag">ТЕСТОВАЯ СРЕДА</span></div>
    <div className="overview-strip">
      <div className="overview-cell"><span className="overview-icon"><ClipboardList size={16} /></span><div><strong>{filtered.length}<small> / {favoritesOnly ? `${states.filter((item) => item.favorite).length} избранных` : '20'}</small></strong><span>{favoritesOnly ? 'сохранённых возможностей' : 'возможностей в списке'}</span></div></div>
      <div className="overview-cell"><span className="overview-icon gold"><ArrowUpRight size={17} /></span><div><strong>{strongMatches}</strong><span>совпадений от 70%</span></div></div>
      <div className="overview-cell"><span className="overview-icon muted"><Building2 size={16} /></span><div><strong className="truncate overview-profile">{profile.companyName}</strong><span>активный профиль</span></div></div>
      <Link href="/profile" className="overview-action" data-testid="link-edit-profile">Настроить профиль <ChevronRight size={15} /></Link>
    </div>
    <section className="opportunity-panel">
      <div className="panel-heading">
        <div><div className="panel-title-line"><h2>{favoritesOnly ? 'Сохранённые возможности' : onlyPromising ? 'Наиболее перспективные' : onlySuitable ? 'Подходящие возможности' : 'Демонстрационные закупки'}</h2><span className="count-chip">{filtered.length}</span></div><p>Рейтинг учитывает профиль, сохранённую экономику, риски, дедлайн и полноту данных</p></div>
        <div className="table-context"><SlidersHorizontal size={14} /> {sortMode === 'priority' ? 'РАНЖИРОВАНО ПО ПРИОРИТЕТУ' : 'РАНЖИРОВАНО ПО СООТВЕТСТВИЮ'}</div>
      </div>
      {stateError && <div className="form-error state-error" role="alert" data-testid="opportunity-save-error">{stateError}</div>}
      <div className="filter-bar">
        <label className="search-field"><Search size={16} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Поиск по названию, заказчику, словам…" data-testid="input-search" /><kbd>⌘ K</kbd></label>
        <label className="filter-select-wrap"><span className="sr-only">Отрасль</span><select value={industry} onChange={(e) => setIndustry(e.target.value)} data-testid="filter-industry"><option value="">Все отрасли</option>{industries.map((item) => <option key={item} value={item}>{item}</option>)}</select><ChevronDown size={13} /></label>
        <label className="filter-select-wrap region-filter"><span className="sr-only">Регион</span><select value={region} onChange={(e) => setRegion(e.target.value)} data-testid="filter-region"><option value="">Все регионы</option>{regions.map((item) => <option key={item} value={item}>{item}</option>)}</select><ChevronDown size={13} /></label>
        <div className="budget-filter"><span className="budget-prefix">₽</span><input type="number" min="0" value={minBudget} onChange={(e) => setMinBudget(e.target.value)} placeholder="От" aria-label="Минимальный бюджет закупки" data-testid="filter-budget-min" /><span className="budget-separator">—</span><input type="number" min="0" value={maxBudget} onChange={(e) => setMaxBudget(e.target.value)} placeholder="До" aria-label="Максимальный бюджет закупки" data-testid="filter-budget-max" /></div>
        <label className="minimum-score"><span>Балл от</span><input type="number" min="0" max="100" value={minScore} onChange={(e) => setMinScore(e.target.value)} aria-label="Минимальный балл соответствия" placeholder="0" data-testid="filter-min-score" /><b>%</b></label>
        <label className="suitable-filter"><input type="checkbox" checked={onlySuitable} onChange={(event) => setOnlySuitable(event.target.checked)} data-testid="filter-only-suitable" /><span>Только подходящие</span></label>
        <label className="suitable-filter"><input type="checkbox" checked={onlyPromising} onChange={(event) => setOnlyPromising(event.target.checked)} data-testid="filter-most-promising" /><span>Наиболее перспективные</span></label>
        <label className="filter-select-wrap"><span className="sr-only">Сортировка закупок</span><select value={sortMode} onChange={(event) => setSortMode(event.target.value as 'fit' | 'priority')} data-testid="sort-priority"><option value="fit">Сортировка: соответствие</option><option value="priority">Сортировка: рейтинг</option></select><ChevronDown size={13} /></label>
        {favoritesOnly && <>
          <label className="filter-select-wrap favorite-filter-select"><span className="sr-only">Приоритет избранного</span><select value={favoritePriority} onChange={(event) => setFavoritePriority(event.target.value as FavoritePriority | '')} data-testid="favorites-priority-filter"><option value="">Все приоритеты</option>{favoritePriorities.map((priority) => <option key={priority} value={priority}>{priority}</option>)}</select><ChevronDown size={13} /></label>
          <label className="filter-select-wrap favorite-filter-select"><span className="sr-only">Статус работы избранного</span><select value={favoriteWorkStatus} onChange={(event) => setFavoriteWorkStatus(event.target.value as FavoriteWorkStatus | '')} data-testid="favorites-work-status-filter"><option value="">Все статусы работы</option>{favoriteWorkStatuses.map((status) => <option key={status} value={status}>{status}</option>)}</select><ChevronDown size={13} /></label>
        </>}
        {hasFilters && <button className="reset-filter" onClick={reset} data-testid="button-reset-filters"><FilterX size={14} /><span>Сбросить</span></button>}
      </div>
      <div className="comparison-toolbar" data-testid="comparison-toolbar">
        <span>{comparisonSelection.length} выбрано · отметьте от 2 до 5 закупок</span>
        <div>
          {comparisonSelection.length > 0 && <button type="button" className="button-secondary" onClick={() => setComparisonSelection([])} data-testid="comparison-clear">Очистить выбор</button>}
          <button type="button" className="button-primary" disabled={!canCompareSelection(comparisonSelection)} onClick={() => setComparisonOpen(true)} data-testid="compare-selected">Сравнить выбранные</button>
        </div>
      </div>
      {statePending && <div className="inline-saving" role="status">Сохраняем изменения…</div>}
      <div className="table-scroll">
        <table className="opportunity-table">
           <thead><tr><th className="score-col">СООТВЕТСТВИЕ</th><th>ПРИОРИТЕТ</th><th>ВОЗМОЖНОСТЬ</th><th>ЗАКАЗЧИК</th><th>ОТРАСЛЬ / РЕГИОН</th><th>БЮДЖЕТ</th><th>СРОК</th><th>{favoritesOnly ? 'СТАТУС ЗАКУПКИ' : 'СТАТУС'}</th><th aria-label="Действия" /></tr></thead>
          <tbody>
            {filtered.map(({ opportunity, breakdown, priority, state }) => <tr key={opportunity.id} onClick={() => setSelected(opportunity)} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') setSelected(opportunity); }} className="opportunity-row" data-testid={`row-opportunity-${opportunity.id}`}>
              <td className="score-col"><ScorePill score={breakdown.total} reason={breakdown.criteria.map((criterion) => `${criterion.label}: ${criterion.explanation}`).join('\n')} /></td>
              <td><ProcurementPriorityBadge priority={priority} testId={`priority-badge-${opportunity.id}`} /></td>
              <td><div className="opp-title-cell"><label className="comparison-row-select" onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}><input type="checkbox" checked={comparisonSelection.includes(opportunity.id)} disabled={!comparisonSelection.includes(opportunity.id) && comparisonSelection.length >= 5} onChange={(event) => setComparisonSelection((current) => toggleComparisonSelection(current, opportunity.id, event.target.checked))} aria-label={`Добавить в сравнение: ${opportunity.title}`} data-testid={`compare-select-${opportunity.id}`} /><span>Сравнить</span></label><strong>{opportunity.title}</strong><span>{opportunity.keywords.slice(0, 2).join(' · ')}</span>{favoritesOnly && <FavoriteWorkflowEditor id={opportunity.id} title={opportunity.title} favoritePriority={state.favoritePriority} favoriteWorkStatus={state.favoriteWorkStatus} favoriteComment={state.favoriteComment} pending={statePending} onPriorityChange={(value) => onChangeState(opportunity.id, { favoritePriority: value })} onWorkStatusChange={(value) => onChangeState(opportunity.id, { favoriteWorkStatus: value })} onCommentSave={(value) => onChangeState(opportunity.id, { favoriteComment: value })} />}</div></td>
              <td className="buyer-cell">{opportunity.buyer}</td>
              <td><div className="industry-region"><span>{opportunity.industry}</span><small><MapPin size={11} />{opportunity.region}</small></div></td>
              <td className="budget-cell" title={breakdown.budget.explanation}><BudgetAmount opportunity={opportunity} />{breakdown.budget.status !== 'unknown' && <span className={`budget-assessment budget-${breakdown.budget.status}`} data-testid={`budget-status-${opportunity.id}`}>{breakdown.budget.label}</span>}</td>
              <td className="deadline-cell"><CalendarDays size={13} />{deadlineLabel(opportunity.deadline)}</td>
              <td onClick={(event) => event.stopPropagation()}><select className="row-status-select" value={state.status} aria-label={`${favoritesOnly ? 'Статус закупки' : 'Статус'}: ${opportunity.title}`} onChange={(event) => onChangeState(opportunity.id, { favorite: state.favorite, status: event.target.value as OpportunityStatus })} disabled={statePending} data-testid={`select-status-${opportunity.id}`}>{statuses.map((status) => <option key={status}>{status}</option>)}</select></td>
              <td onClick={(event) => event.stopPropagation()}><div className="row-actions"><button className={`row-favorite ${state.favorite ? 'is-favorite' : ''}`} aria-label={state.favorite ? 'Убрать из избранного' : 'Добавить в избранное'} aria-pressed={state.favorite} onClick={() => onChangeState(opportunity.id, { favorite: !state.favorite, status: state.status })} disabled={statePending} data-testid={`button-favorite-${opportunity.id}`}><Heart size={15} fill={state.favorite ? 'currentColor' : 'none'} /></button><button className="row-open" aria-label={`Открыть: ${opportunity.title}`} onClick={() => setSelected(opportunity)}><ChevronRight size={16} /></button></div></td>
            </tr>)}
            {filtered.length === 0 && <tr><td colSpan={9}><div className="empty-state"><div className="empty-icon">{favoritesOnly ? <Heart size={19} /> : <Search size={19} />}</div><strong>{favoritesOnly && !hasFilters ? 'Пока нет избранных возможностей' : 'Ничего не подошло под фильтры'}</strong><p>{favoritesOnly && !hasFilters ? 'Добавляйте интересные записи в избранное — они появятся здесь.' : 'Измените запрос или сбросьте условия и попробуйте снова.'}</p>{hasFilters && <button onClick={reset} className="button-secondary" data-testid="button-empty-reset">Сбросить фильтры</button>}{favoritesOnly && <Link href="/" className="button-secondary empty-link">К списку закупок</Link>}</div></td></tr>}
          </tbody>
        </table>
      </div>
      <div className="table-footer"><span>Показано {filtered.length} из {favoritesOnly ? states.filter((item) => item.favorite).length : 20} демо-возможностей</span><span><span className="footer-dot" /> Оценка рассчитывается на устройстве</span></div>
    </section>
    <div className="dashboard-foot"><span><CircleHelp size={14} /> Оценка помогает сравнивать соответствие, но не гарантирует результат участия.</span><Link href="/scoring" data-testid="link-scoring-help">Как формируется оценка <ArrowUpRight size={14} /></Link></div>
    {selected && <OpportunityDetails opportunity={selected} profile={profile} state={getState(states, selected.id)} priority={filtered.find((item) => item.opportunity.id === selected.id)?.priority} onClose={() => setSelected(null)} onChangeState={onChangeState} statePending={statePending} procurement={{ source: 'demo', id: selected.id, amount: selected.budgetPrice ?? null, currency: selected.budgetPrice == null ? null : 'RUB' }} />}
    {comparisonOpen && <OpportunityComparison items={comparisonItems} profile={profile} onClose={() => setComparisonOpen(false)} />}
  </div>;
}

function ProfilePage({ profile, onSave, isSaving, saveError }: { profile: CompanyProfile; onSave: (profile: CompanyProfileInput, onSuccess: () => void) => void; isSaving: boolean; saveError: string }) {
  const [draft, setDraft] = useState<CompanyProfile>(() => ({ ...profile, targetRegions: [...profile.targetRegions] }));
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    setDraft({ ...profile, targetRegions: [...profile.targetRegions] });
  }, [profile]);
  const setField = <K extends keyof CompanyProfile>(key: K, value: CompanyProfile[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setSaved(false);
  };
  const toggleRegion = (value: string) => setField('targetRegions', draft.targetRegions.includes(value) ? draft.targetRegions.filter((item) => item !== value) : [...draft.targetRegions, value]);
  const save = () => onSave({
    companyName: draft.companyName,
    industry: draft.industry,
    homeRegion: draft.homeRegion,
    productsServices: draft.productsServices,
    keywords: draft.keywords,
    targetRegions: [...draft.targetRegions],
    minBudgetRub: draft.minBudgetRub,
    maxBudgetRub: draft.maxBudgetRub,
    exclusionKeywords: draft.exclusionKeywords,
  }, () => { setSaved(true); window.setTimeout(() => setSaved(false), 2600); });
  return <div className="page-enter">
    <div className="page-heading-row profile-heading">
      <div><div className="overline"><span className="overline-mark" /> ОСНОВА ТОЧНОГО ОТБОРА</div><h1 className="page-title font-display">Профиль компании<span className="title-period">.</span></h1><p className="page-subtitle">Расскажите DealPilot, где и на каких условиях вы работаете.</p></div>
      <button className="button-primary save-top" onClick={save} disabled={isSaving} data-testid="button-save-profile">{saved && !isSaving ? <Check size={16} /> : null}{isSaving ? 'Сохраняем…' : saved ? 'Сохранено' : 'Сохранить профиль'}</button>
    </div>
    <div className="profile-layout">
      <div className="profile-form-card">
        <div className="form-card-heading"><div className="form-section-icon"><Building2 size={17} /></div><div><h2>О компании</h2><p>Основная информация для оценки соответствия</p></div></div>
        <label className="form-field"><span>Название компании</span><input value={draft.companyName} onChange={(e) => setField('companyName', e.target.value)} placeholder="Например, ООО «Вектор»" data-testid="input-company-name" /></label>
        <div className="form-two-col">
          <label className="form-field"><span>Основная отрасль / категория</span><div className="select-control"><select value={draft.industry} onChange={(e) => setField('industry', e.target.value)} data-testid="input-company-industry">{industries.map((item) => <option key={item}>{item}</option>)}</select><ChevronDown size={15} /></div></label>
          <label className="form-field"><span>Домашний регион</span><div className="select-control"><select value={draft.homeRegion} onChange={(e) => setField('homeRegion', e.target.value)} data-testid="input-home-region">{regions.map((item) => <option key={item}>{item}</option>)}</select><ChevronDown size={15} /></div></label>
        </div>
        <label className="form-field"><span>Товары и услуги</span><textarea rows={3} value={draft.productsServices} onChange={(e) => setField('productsServices', e.target.value)} placeholder="вентиляция, серверы, медицинское оборудование" data-testid="input-products-services" /><small>Укажите конкретные товары и услуги через запятую или с новой строки. Общих слов «поставка» и «оборудование» недостаточно. Если поле пустое, используются конкретные ключевые слова.</small></label>
        <div className="form-divider" />
        <div className="form-section-heading"><div><h3>География работы</h3><p>Домашний и выбранные регионы разрешены; остальные означают отказ</p></div><span className="selected-count">{draft.targetRegions.length} выбрано</span></div>
        <div className="region-grid">{regions.map((item) => <label className={`region-option ${draft.targetRegions.includes(item) ? 'region-option-selected' : ''}`} key={item} data-testid={`region-option-${regions.indexOf(item)}`}><input type="checkbox" checked={draft.targetRegions.includes(item)} onChange={() => toggleRegion(item)} /><span className="custom-check">{draft.targetRegions.includes(item) && <Check size={11} />}</span><span>{item}</span></label>)}</div>
        <div className="form-divider" />
        <div className="form-section-heading"><div><h3>Рабочий бюджет</h3><p>Пересекающиеся диапазоны допускаются; частичное соответствие и неизвестная стоимость требуют проверки</p></div><span className="rub-mark">₽</span></div>
        <div className="form-two-col budget-inputs">
          <label className="form-field"><span>Минимум, ₽</span><input type="number" min="0" value={draft.minBudgetRub} onChange={(e) => setField('minBudgetRub', Number(e.target.value))} data-testid="input-min-budget" /></label>
          <label className="form-field"><span>Максимум, ₽</span><input type="number" min="0" value={draft.maxBudgetRub} onChange={(e) => setField('maxBudgetRub', Number(e.target.value))} data-testid="input-max-budget" /></label>
        </div>
        <div className="form-divider" />
        <label className="form-field"><span>Ключевые слова</span><textarea rows={3} value={draft.keywords} onChange={(e) => setField('keywords', e.target.value)} placeholder="монтаж, проектирование, оборудование" data-testid="input-profile-keywords" /><small>Позитивные термины, разделённые запятыми. Совпадения влияют на оценку.</small></label>
        <label className="form-field"><span>Исключающие слова</span><textarea rows={2} value={draft.exclusionKeywords} onChange={(e) => setField('exclusionKeywords', e.target.value)} placeholder="например, аренда, только поставка" data-testid="input-exclusion-keywords" /><small>Совпадение любого исключающего слова или фразы означает «Не подходит» независимо от остальных совпадений.</small></label>
        {saveError && <div className="form-error" role="alert" data-testid="profile-save-error">{saveError}</div>}
        <div className="form-actions"><span>{saved ? <><Check size={14} /> Профиль сохранён в рабочем пространстве</> : 'Изменения повлияют на оценку после сохранения'}</span><button className="button-primary" onClick={save} disabled={isSaving} data-testid="button-save-profile-bottom">{isSaving ? 'Сохраняем…' : saved ? 'Сохранено' : 'Сохранить изменения'}</button></div>
      </div>
      <aside className="profile-aside">
        <div className="profile-live-card"><div className="live-card-top"><span><i /> АКТИВНЫЙ ПРОФИЛЬ</span><Sparkles size={16} /></div><div className="profile-monogram">{initials(draft.companyName)}</div><h3>{draft.companyName || 'Название компании'}</h3><p>{draft.industry || 'Отрасль'} <span>·</span> {draft.homeRegion}</p><div className="live-card-divider" /><div className="live-metric-row"><span>Диапазон бюджета</span><strong>{rub(draft.minBudgetRub)} – {rub(draft.maxBudgetRub)}</strong></div><div className="live-metric-row"><span>Целевые регионы</span><strong>{draft.targetRegions.length}</strong></div><div className="live-metric-row"><span>Ключевые слова</span><strong>{draft.keywords.split(/[,\n;]/).filter((word) => word.trim()).length}</strong></div><div className="live-card-note"><ArrowDownRight size={15} /> Предпросмотр профиля</div></div>
        <div className="tip-card"><div className="tip-icon"><CircleHelp size={17} /></div><strong>Профиль точнее — меньше шума</strong><p>Укажите узкие ключевые слова, реальные товары и услуги, географию и бюджет.</p><Link href="/scoring" data-testid="link-profile-scoring">Как работает оценка <ChevronRight size={14} /></Link></div>
      </aside>
    </div>
  </div>;
}

function ScoringPage() {
  const factors = [
    { number: '01', title: 'Категория / отрасль', points: 30, tone: 'teal', description: 'Отрасль должна совпадать с профилем компании. Другая отрасль означает «Не подходит», даже если регион и бюджет совпали.', example: 'Совпадение обязательно; при допуске — 30 баллов' },
    { number: '02', title: 'Продукция и услуги', points: 50, tone: 'gold', description: 'Нужно хотя бы одно совпадение конкретного товара или услуги в названии, описании или тегах закупки. Если поле пусто, используются конкретные ключевые слова. Если продукция заполнена, ключевые слова не могут заменить её отсутствие в закупке.', example: '50 × найденные конкретные термины / все конкретные термины' },
    { number: '03', title: 'Ключевые слова', points: 20, tone: 'blue', description: 'Дополнительные 20 баллов пропорциональны доле найденных конкретных ключевых слов. Общие слова «поставка», «оборудование», «монтаж» и их словоформы не участвуют. Сопоставление учитывает русские окончания: «мебель» / «мебели», «офисная мебель» / «офисной мебели». Сохраняются границы и порядок слов в фразе. Регистр и е/ё не различаются; повтор словоформ внутри поля не увеличивает балл. Синонимы не добавляются.', example: '20 × найденные ключевые слова / все конкретные ключевые слова' },
  ];
  return <div className="page-enter">
    <div className="page-heading-row scoring-heading">
      <div><div className="overline"><span className="overline-mark" /> ПОНЯТНЫЙ АЛГОРИТМ</div><h1 className="page-title font-display">Как считаем<span className="title-period">.</span></h1><p className="page-subtitle">Никакой магии: явные сигналы, прозрачные веса и воспроизводимый результат.</p></div>
      <div className="score-total-emblem"><div className="emblem-number">100</div><span>БАЛЛОВ МАКСИМУМ</span></div>
    </div>
    <div className="scoring-intro"><div className="scoring-intro-mark"><Gauge size={20} /></div><div><strong>Два этапа: допуск, затем оценка деятельности</strong><p>Сначала проверяем исключающие слова, разрешённый регион и пересечение бюджетов. Частичное пересечение или неизвестная стоимость требуют проверки, но сами по себе не вызывают отказ. Затем — отрасль и конкретную продукцию. При критическом несоответствии показываем «Не подходит» с причинами, без процента.</p></div></div>
    <div className="scoring-layout">
      <section className="factor-list" aria-label="Факторы оценки">
        {factors.map((factor) => <article className="factor-card" key={factor.number} data-testid={`factor-${factor.number}`}>
          <div className={`factor-number ${factor.tone}`}>{factor.number}</div><div className="factor-copy"><div className="factor-title-row"><h2>{factor.title}</h2><div className="factor-weight">{factor.points}<span> баллов</span></div></div><p>{factor.description}</p><div className="factor-example"><span>ПРАВИЛО</span>{factor.example}</div><div className={`factor-scale ${factor.tone}`}><span style={{ width: `${factor.points}%` }} /></div></div>
        </article>)}
      </section>
      <aside className="formula-aside">
        <div className="formula-card"><div className="mini-label">ТОЛЬКО ПОСЛЕ ДОПУСКА</div><h3>Оценка соответствия</h3><div className="formula-equation"><span>30</span><i>+</i><span>50</span><i>+</i><span>20</span></div><div className="formula-labels"><span>категория</span><span>продукция</span><span>слова</span></div><div className="formula-result"><span>ОБЯЗАТЕЛЬНО СОВПАДЕНИЕ ПРОДУКЦИИ</span><strong>≤100</strong></div></div>
        <div className="deterministic-card"><div><ShieldCheck size={17} /><strong>Жёсткие ограничения</strong></div><p>Любое исключающее слово — отказ. Разрешены домашний и выбранные регионы. Без пересечения бюджетов — отказ; при полном попадании — «Бюджет подходит». Точная цена проверяется по границам компании. Частичное пересечение и неизвестный бюджет требуют проверки. Пересечение не доказывает возможность заключения контракта по подходящей цене. Регион и бюджет баллов не дают.</p><div className="deterministic-badge"><Check size={13} /> Нельзя компенсировать отказ другими баллами</div></div>
        <div className="deterministic-card"><div><ShieldCheck size={17} /><strong>Детерминированная логика</strong></div><p>При одинаковом профиле и данных результат всегда одинаков. Без случайных коэффициентов и скрытых факторов.</p><div className="deterministic-badge"><Check size={13} /> Пересчитывается при изменении профиля</div></div>
      </aside>
    </div>
    <div className="scoring-bottom-note"><Database size={15} /><span><strong>Только демонстрационные записи.</strong> Все 20 возможностей вымышлены и не связаны с реальными закупками или источниками данных.</span><Link href="/" data-testid="link-back-opportunities">К закупкам <ChevronRight size={14} /></Link></div>
  </div>;
}

function WorkspaceLoading() {
  return <main className="workspace-message"><div className="workspace-message-mark"><span /><span /><span /><span /></div><div className="skeleton-line skeleton-long" /><div className="skeleton-line skeleton-short" /><div className="skeleton-card" role="status" aria-label="Загружаем рабочее пространство" /><span>Загружаем рабочее пространство…</span></main>;
}

function WorkspaceError({ message, retry }: { message: string; retry: () => void }) {
  return <main className="workspace-message workspace-error"><div className="error-mark"><Database size={20} /></div><h1>Не удалось загрузить рабочее пространство</h1><p>{message}</p><button className="button-primary" onClick={retry} data-testid="button-retry-workspace">Повторить загрузку</button></main>;
}

function CommandCenter({ profile, states }: { profile: CompanyProfile; states: OpportunityState[] }) {
  const applications = useGetDealPilotApplications();
  const ranked = opportunities.map(item => ({ item, fit: scoreOpportunity(item, profile) })).filter(x => x.fit.suitable && x.fit.total !== null).sort((a,b) => (b.fit.total ?? 0)-(a.fit.total ?? 0));
  const count = applications.data?.applications.length;
  return <section className="cc page-enter">
    <div className="cc-header"><div><div className="cc-kicker">DEALPILOT / CONTROL ROOM</div><h1>Рабочий центр</h1><p>Закупки, сделки и финансовые решения в одном пространстве.</p></div><Link href="/real" className="cc-primary">Открыть закупки <ArrowUpRight size={17}/></Link></div>
    <div className="cc-metrics"><div><span>Мои заявки</span><strong>{applications.isError ? '—' : count ?? '…'}</strong><Link href="/my-applications">Управление заявками →</Link></div><div><span>Избранное · демо</span><strong>{states.filter(x=>x.favorite).length}</strong><Link href="/favorites">Открыть список →</Link></div><div><span>Подходящие · демо</span><strong>{ranked.length}</strong><Link href="/catalog">Каталог →</Link></div></div>
    <div className="cc-grid"><article className="cc-panel"><div className="cc-panel-head"><div><div className="cc-kicker">01 / MATCH ENGINE</div><h2>Радар возможностей</h2></div><span className="cc-tag">ДЕМО</span></div><p>Рейтинг по текущему профилю компании, не прогноз победы.</p>{ranked.length ? ranked.slice(0,6).map(({item,fit})=><Link key={item.id} href={'/catalog?open='+encodeURIComponent(item.id)} className="cc-rank"><div><strong>{item.title}</strong><small>{item.buyer}</small><div className="cc-track"><i style={{width: `${fit.total ?? 0}%`}}/></div></div><b>{scoreText(fit.total ?? 0)}%</b></Link>):<p>Нет совпадений. Уточните профиль компании.</p>}<Link href="/profile" className="cc-textlink">Настроить профиль →</Link></article>
    <article className="cc-panel"><div className="cc-kicker">02 / OPERATIONS</div><h2>Рабочие инструменты</h2>{[{href:'/import',label:'Импорт закупок',desc:'Загрузить CSV',Icon:FileUp},{href:'/finances',label:'Финансы',desc:'Доходы, расходы и цели',Icon:Banknote},{href:'/supplier-comparison',label:'Поставщики',desc:'Сравнить предложения',Icon:Scale},{href:'/calendar',label:'Календарь',desc:'Сроки и задачи',Icon:CalendarDays},{href:'/ai-sales',label:'AI-продажи',desc:'Подготовка коммуникаций',Icon:Sparkles}].map(({href,label,desc,Icon})=><Link className="cc-tool" key={href} href={href}><Icon size={20}/><div><strong>{label}</strong><small>{desc}</small></div><ChevronRight size={16}/></Link>)}</article></div>
    <div className="cc-footer">Демонстрационный каталог отделён от импортированных реальных закупок. <Link href="/real">Перейти к реальным данным →</Link></div>
  </section>;
}

function AppBody() {
  const queryClient = useQueryClient();
  const workspaceQuery = useGetDealPilotWorkspace();
  const saveProfile = useSaveDealPilotProfile();
  const updateOpportunity = useUpdateDealPilotOpportunity();
  const workspace = workspaceQuery.data;
  const profile = workspace?.profile ?? defaultProfile;
  const states = workspace?.states ?? [];
  const changeState = (opportunityId: string, patch: OpportunityStatePatch) => {
    const current = getState(states, opportunityId);
    updateOpportunity.mutate({ opportunityId, data: { favorite: current.favorite, status: current.status, favoritePriority: current.favoritePriority, favoriteComment: current.favoriteComment, favoriteWorkStatus: current.favoriteWorkStatus, ...patch } }, {
      onSuccess: (updated) => {
        queryClient.setQueryData(getGetDealPilotWorkspaceQueryKey(), (old: typeof workspace) => old ? { ...old, states: [...old.states.filter((item) => item.opportunityId !== updated.opportunityId), updated] } : old);
        void queryClient.invalidateQueries({ queryKey: getGetDealPilotWorkspaceQueryKey() });
      },
    });
  };
  return <Shell profile={profile}>
    {!workspace && <div className="workspace-connection-note" role="status">{workspaceQuery.isLoading ? 'Подключаем рабочее пространство. Сайт уже открыт.' : 'Данные ещё не загружены. Проверьте подключение к серверу.'}<button onClick={() => void workspaceQuery.refetch()}>Загрузить данные</button></div>}
    <fieldset className="workspace-content" disabled={!workspace}><Switch>
    <Route path="/"><CommandCenter profile={profile} states={states} /></Route>
    { ["board","assistant","alerts","account","model","report"].map(mode=><Route key={mode} path={"/"+mode}><FinalWorkspace mode={mode} profile={profile}/></Route>) }
    <Route path="/catalog"><Dashboard profile={profile} states={states} onChangeState={changeState} statePending={updateOpportunity.isPending} stateError={updateOpportunity.isError ? errorText(updateOpportunity.error) : ''} /></Route>
    <Route path="/favorites"><Dashboard profile={profile} states={states} onChangeState={changeState} statePending={updateOpportunity.isPending} stateError={updateOpportunity.isError ? errorText(updateOpportunity.error) : ''} favoritesOnly /><RealProcurementsPage profile={profile} favoritesOnly /></Route>
    <Route path="/profile"><ProfilePage profile={profile} onSave={(input, done) => saveProfile.mutate({ data: input }, { onSuccess: (updated) => {
      queryClient.setQueryData(getGetDealPilotWorkspaceQueryKey(), (old: typeof workspace) => old ? { ...old, profile: updated } : old);
      void queryClient.invalidateQueries({ queryKey: getGetDealPilotWorkspaceQueryKey() });
      done();
    } })} isSaving={saveProfile.isPending} saveError={saveProfile.isError ? errorText(saveProfile.error) : ''} /></Route>
    <Route path="/real"><RealProcurementsPage profile={profile} /></Route>
    <Route path="/import"><RealProcurementsPage profile={profile} importSection /></Route>
    <Route path="/analytics"><AnalyticsPage profile={profile} /></Route>
    <Route path="/my-applications" component={MyApplicationsPage} />
    <Route path="/my-clients" component={MyClientsPage} />
    <Route path="/finances" component={MyFinancesPage} />
    <Route path="/ai-sales" component={AISalesPage} />
    <Route path="/calendar" component={CalendarPage} />
    <Route path="/supplier-comparison" component={SupplierComparisonPage} />
    <Route path="/scoring" component={ScoringPage} />
    <Route component={NotFound} />
  </Switch></fieldset></Shell>;
}

function App() {
  return <QueryClientProvider client={queryClient}><ServerConnectionProvider><ServerConnectionStatus /><WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}><Switch><Route path="/landing" component={Landing}/><Route><AuthGate><AppBody /></AuthGate></Route></Switch></WouterRouter></ServerConnectionProvider></QueryClientProvider>;
}

export default App;
