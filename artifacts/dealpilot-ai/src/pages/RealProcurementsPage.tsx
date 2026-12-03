import { apiFetch } from "../lib/api";
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSearch } from "wouter";
import {
  ArrowUpRight,
  Building2,
  CalendarDays,
  Database,
  Download,
  FileUp,
  FilterX,
  Heart,
  MapPin,
  Search,
  ShieldCheck,
} from "lucide-react";
import {
  getGetImportedProcurementsQueryKey,
  getGetProcurementImportLogsQueryKey,
  useGetDealPilotOpportunityEconomics,
  useGetImportedProcurements,
  useImportProcurementsCsv,
  useUpdateImportedProcurementState,
  type ImportedProcurement,
  type FavoritePriority,
  type FavoriteWorkStatus,
  type OpportunityStatus,
  type ProcurementImportReport,
} from "@workspace/api-client-react";
import {
  CSV_IMPORT_HEADERS,
  CSV_REAL_HEADERS,
  CSV_CURRENCIES,
  CSV_INDUSTRIES,
  parseProcurementCsv,
  inspectProcurementSource,
} from "@workspace/api-zod/csv";
import { toImportedOpportunity as toOpportunity } from "../lib/imported-opportunities";
import { scoreOpportunity, type CompanyProfile } from "../lib/scoring";
import {
  calculateProcurementPriority,
  compareProcurementPriority,
} from "../lib/procurement-priority";
import {
  fetchTestCsv,
  saveTestCsv,
  TEST_CSV_FILENAME,
  FIVE_TEST_CSV_FILENAME,
} from "../lib/test-csv-download";
import { saveCsv } from "../lib/csv-export";
import { canCompareSelection, toggleComparisonSelection } from "../lib/opportunity-comparison";
import {
  favoritePriorities,
  favoriteWorkStatuses,
  matchesFavoriteWorkflowFilters,
} from "../lib/favorite-workflow";
import ImportHistory from "./ImportHistory";
import { FavoriteWorkflowEditor } from "../components/FavoriteWorkflowEditor";
import { BudgetAmount, OpportunityDetails, ScorePill } from "../App";
import { ProcurementPriorityBadge } from "../components/ProcurementPriority";
import OpportunityComparison from "../components/OpportunityComparison";
import "./real.css";

const statuses: OpportunityStatus[] = [
  "Новая",
  "Изучаю",
  "Готовлю предложение",
  "Отправлено",
  "Закрыта",
];
const date = (value: string | null) =>
  value ? value.split("-").reverse().join(".") : "Не указана";
const priceText = (v: number | null, currency: string) =>
  v === null
    ? "Бюджет неизвестен"
    : `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(v)} ${currency === "RUB" ? "₽" : currency}`;
const safeUrl = (url: string) => (/^https:\/\//i.test(url) ? url : "");
type Sort =
  | "score"
  | "priority"
  | "budget-asc"
  | "budget-desc"
  | "deadline-asc"
  | "deadline-desc";

function SourceAction({ item }: { item: ImportedProcurement }) {
  if (item.isTest)
    return (
      <span
        className="real-link-off"
        aria-disabled="true"
        data-testid={`source-disabled-${item.id}`}
      >
        Тестовая запись: источника нет
      </span>
    );
  const href = safeUrl(item.sourceUrl);
  if (!href) return <span className="real-link-off">Ссылка недоступна</span>;
  return (
    <a
      className="real-link"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      data-testid={`link-source-${item.id}`}
    >
      Открыть первоисточник <ArrowUpRight size={13} />
    </a>
  );
}

export default function RealProcurementsPage({
  profile,
  importSection = false,
  favoritesOnly = false,
}: {
  profile: CompanyProfile;
  importSection?: boolean;
  favoritesOnly?: boolean;
}) {
  const searchString = useSearch();
  const queryClient = useQueryClient();
  const list = useGetImportedProcurements();
  const economicsQuery = useGetDealPilotOpportunityEconomics();
  const importer = useImportProcurementsCsv();
  const updater = useUpdateImportedProcurementState();
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [fileError, setFileError] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  const [reading, setReading] = useState(false);
  const readVersion = useRef(0);
  const [isTest, setIsTest] = useState(false);
  const [defaultIndustry, setDefaultIndustry] = useState("");
  const [result, setResult] = useState<ProcurementImportReport | null>(null);
  const [mode, setMode] = useState<"real" | "test">("real");
  const [query, setQuery] = useState("");
  const [minScore, setMinScore] = useState("");
  const [onlySuitable, setOnlySuitable] = useState(false);
  const [onlyPromising, setOnlyPromising] = useState(false);
  const [region, setRegion] = useState("");
  const [category, setCategory] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [publicationFrom, setPublicationFrom] = useState("");
  const [publicationTo, setPublicationTo] = useState("");
  const [deadlineFrom, setDeadlineFrom] = useState("");
  const [deadlineTo, setDeadlineTo] = useState("");
  const [verificationFilter, setVerificationFilter] = useState("");
  const [minBudget, setMinBudget] = useState("");
  const [maxBudget, setMaxBudget] = useState("");
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [favoritePriority, setFavoritePriority] = useState<FavoritePriority | "">("");
  const [favoriteWorkStatus, setFavoriteWorkStatus] = useState<FavoriteWorkStatus | "">("");
  const [sort, setSort] = useState<Sort>("score");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const calendarOpenHandled = useRef("");
  const [comparisonSelection, setComparisonSelection] = useState<string[]>([]);
  const [comparisonOpen, setComparisonOpen] = useState(false);

  useEffect(() => {
    const requestedId = new URLSearchParams(searchString).get("open");
    if (!requestedId || requestedId === calendarOpenHandled.current || !list.data) return;
    const record = list.data.opportunities.find(
      (opportunity) => opportunity.id === requestedId,
    );
    if (!record) return;
    calendarOpenHandled.current = requestedId;
    setMode(record.isTest ? "test" : "real");
    setOnlyFavorites(false);
    setSelectedId(requestedId);
  }, [searchString, list.data]);

  const preview = useMemo(
    () =>
      file
        ? parseProcurementCsv(file.text, {
            isTest,
            defaultIndustry: defaultIndustry || undefined,
          })
        : null,
    [file, isTest, defaultIndustry],
  );
  const errors = preview?.issues.filter((i) => i.kind === "error") ?? [];
  const canImport =
    !!file &&
    !!preview &&
    errors.length === 0 &&
    preview.rows.length > 0 &&
    !importer.isPending &&
    !reading;
  const invalidate = () =>
    void queryClient.invalidateQueries({
      queryKey: getGetImportedProcurementsQueryKey(),
    });
  const resetReport = () => {
    setResult(null);
    importer.reset();
  };

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0];
    event.target.value = "";
    resetReport();
    if (!picked) return;
    const version = ++readVersion.current;
    setFile(null);
    if (picked.size > 1048576) {
      setFile(null);
      setFileError("Файл больше 1 МБ. Разделите его на несколько файлов.");
      return;
    }
    setFileError("");
    setReading(true);
    try {
      const text = await picked.text();
      if (version === readVersion.current) setFile({ name: picked.name, text });
    } catch {
      if (version === readVersion.current) {
        setFile(null);
        setFileError("Не удалось прочитать файл.");
      }
    } finally {
      if (version === readVersion.current) setReading(false);
    }
  };
  const submitImport = () => {
    if (!file || importer.isPending) return;
    importer.mutate(
      {
        data: {
          csv: file.text,
          fileName: file.name.slice(0, 255),
          isTest,
          ...(defaultIndustry ? { defaultIndustry } : {}),
        },
      },
      {
        onSuccess: (report) => {
          setResult(report);
          if (!report.issues.some((issue) => issue.kind === "error"))
            setMode(isTest ? "test" : "real");
          invalidate();
          void queryClient.invalidateQueries({
            queryKey: getGetProcurementImportLogsQueryKey(),
          });
        },
      },
    );
  };
  const runImport = () => {
    if (canImport) submitImport();
  };

  const all = list.data?.opportunities ?? [];
  const realCount = all.filter((i) => !i.isTest).length;
  const testCount = all.length - realCount;
  const scored = useMemo(
    () =>
      all
        .filter(
          (i) =>
            i.isTest === (mode === "test") && (!favoritesOnly || i.favorite),
        )
        .map((item) => {
          const opp = toOpportunity(item);
          const breakdown = scoreOpportunity(opp, profile);
          const savedEconomics = economicsQuery.data?.economics.find(
            (record) => record.opportunityId === opp.id,
          );
          const priority = calculateProcurementPriority({
            opportunity: opp,
            fit: breakdown,
            economics: savedEconomics,
            source: {
              kind: item.isTest ? "test-import" : "user-import",
              sourceUrl: item.sourceUrl,
              receivedAt: item.importedAt,
              sourceVerified: false,
              statusVerified: false,
            },
            listing: {
              publicationDate: item.publicationDate,
              procurementNumber: item.procurementNumber,
              platform: item.platform,
              sourceUrl: item.sourceUrl,
              budgetKnown: item.price !== null,
            },
          });
          return { item, opp, breakdown, priority };
        }),
    [all, mode, profile, favoritesOnly, economicsQuery.data?.economics],
  );
  const rows = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("ru");
    const budget = (p: number | null, dir: 1 | -1) =>
      p === null ? Infinity : p * dir;
    return scored
      .filter(
        ({ item, breakdown, priority }) =>
          (!q ||
            [
              item.title,
              item.buyer,
              item.description,
              item.industry,
              item.region,
              item.procurementNumber,
              item.platform,
              item.sourceUrl,
            ]
              .join(" ")
              .toLocaleLowerCase("ru")
              .includes(q)) &&
          (!region || item.region === region) &&
          (!category || item.industry === category) &&
          (!sourceFilter || item.sourceCheck.domain === sourceFilter) &&
          (!publicationFrom ||
            (!!item.publicationDate &&
              item.publicationDate >= publicationFrom)) &&
          (!publicationTo ||
            (!!item.publicationDate &&
              item.publicationDate <= publicationTo)) &&
          (!deadlineFrom || item.deadline >= deadlineFrom) &&
          (!deadlineTo || item.deadline <= deadlineTo) &&
          (!verificationFilter ||
            item.verificationStatus === verificationFilter) &&
          (!minBudget ||
            (item.currency === "RUB" &&
              item.price !== null &&
              item.price >= Number(minBudget))) &&
          (!maxBudget ||
            (item.currency === "RUB" &&
              item.price !== null &&
              item.price <= Number(maxBudget))) &&
          (!onlyFavorites || item.favorite) &&
          (!favoritesOnly ||
            matchesFavoriteWorkflowFilters(item, {
              priority: favoritePriority,
              workStatus: favoriteWorkStatus,
            })) &&
          (!minScore ||
            (breakdown.total !== null &&
              breakdown.total >= Number(minScore))) &&
          (!onlySuitable || breakdown.suitable) &&
          (!onlyPromising || priority.isPromising),
      )
      .sort((a, b) => {
        if (sort === "priority")
          return (
            compareProcurementPriority(a.priority, b.priority) ||
            (b.breakdown.total ?? -1) - (a.breakdown.total ?? -1) ||
            a.item.deadline.localeCompare(b.item.deadline)
          );
        if (sort === "budget-asc")
          return (
            budget(a.opp.budgetPrice ?? null, 1) -
              budget(b.opp.budgetPrice ?? null, 1) || 0
          );
        if (sort === "budget-desc") {
          const pa = a.opp.budgetPrice ?? null,
            pb = b.opp.budgetPrice ?? null;
          if (pa === null || pb === null)
            return (pa === null ? 1 : 0) - (pb === null ? 1 : 0);
          return pb - pa;
        }
        if (sort === "deadline-asc")
          return a.item.deadline.localeCompare(b.item.deadline);
        if (sort === "deadline-desc")
          return b.item.deadline.localeCompare(a.item.deadline);
        return (
          (b.breakdown.total ?? -1) - (a.breakdown.total ?? -1) ||
          a.item.deadline.localeCompare(b.item.deadline)
        );
      });
  }, [
    scored,
    query,
    minScore,
    onlySuitable,
    onlyPromising,
    sort,
    region,
    category,
    sourceFilter,
    publicationFrom,
    publicationTo,
    deadlineFrom,
    deadlineTo,
    verificationFilter,
    minBudget,
    maxBudget,
    onlyFavorites,
    favoritePriority,
    favoriteWorkStatus,
  ]);
  const strong = rows.filter(
    (r) => r.breakdown.suitable && (r.breakdown.total ?? 0) >= 70,
  ).length;
  const hasFilters = !!(
    query ||
    minScore ||
    onlySuitable ||
    onlyPromising ||
    region ||
    category ||
    sourceFilter ||
    publicationFrom ||
    publicationTo ||
    deadlineFrom ||
    deadlineTo ||
    verificationFilter ||
    minBudget ||
    maxBudget ||
    onlyFavorites
  );
  const change = (
    id: string,
    favorite: boolean,
    status: OpportunityStatus,
    metadata: Partial<
      Pick<
        ImportedProcurement,
        "favoritePriority" | "favoriteComment" | "favoriteWorkStatus"
      >
    > = {},
  ) =>
    updater.mutate(
      { id, data: { favorite, status, ...metadata } },
      {
        onSuccess: (updated) => {
          queryClient.setQueryData(
            getGetImportedProcurementsQueryKey(),
            (old: typeof list.data) =>
              old
                ? {
                    ...old,
                    opportunities: old.opportunities.map((record) =>
                      record.id === updated.id ? updated : record,
                    ),
                  }
                : old,
          );
          invalidate();
        },
      },
    );
  const selected = selectedId
    ? (scored.find((r) => r.item.id === selectedId) ?? null)
    : null;
  const base = import.meta.env.BASE_URL;
  const downloadTestCsv = async (
    filename:
      | typeof TEST_CSV_FILENAME
      | typeof FIVE_TEST_CSV_FILENAME = TEST_CSV_FILENAME,
  ) => {
    if (downloading) return;
    setDownloading(true);
    setDownloadError("");
    try {
      saveTestCsv(
        await fetchTestCsv(base, window.location.href, filename),
        filename,
      );
    } catch (error) {
      setDownloadError(
        error instanceof Error
          ? error.message
          : "Не удалось скачать CSV. Повторите попытку.",
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="page-enter real-page">
      {!favoritesOnly && (
        <>
          <div className="page-heading-row">
            <div>
              <div className="overline">
                <span className="overline-mark" /> СОБСТВЕННЫЕ ДАННЫЕ,
                ПРОЗРАЧНЫЙ БАЛЛ
              </div>
              <h1 className="page-title font-display">
                {importSection ? "Импорт закупок" : "Реальные закупки"}
                <span className="title-period">.</span>
              </h1>
              <p className="page-subtitle">
                Импортируйте CSV со ссылками на официальные источники — оценка
                считается по профилю компании.
              </p>
            </div>
            <div className="heading-stat">
              <div className="heading-stat-icon">
                <Database size={17} />
              </div>
              <div>
                <strong data-testid="count-real">{realCount}</strong>
                <span>реальных записей</span>
              </div>
            </div>
          </div>
          <div className="real-warn">
            <ShieldCheck size={16} className="shrink-0" />
            <span>
              Подлинность записей и ссылок автоматически не проверяется, сайты
              закупок не опрашиваются. Перед участием сверяйте данные с
              первоисточником.
            </span>
          </div>

          <div className="real-grid">
            <section className="real-card">
              <h2>Формат CSV</h2>
              <p className="text-xs text-muted-foreground">
                Расширенный формат реальных данных (12 столбцов):
              </p>
              <code>{CSV_REAL_HEADERS.join(" · ")}</code>
              <p className="text-xs text-muted-foreground">
                Валюта — {CSV_CURRENCIES.join(", ")}. Валютный бюджет требует
                проверки: пересчёт не выполняется. Дата получения CSV
                фиксируется сервером и не считается датой публикации.
              </p>
              <details>
                <summary>Где брать CSV и как импортировать</summary>
                <p>
                  Используйте разрешённую выгрузку площадки, заказчика или вашей
                  системы закупок. Приведите столбцы к формату выше, сохраните
                  исходный номер и полную HTTPS-ссылку на извещение. Не
                  заменяйте отсутствующие данные тестовыми. Выберите файл,
                  проверьте предпросмотр, оставьте тестовый режим выключенным
                  для собственных реальных данных и нажмите «Импортировать».
                  Категория нужна явно; цена и описание могут быть пустыми.
                </p>
                <p>
                  Проверка домена и формата номера не подтверждает существование
                  закупки. Текущий статус не запрашивается: «Статус не проверен»
                  остаётся даже после повторного импорта. Сверьте извещение
                  вручную по кнопке первоисточника.
                </p>
                <p>
                  У ЕИС есть официальные сервисы отдачи машиночитаемых данных и
                  регистрация/авторизация. Интеграция не подключена.{" "}
                  <a
                    href="https://zakupki.gov.ru/pmd/auth/welcome"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Официальная страница доступа ЕИС
                  </a>
                  . Наличие свободного CSV-экспорта ЕИС не предполагается.
                </p>
              </details>
              <p>
                UTF-8, до 1 МБ и 1000 строк, разделитель — запятая или точка с
                запятой. Прежний формат также поддерживается:
              </p>
              <p style={{ fontFamily: "var(--app-font-mono)" }}>
                {CSV_IMPORT_HEADERS.join(" · ")}
              </p>
              <ul>
                <li>
                  Столбец «категория» необязателен, только если ниже вы явно
                  выбираете категорию для всего файла. Категория не угадывается.
                </li>
                <li>
                  Старый CSV-формат также поддерживается. «Дата публикации»
                  необязательна и не подставляется, если её нет. В новом формате
                  укажите площадку.
                </li>
                <li>
                  Цена и описание могут быть пустыми; пустая цена показывается
                  как «Бюджет неизвестен» и не подставляется.
                </li>
                <li>
                  Цена — одна сумма без знака валюты: 900000 или 900000,25. В
                  прежних CSV валюта — RUB. Даты: ГГГГ-ММ-ДД или ДД.ММ.ГГГГ;
                  дедлайн не раньше публикации. Ссылка — полный HTTPS-адрес.
                </li>
                <li>
                  Пока вы не нажмёте «Импортировать», данные не сохраняются.
                </li>
                <li>
                  По источнику и номеру обновляются уже сохранённые закупки.
                  Избранное, статус и дата первого импорта сохраняются. Повторы
                  внутри файла пропускаются.
                </li>
                <li>
                  Любая ошибка в файле — ничего не сохраняется (всё или ничего).
                </li>
              </ul>
            </section>
            <section className="real-card">
              <h2>Импорт файла</h2>
              <div className="real-actions">
                <button
                  type="button"
                  className="button-secondary real-link"
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    void downloadTestCsv(FIVE_TEST_CSV_FILENAME);
                  }}
                  disabled={downloading}
                  aria-busy={downloading}
                  data-testid="csv-test-download"
                >
                  <Download size={13} /> Скачать тестовый CSV
                </button>
                <span className="text-xs text-muted-foreground">
                  5 вымышленных закупок — импортируйте только в тестовом режиме.
                </span>
              </div>
              <div className="real-actions">
                <button
                  type="button"
                  className="button-secondary real-link"
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    void downloadTestCsv();
                  }}
                  disabled={downloading}
                  aria-busy={downloading}
                  data-testid="csv-modern-test-download"
                >
                  <Download size={13} />
                  {downloading
                    ? "Скачиваем CSV…"
                    : "Скачать CSV нового формата — 3 тестовые закупки"}
                </button>
              </div>
              {downloadError && (
                <div
                  className="form-error"
                  role="alert"
                  data-testid="csv-download-error"
                >
                  {downloadError}
                </div>
              )}
              <div className="real-controls">
                <label>
                  <FileUp size={14} />
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={onFile}
                    disabled={importer.isPending || reading}
                    data-testid="csv-file"
                  />
                </label>
                <label>
                  Категория файла
                  <select
                    value={defaultIndustry}
                    disabled={importer.isPending || reading}
                    onChange={(e) => {
                      setDefaultIndustry(e.target.value);
                      resetReport();
                    }}
                    data-testid="csv-default-industry"
                  >
                    <option value="">Не выбрана (из столбца)</option>
                    {CSV_INDUSTRIES.map((x) => (
                      <option key={x} value={x}>
                        {x}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={isTest}
                    disabled={importer.isPending || reading}
                    onChange={(e) => {
                      setIsTest(e.target.checked);
                      resetReport();
                    }}
                    data-testid="csv-test-mode"
                  />
                  Тестовый режим (записи без реальных источников)
                </label>
              </div>
              {reading && <p role="status">Читаем файл…</p>}
              {fileError && (
                <div
                  className="form-error"
                  role="alert"
                  data-testid="csv-file-error"
                >
                  {fileError}
                </div>
              )}
              {file && <p data-testid="csv-file-name">Файл: {file.name}</p>}
              {preview && (
                <>
                  <div
                    className="real-summary"
                    data-testid="csv-preview-summary"
                  >
                    <span>строк: {preview.totalRows}</span>
                    <span>валидных строк: {preview.rows.length}</span>
                    <span>дубликатов в файле: {preview.duplicates}</span>
                    <span className={errors.length ? "bad" : ""}>
                      ошибок: {errors.length}
                    </span>
                  </div>
                  <p>
                    Дубликаты уже сохранённых записей дополнительно проверяются
                    сервером при импорте.
                  </p>
                  {preview.issues.length > 0 && (
                    <div className="real-issues" data-testid="csv-issues">
                      <table>
                        <thead>
                          <tr>
                            <th>СТРОКА</th>
                            <th>ПОЛЕ</th>
                            <th>ТИП</th>
                            <th>СООБЩЕНИЕ</th>
                          </tr>
                        </thead>
                        <tbody>
                          {preview.issues.map((i, n) => (
                            <tr key={n} data-testid={`csv-issue-${n}`}>
                              <td>{i.row > 0 ? i.row : "Файл"}</td>
                              <td>{i.field}</td>
                              <td>
                                {i.kind === "error"
                                  ? "Ошибка"
                                  : i.kind === "warning"
                                    ? "Предупреждение"
                                    : "Дубликат"}
                              </td>
                              <td>{i.message}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {errors.length > 0 && (
                    <div className="form-error" role="alert">
                      Исправьте ошибки в файле: пока они есть, закупки не
                      сохранятся. Ошибки можно отдельно записать в журнал.
                    </div>
                  )}
                  {errors.length > 0 && (
                    <button
                      type="button"
                      className="button-secondary"
                      disabled={importer.isPending}
                      data-testid="log-csv-errors"
                      onClick={submitImport}
                    >
                      Записать ошибки в журнал
                    </button>
                  )}
                  {preview.rows.length > 50 && (
                    <p>
                      В предпросмотре первые 50 записей из {preview.rows.length}
                      . Проверены все строки файла.
                    </p>
                  )}
                  {preview.rows.length > 0 && (
                    <div className="real-preview" data-testid="csv-preview">
                      <table>
                        <thead>
                          <tr>
                            <th>СТРОКА</th>
                            <th>НАЗВАНИЕ</th>
                            <th>ЗАКАЗЧИК</th>
                            <th>РЕГИОН</th>
                            <th>КАТЕГОРИЯ</th>
                            <th>ЦЕНА</th>
                            <th>ПУБЛИКАЦИЯ</th>
                            <th>ДЕДЛАЙН</th>
                            <th>НОМЕР</th>
                            <th>ПЛОЩАДКА / ССЫЛКА</th>
                          </tr>
                        </thead>
                        <tbody>
                          {preview.rows.slice(0, 50).map((r) => (
                            <tr key={r.row}>
                              <td>{r.row}</td>
                              <td>{r.title}</td>
                              <td>{r.buyer}</td>
                              <td>{r.region}</td>
                              <td>{r.industry}</td>
                              <td>{priceText(r.price, r.currency)}</td>
                              <td>{date(r.publicationDate)}</td>
                              <td>{date(r.deadline)}</td>
                              <td>{r.procurementNumber}</td>
                              <td>
                                {r.platform || "Не указана"} · {r.sourceUrl}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
              {preview && preview.rows.length > 0 && (
                <details data-testid="csv-source-preview">
                  <summary>
                    Проверка источников (не подтверждение подлинности)
                  </summary>
                  {preview.rows.slice(0, 50).map((r) => {
                    const check = inspectProcurementSource(
                      r.sourceUrl,
                      r.procurementNumber,
                    );
                    return (
                      <p key={r.row}>
                        Строка {r.row}: {check.domain} · Источник не проверен ·{" "}
                        {check.domainLabel} · {check.numberLabel} ·{" "}
                        {priceText(r.price, r.currency)} · Статус не проверен.
                        Дата получения будет записана при импорте.
                      </p>
                    );
                  })}
                </details>
              )}
              <div className="real-actions">
                <button
                  className="button-primary"
                  disabled={!canImport}
                  onClick={runImport}
                  data-testid="csv-import"
                >
                  {importer.isPending
                    ? "Импортируем…"
                    : isTest
                      ? "Импортировать как тестовые"
                      : "Импортировать"}
                </button>
                {!file && (
                  <span className="text-xs text-muted-foreground">
                    Сначала выберите файл
                  </span>
                )}
              </div>
              {importer.isError && (
                <div
                  className="form-error"
                  role="alert"
                  data-testid="csv-import-error"
                >
                  {importer.error instanceof Error
                    ? importer.error.message
                    : "Импорт не выполнен."}{" "}
                  <button className="reset-filter" onClick={runImport}>
                    Повторить
                  </button>
                </div>
              )}
              {result && (
                <div
                  className={
                    result.issues.some((i) => i.kind === "error")
                      ? "form-error"
                      : "real-ok"
                  }
                  role="status"
                  data-testid="csv-import-result"
                >
                  Импортировано: {result.imported}; обновлено: {result.updated};
                  повторов внутри файла пропущено: {result.duplicates}; всего
                  строк: {result.totalRows}.
                  {result.issues.some((i) => i.kind === "error") &&
                    " Файл содержит ошибки, данные не сохранены."}
                </div>
              )}
              {result && (
                <button
                  type="button"
                  className="button-secondary"
                  data-testid="export-import-report"
                  onClick={() =>
                    saveCsv(
                      "dealpilot-import-report.csv",
                      [
                        "файл",
                        "добавлено",
                        "обновлено",
                        "дубликатов",
                        "всего строк",
                        "строка",
                        "поле",
                        "тип",
                        "сообщение",
                      ],
                      (result.issues.length
                        ? result.issues
                        : [
                            {
                              row: 0,
                              field: "",
                              kind: "",
                              message: "Без ошибок; текущий статус не проверен",
                            },
                          ]
                      ).map((issue) => [
                        file?.name,
                        result.imported,
                        result.updated,
                        result.duplicates,
                        result.totalRows,
                        issue.row,
                        issue.field,
                        issue.kind,
                        issue.message,
                      ]),
                    )
                  }
                >
                  Скачать результат импорта CSV
                </button>
              )}
              {result && result.issues.length > 0 && (
                <div className="real-issues" data-testid="csv-server-issues">
                  <table>
                    <thead>
                      <tr>
                        <th>СТРОКА</th>
                        <th>ПОЛЕ</th>
                        <th>СООБЩЕНИЕ СЕРВЕРА</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.issues.map((issue, index) => (
                        <tr key={index}>
                          <td>{issue.row || "Файл"}</td>
                          <td>{issue.field}</td>
                          <td>{issue.message}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
          <ImportHistory />
        </>
      )}

      <section className="opportunity-panel">
        <div className="panel-heading">
          <div>
            <div className="panel-title-line">
              <h2>
                {favoritesOnly
                  ? "Избранное из CSV"
                  : mode === "real"
                    ? "Импортированные закупки"
                    : "Тестовые записи"}
              </h2>
              <span className="count-chip" data-testid="count-visible">
                {rows.length}
              </span>
            </div>
            <p>
              {mode === "real"
                ? `Реальных: ${realCount}. Тестовые (${testCount}) не входят в эту статистику.`
                : `Тестовые записи: ${testCount}. Они отделены от реальных и не имеют источников.`}{" "}
              Высоких совпадений: {strong}.
            </p>
          </div>
          <label className="real-sort">
            <span className="sr-only">Режим данных</span>
            <select
              value={mode}
              onChange={(e) => {
                setMode(e.target.value as "real" | "test");
                setSelectedId(null);
              }}
              data-testid="csv-data-mode"
            >
              <option value="real">Реальные ({realCount})</option>
              <option value="test">Тестовые ({testCount})</option>
            </select>
          </label>
        </div>
        <div className="filter-bar">
          <label className="real-sort">
            <span className="sr-only">Источник</span>
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              data-testid="imported-source"
            >
              <option value="">Все источники</option>
              {[...new Set(scored.map((r) => r.item.sourceCheck.domain))]
                .sort()
                .map((domain) => (
                  <option key={domain}>{domain}</option>
                ))}
            </select>
          </label>
          <label className="real-sort">
            Публикация с{" "}
            <input
              type="date"
              value={publicationFrom}
              onChange={(e) => setPublicationFrom(e.target.value)}
              data-testid="publication-from"
            />
          </label>
          <label className="real-sort">
            по{" "}
            <input
              type="date"
              aria-label="Дата публикации до"
              value={publicationTo}
              onChange={(e) => setPublicationTo(e.target.value)}
              data-testid="publication-to"
            />
          </label>
          <label className="real-sort">
            Дедлайн с{" "}
            <input
              type="date"
              value={deadlineFrom}
              onChange={(e) => setDeadlineFrom(e.target.value)}
              data-testid="deadline-from"
            />
          </label>
          <label className="real-sort">
            по{" "}
            <input
              type="date"
              aria-label="Дедлайн до"
              value={deadlineTo}
              onChange={(e) => setDeadlineTo(e.target.value)}
              data-testid="deadline-to"
            />
          </label>
          <label className="real-sort">
            <span className="sr-only">Статус проверки</span>
            <select
              value={verificationFilter}
              onChange={(e) => setVerificationFilter(e.target.value)}
              data-testid="verification-filter"
            >
              <option value="">Все статусы проверки</option>
              <option value="unverified">Статус не проверен</option>
              <option value="verified">
                Подтверждён первоисточником (пока нет)
              </option>
            </select>
          </label>
          <label className="search-field">
            <Search size={16} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск по названию, заказчику, номеру…"
              data-testid="imported-search"
            />
          </label>
          <label className="minimum-score">
            <span>Балл от</span>
            <input
              type="number"
              min="0"
              max="100"
              value={minScore}
              onChange={(e) => setMinScore(e.target.value)}
              aria-label="Минимальный балл"
              placeholder="0"
              data-testid="imported-min-score"
            />
            <b>%</b>
          </label>
          <label className="suitable-filter">
            <input
              type="checkbox"
              checked={onlySuitable}
              onChange={(e) => setOnlySuitable(e.target.checked)}
              data-testid="imported-only-suitable"
            />
            <span>Только подходящие</span>
          </label>
          <label className="suitable-filter">
            <input
              type="checkbox"
              checked={onlyPromising}
              onChange={(e) => setOnlyPromising(e.target.checked)}
              data-testid="imported-only-promising"
            />
            <span>Наиболее перспективные</span>
          </label>
          <label className="real-sort">
            <span className="sr-only">Регион</span>
            <select
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              data-testid="imported-region"
            >
              <option value="">Все регионы</option>
              {[...new Set(scored.map((r) => r.item.region))]
                .sort()
                .map((r) => (
                  <option key={r}>{r}</option>
                ))}
            </select>
          </label>
          <label className="real-sort">
            <span className="sr-only">Категория</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              data-testid="imported-category"
            >
              <option value="">Все категории</option>
              {CSV_INDUSTRIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="budget-filter">
            <span className="budget-prefix">Бюджет от</span>
            <input
              type="number"
              min="0"
              value={minBudget}
              onChange={(e) => setMinBudget(e.target.value)}
              aria-label="Минимальный бюджет"
              data-testid="imported-min-budget"
            />
            <span className="budget-prefix">₽</span>
          </label>
          <label className="budget-filter">
            <span className="budget-prefix">до</span>
            <input
              type="number"
              min="0"
              value={maxBudget}
              onChange={(e) => setMaxBudget(e.target.value)}
              aria-label="Максимальный бюджет"
              data-testid="imported-max-budget"
            />
            <span className="budget-prefix">₽</span>
          </label>
          {!favoritesOnly && (
            <label className="suitable-filter">
              <input
                type="checkbox"
                checked={onlyFavorites}
                onChange={(e) => setOnlyFavorites(e.target.checked)}
                data-testid="imported-only-favorites"
              />
              <span>Избранное</span>
            </label>
          )}
          <label className="real-sort">
            <span className="text-xs text-muted-foreground">Сортировка</span>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
              data-testid="csv-sort"
            >
              <option value="score">Соответствие: по убыванию</option>
              <option value="priority">Рейтинг: по убыванию</option>
              <option value="budget-asc">Бюджет: по возрастанию</option>
              <option value="budget-desc">Бюджет: по убыванию</option>
              <option value="deadline-asc">Срок: по возрастанию</option>
              <option value="deadline-desc">Срок: по убыванию</option>
            </select>
          </label>
          {favoritesOnly && (
            <>
              <label className="real-sort">
                <span className="sr-only">Приоритет избранного</span>
                <select
                  value={favoritePriority}
                  onChange={(e) =>
                    setFavoritePriority(e.target.value as FavoritePriority | "")
                  }
                  data-testid="imported-favorite-priority-filter"
                >
                  <option value="">Все приоритеты</option>
                  {favoritePriorities.map((priority) => (
                    <option key={priority} value={priority}>
                      {priority}
                    </option>
                  ))}
                </select>
              </label>
              <label className="real-sort">
                <span className="sr-only">Статус работы избранного</span>
                <select
                  value={favoriteWorkStatus}
                  onChange={(e) =>
                    setFavoriteWorkStatus(e.target.value as FavoriteWorkStatus | "")
                  }
                  data-testid="imported-favorite-work-status-filter"
                >
                  <option value="">Все статусы работы</option>
                  {favoriteWorkStatuses.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          {hasFilters && (
            <button
              className="reset-filter"
              onClick={() => {
                setQuery("");
                setMinScore("");
                setOnlySuitable(false);
                setOnlyPromising(false);
                setRegion("");
                setCategory("");
                setSourceFilter("");
                setPublicationFrom("");
                setPublicationTo("");
                setDeadlineFrom("");
                setDeadlineTo("");
                setVerificationFilter("");
                setMinBudget("");
                setMaxBudget("");
                setOnlyFavorites(false);
                setFavoritePriority("");
                setFavoriteWorkStatus("");
              }}
            >
              <FilterX size={14} />
              <span>Сбросить</span>
            </button>
          )}
          <button
            type="button"
            className="button-secondary"
            disabled={!rows.length}
            data-testid="export-imported"
            onClick={() =>
              saveCsv(
                `dealpilot-${mode}-results.csv`,
                [
                  ...CSV_REAL_HEADERS,
                  "домен источника",
                  "статус проверки",
                  "дата первого импорта",
                  "дата последнего получения CSV",
                  "тип данных",
                  "избранное",
                  "пользовательский статус",
                  "соответствие",
                  "проверка источника",
                ],
                rows.map(({ item, breakdown }) => [
                  item.procurementNumber,
                  item.title,
                  item.buyer,
                  item.region,
                  item.price,
                  item.currency,
                  item.publicationDate,
                  item.deadline,
                  item.industry,
                  item.description,
                  item.platform,
                  item.sourceUrl,
                  item.sourceCheck.domain,
                  "Статус не проверен",
                  item.importedAt,
                  item.receivedAt,
                  item.isTest ? "ТЕСТ" : "Импорт пользователя",
                  item.favorite ? "Да" : "Нет",
                  item.status,
                  breakdown.total ?? "Не подходит",
                  "Источник не проверен",
                ]),
              )
            }
          >
            Экспорт результатов CSV
          </button>
        </div>
        {updater.isError && (
          <div className="form-error state-error" role="alert">
            {updater.error instanceof Error
              ? updater.error.message
              : "Не удалось сохранить изменения."}
          </div>
        )}
        {list.isLoading ? (
          <div style={{ padding: 20 }} role="status" aria-label="Загрузка">
            <div className="skeleton-line" />
            <div className="skeleton-card" style={{ marginTop: 12 }} />
          </div>
        ) : list.isError ? (
          <div className="empty-state">
            <strong>Не удалось загрузить записи</strong>
            <p>Проверьте соединение и повторите.</p>
            <button
              className="button-secondary"
              onClick={() => void list.refetch()}
              data-testid="button-retry-imported"
            >
              Повторить
            </button>
          </div>
        ) : (
          <div
            className="table-scroll"
            tabIndex={0}
            role="region"
            aria-label="Таблица закупок с горизонтальной прокруткой"
          >
            <table className="opportunity-table">
              <thead>
                <tr>
                  <th className="score-col">СООТВЕТСТВИЕ</th>
                  <th>ПРИОРИТЕТ</th>
                  <th>ЗАКУПКА</th>
                  <th>ЗАКАЗЧИК</th>
                  <th>ОТРАСЛЬ / РЕГИОН</th>
                  <th>БЮДЖЕТ</th>
                  <th>СРОК</th>
                  <th>{favoritesOnly ? "СТАТУС ЗАКУПКИ" : "СТАТУС"}</th>
                  <th>ИСТОЧНИК</th>
                  <th aria-label="Действия" />
                </tr>
              </thead>
              <tbody>
                {rows.map(({ item, opp, breakdown, priority }) => (
                  <tr
                    key={item.id}
                    className="opportunity-row"
                    tabIndex={0}
                    onClick={() => setSelectedId(item.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && e.target === e.currentTarget)
                        setSelectedId(item.id);
                    }}
                    data-testid={`imported-row-${item.id}`}
                  >
                    <td className="score-col">
                      <ScorePill
                        score={breakdown.total}
                        reason={breakdown.criteria
                          .map((c) => `${c.label}: ${c.explanation}`)
                          .join("\n")}
                      />
                    </td>
                    <td>
                      <ProcurementPriorityBadge
                        priority={priority}
                        testId={`imported-priority-${item.id}`}
                      />
                    </td>
                    <td>
                      <div className="opp-title-cell">
                        <strong>
                          {item.title}
                          {item.isTest && (
                            <span className="test-badge">ТЕСТ</span>
                          )}
                        </strong>
                        <span>
                          № {item.procurementNumber} · опубликовано{" "}
                          {date(item.publicationDate)}
                        </span>
                        {favoritesOnly && (
                          <FavoriteWorkflowEditor
                            id={item.id}
                            title={item.title}
                            favoritePriority={item.favoritePriority}
                            favoriteWorkStatus={item.favoriteWorkStatus}
                            favoriteComment={item.favoriteComment}
                            pending={updater.isPending}
                            onPriorityChange={(value) =>
                              change(item.id, item.favorite, item.status, {
                                favoritePriority: value,
                              })
                            }
                            onWorkStatusChange={(value) =>
                              change(item.id, item.favorite, item.status, {
                                favoriteWorkStatus: value,
                              })
                            }
                            onCommentSave={(value) =>
                              change(item.id, item.favorite, item.status, {
                                favoriteComment: value,
                              })
                            }
                          />
                        )}
                      </div>
                    </td>
                    <td className="buyer-cell">{item.buyer}</td>
                    <td>
                      <div className="industry-region">
                        <span>{item.industry}</span>
                        <small>
                          <MapPin size={11} />
                          {item.region}
                        </small>
                      </div>
                    </td>
                    <td
                      className="budget-cell"
                      title={breakdown.budget.explanation}
                    >
                      {item.currency === "RUB" ? (
                        <BudgetAmount opportunity={opp} />
                      ) : (
                        <>
                          <strong>
                            {priceText(item.price, item.currency)}
                          </strong>
                          <span className="budget-assessment">
                            Рублёвый бюджет требует проверки
                          </span>
                        </>
                      )}
                      {breakdown.budget.status !== "unknown" && (
                        <span
                          className={`budget-assessment budget-${breakdown.budget.status}`}
                        >
                          {breakdown.budget.label}
                        </span>
                      )}
                    </td>
                    <td className="deadline-cell">
                      <CalendarDays size={13} />
                      {date(item.deadline)}
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <select
                        className="row-status-select"
                        value={item.status}
                        aria-label={`Статус закупки: ${item.title}`}
                        onChange={(e) =>
                          change(
                            item.id,
                            item.favorite,
                            e.target.value as OpportunityStatus,
                          )
                        }
                        disabled={updater.isPending}
                        data-testid={`imported-status-${item.id}`}
                      >
                        {statuses.map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                      <small>Статус не проверен</small>
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <small>Площадка: {item.platform || "Не указана"}</small>
                      <small>{item.sourceCheck.domain}</small>
                      <small
                        data-testid={`source-verification-${item.id}`}
                        title="HTTPS, домен и формат номера не подтверждают подлинность записи. Сверьте данные с первоисточником."
                      >
                        Источник не проверен
                      </small>
                      <SourceAction item={item} />
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div className="row-actions">
                        <button
                          className={`row-favorite ${item.favorite ? "is-favorite" : ""}`}
                          aria-pressed={item.favorite}
                          aria-label={
                            item.favorite
                              ? "Убрать из избранного"
                              : "Добавить в избранное"
                          }
                          onClick={() =>
                            change(item.id, !item.favorite, item.status)
                          }
                          disabled={updater.isPending}
                          data-testid={`imported-favorite-${item.id}`}
                        >
                          <Heart
                            size={15}
                            fill={item.favorite ? "currentColor" : "none"}
                          />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={10}>
                      <div className="empty-state">
                        <div className="empty-icon">
                          <Building2 size={19} />
                        </div>
                        <strong>
                          {hasFilters
                            ? "Ничего не подошло под фильтры"
                            : mode === "real"
                              ? "Реальные закупки ещё не импортированы"
                              : "Тестовых записей нет"}
                        </strong>
                        <p>
                          {hasFilters
                            ? "Измените условия поиска."
                            : "Загрузите CSV выше. До импорта данные нигде не сохраняются."}
                        </p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <div className="table-footer">
          <span>
            Показано {rows.length} из {scored.length}. Таблицу можно
            прокручивать по горизонтали. Неизвестный бюджет — цена не указана.
          </span>
          <span>
            <span className="footer-dot" /> Оценка рассчитывается на устройстве
          </span>
        </div>
      </section>

      {selected && (
        <OpportunityDetails
          opportunity={selected.opp}
          profile={profile}
          priority={selected.priority}
          state={{
            opportunityId: selected.opp.id,
            favorite: selected.item.favorite,
            status: selected.item.status,
            favoritePriority: selected.item.favoritePriority,
            favoriteComment: selected.item.favoriteComment,
            favoriteWorkStatus: selected.item.favoriteWorkStatus,
            updatedAt: "",
          }}
          onClose={() => setSelectedId(null)}
          onChangeState={(_id, s) =>
            change(selected.item.id, s.favorite, s.status)
          }
          statePending={updater.isPending}
          riskContext={{
            kind: selected.item.isTest ? "test-import" : "user-import",
            sourceUrl: selected.item.sourceUrl,
            receivedAt: selected.item.receivedAt,
            sourceVerified: false,
            statusVerified: false,
          }}
          dataNotice={
            selected.item.isTest
              ? {
                  title: "Тестовая запись — вымышленные данные",
                  footnote:
                    "Тестовая запись не является реальной закупкой и не входит в реальную статистику.",
                }
              : {
                  title: "Импортировано из вашего CSV",
                  footnote:
                    "Подлинность записи и ссылки автоматически не проверялась. Сверьте данные с первоисточником.",
                }
          }
          metadata={
            <div className="real-meta" data-testid="imported-metadata">
              <strong>Источник не проверен</strong>
              <strong>Статус не проверен</strong>
              <span>
                «{selected.item.status}» — ваш рабочий статус, не статус
                извещения.
              </span>
              <span>
                Дата публикации: {date(selected.item.publicationDate)}
              </span>
              <span>Номер закупки: {selected.item.procurementNumber}</span>
              <span>{selected.item.sourceCheck.numberLabel}</span>
              <span>
                НМЦК: {priceText(selected.item.price, selected.item.currency)}
              </span>
              {selected.item.currency !== "RUB" && (
                <span>
                  Без проверенного курса сравнение с рублёвым бюджетом
                  невозможно.
                </span>
              )}
              <span>Площадка: {selected.item.platform || "Не указана"}</span>
              <span>
                Домен: {selected.item.sourceCheck.domain} ·{" "}
                {selected.item.sourceCheck.domainLabel}
              </span>
              <span>Источник: {selected.item.sourceUrl}</span>
              <span>
                Дата первого импорта:{" "}
                {new Date(selected.item.importedAt).toLocaleString("ru-RU")}
              </span>
              <span>
                Последнее получение CSV:{" "}
                {selected.item.receivedAt
                  ? new Date(selected.item.receivedAt).toLocaleString("ru-RU")
                  : "Не указано (запись до добавления журнала)"}
              </span>
<button
  type="button"
  onClick={async () => {
    try {
      const response = await apiFetch(
        "/api/dealpilot/procurements/quality",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            title: selected.item.title,
            buyer: selected.item.buyer,
            price: selected.item.price,
            deadline: selected.item.deadline,
            sourceUrl: selected.item.sourceUrl,
          }),
        }
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const result = await response.json();

      alert(
        `Качество данных: ${result.score}/100\n` +
        (result.issues.join("\n") || "Все поля заполнены")
      );
    } catch {
      alert("Не удалось проверить качество данных");
    }
  }}
>
  Проверить качество данных
</button>              <SourceAction item={selected.item} />
            </div>
          }
          procurement={{
            source: "imported",
            id: selected.item.id,
            procurementNumber: selected.item.procurementNumber,
            amount: selected.item.price,
            currency: selected.item.currency,
            sourceUrl: selected.item.sourceUrl,
          }}
        />
      )}
    </div>
  );
}
