# Frontend в Cloudflare Workers Static Assets, API в Render

Frontend — самостоятельная статическая сборка React/Vite. Он открывает форму входа и оболочку сразу, не перенаправляя посетителя на Render. API остаётся на `https://dealpilot-ai-lelz.onrender.com`; данные и сессии хранятся в существующей PostgreSQL. Холодный старт API влияет на загрузку данных, а не на загрузку HTML/CSS/JS сайта.

## Готовый ZIP для телефона

Файл: `deliverables/DealPilot-5.0-Cloudflare-frontend.zip`. В корне архива находятся `index.html`, `config.js`, `_headers`, страницы разделов, `assets/` и `csv/`. Он уже собран; Node.js, npm, Wrangler и терминал на телефоне не нужны. В ZIP нет исходников backend, базы, паролей, ключей, `.env` или `node_modules`.

1. Сохраните ZIP из чата в «Файлы» / «Загрузки» телефона. Не загружайте исходный архив проекта вместо него.
2. В Cloudflare откройте **Workers & Pages → Create application → Upload static files / Drag and drop**. Выберите ZIP через системный выбор файлов, задайте имя и разверните статические assets на **Workers Free**. Если интерфейс предлагает выбор тарифа, оставьте Free. Альтернативный официальный загрузчик — [Cloudflare Drop](https://developers.cloudflare.com/changelog/post/2026-07-08-cloudflare-drag-and-drop/): для постоянного сайта нужно выбрать Claim и привязать его к своему аккаунту; непривязанный preview временный.
3. Действующий frontend: `https://dealpilot.dlstudioo.workers.dev`. Именно этот точный Origin задан в конфигурации backend; общего wildcard CORS нет. При обновлении используйте существующий Worker, не создавайте новый.
4. Обновите **существующий** Web Service `dealpilot-ai-lelz` в Render кодом этого PR и настройте переменные из следующего раздела. Не создавайте новую базу или новый Blueprint ради этого обновления.
5. Откройте frontend и нажмите «Повторить подключение». После зелёного индикатора войдите существующим email/паролем. На мобильном при необходимости включите в браузере вид сайта «Для компьютера», чтобы открыть панель Cloudflare; сам DealPilot адаптирован к мобильному экрану.

Сборка поддерживает прямые ссылки `/board`, `/assistant`, `/finances`, `/profile` и остальные существующие разделы: для dashboard upload добавлены HTML aliases. Не требуется писать Worker-функцию, проксировать HTML через Render или покупать домен. [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/) обслуживает файлы на Cloudflare; [HTML handling](https://developers.cloudflare.com/workers/static-assets/routing/advanced/html-handling/) сопоставляет `/board` с `board.html`.

## Обновление существующего backend без переноса БД

Сначала слейте PR и обновите существующий Render Web Service из этого репозитория. Сохраните текущие `DATABASE_URL`, `SESSION_SECRET` и остальные секреты. **Не удаляйте БД, не меняйте connection string и не создавайте новый экземпляр PostgreSQL.** Схема БД и SQL-миграции в этой правке не меняются.

В Render Settings / Environment:

| Параметр           | Значение                                                                               |
| ------------------ | -------------------------------------------------------------------------------------- |
| Build Command      | `corepack enable && pnpm install --frozen-lockfile --prod=false && pnpm build:backend` |
| Start Command      | `pnpm db:migrate && pnpm start`                                                        |
| Health Check Path  | `/api/healthz`                                                                         |
| `NODE_ENV`         | `production`                                                                           |
| `SERVE_FRONTEND`   | `false`                                                                                |
| `FRONTEND_ORIGINS` | `https://dealpilot.dlstudioo.workers.dev`                                              |

Для нескольких своих доменов перечислите их через запятую. Не указывайте `*`, `*.workers.dev`, `*.pages.dev` или чужие сайты. Незаданная/пустая переменная использует только действующий `https://dealpilot.dlstudioo.workers.dev`; непустой список заменяет это значение. Один завершающий `/` у корня принимается и нормализуется, пути и секреты в URL отклоняются. Для уже работающего сервиса проверьте фактическое значение в Render Environment: изменение файла YAML само по себе не подтверждает обновление настроек сервиса.

`render.yaml` сохраняет бесплатные планы и существующую ссылку на БД. Для уже работающего экземпляра используйте обновление Web Service; этот файл не является командой миграции существующих ресурсов. Эта задача не создаёт и не изменяет ресурсы в аккаунтах Render/Cloudflare.

`SERVE_FRONTEND=false` отключает раздачу сайта с Render; корень backend возвращает сведения об API. Для прежнего монолитного локального запуска оставьте переменную незаданной и выполните обычный `pnpm build`.

## API, CORS и авторизация

Все запросы, включая сгенерированный API-клиент, AI Copilot и дополнительные действия, идут через единый transport. `config.js` содержит только публичный адрес API. CSV и PDF-библиотеки/шрифты загружаются со статического frontend; PDF формируется в браузере. Inter и IBM Plex Mono включены локально, поэтому загрузка дизайна не зависит от Google Fonts.

Backend разрешает CORS только для точных `FRONTEND_ORIGINS`, отвечает на OPTIONS и проверяет Origin у запросов записи. Заголовки Authorization, Content-Type и X-DealPilot-Auth разрешены только на доверенных origins. Недоверенные origins получают 403; credentials с wildcard не используются.

Отдельный frontend запрашивает токенную сессию через `X-DealPilot-Auth: bearer`. Backend выдаёт случайный токен существующей серверной сессии; последующие запросы несут `Authorization: Bearer …` с `credentials: omit`. Поэтому вход не зависит от сторонних cookies и их блокировки на телефоне. Пароли, аккаунты, семидневный срок, отзыв при выходе и изоляция данных используют прежние таблицы. Cookie-авторизация для прежнего same-origin клиента остаётся доступна.

Токен хранится в памяти и `sessionStorage` текущей вкладки, отдельно для адреса API. Перезагрузка страницы сохраняет вход; после закрытия вкладки потребуется войти заново. Выход удаляет локальную сессию и отзывает её в БД. Токен не включается в URL, ZIP, логи приложения или конфигурацию. Как и любой доступный JavaScript токен, он требует защиты от XSS: ZIP включает CSP с `script-src 'self'`, внешних скриптов нет. Секреты API остаются исключительно на backend.

## Индикатор соединения

Внутри сайта показываются подключение, пробуждение сервера, отсутствие интернета и успешное соединение. Проверка health имеет ограниченное время и автоматически повторяется с паузами; при скрытой вкладке опрос останавливается. Ответ Render с HTML загрузчика не принимается за JSON API. Ошибки PostgreSQL, таблиц авторизации и HTML вместо API показываются отдельно; в «Диагностика подключения» видны публичные адреса и подсказка. CORS и сетевой сбой браузер сообщает одинаково, поэтому при отсутствии ответа точная причина не выдумывается.

Регистрацию/вход можно отправить до успешного health-check: отдельный индикатор больше не блокирует форму (кроме offline и уже выполняющегося запроса). Рабочие данные по-прежнему нельзя изменять до загрузки рабочего пространства. После подключения активные запросы обновляются. Старый backend, который не выдаёт bearer-токен раздельному frontend, показывает понятную ошибку вместо мнимого входа.

`GET /api/healthz` проверяет подключение и колонки существующих таблиц аккаунтов/сессий запросом с `LIMIT 0`, без чтения записей. Успех: `{"status":"ok","service":"dealpilot-api","auth":"bearer-v1"}`. Ошибка: HTTP 503 с `DATABASE_UNAVAILABLE` или `AUTH_SCHEMA_UNAVAILABLE`. Пароли, строки подключения и тексты ошибок PostgreSQL не выдаются и не записываются в журнал.

## Сборка и проверки

```sh
pnpm install --frozen-lockfile
pnpm build:backend
pnpm package:frontend
# Только отдельная тестовая PostgreSQL:
pnpm db:migrate
pnpm test
pnpm exec playwright install --with-deps chromium
pnpm test:acceptance
```

`package:frontend` создаёт готовый ZIP для телефона и папку `deliverables/cloudflare-public`. Для другого API при сборке можно задать `FRONTEND_API_URL=https://your-api.example`; в готовом ZIP по умолчанию уже указан `https://dealpilot-ai-lelz.onrender.com`.

Необязательный CLI-путь: после сборки `pnpm exec wrangler dev --local` для проверки; `wrangler.jsonc` задаёт static-only assets и SPA fallback. В этой задаче команды deploy/upload в Cloudflare не выполняются. CI проверяет тот же локальный runtime Workers без ключа Cloudflare и публикует ZIP как артефакт.

Тесты покрывают точный CORS allowlist, preflight, старые cookies и новые bearer-сессии, их отзыв/истечение; desktop/mobile вход между разными сайтами, сохранение профиля, канбан, AI, PDF и показ интерфейса при HTML-загрузчике недоступного backend. Обычная локальная/CI-проверка не обращается к production.

Отдельная проверка опубликованных адресов: `pnpm test:production:check` выполняет только чтение (HTML, config.js, CSP, health с/без Origin, OPTIONS, анонимный /auth/me). `pnpm test:production` после этих проверок открывает настоящий опубликованный frontend в Chromium, создаёт **один** явно тестовый аккаунт `deployment-smoke-…@example.test`, проверяет регистрацию, /auth/me, перезагрузку, выход и вход на экране 390 px, затем выходит. Тестовый аккаунт остаётся в существующей БД; данные других пользователей не меняются. Трассы и скриншоты с запросами авторизации отключены, пароли/токены не печатаются. Запускайте эту команду только когда разрешена проверка регистрации в production. Нужен сетевой доступ к обоим доменам и установленный Chromium (`pnpm exec playwright install chromium` или `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`). Подробнее: [диагностика опубликованной авторизации](production-auth.md).

## Бесплатные ресурсы

Worker состоит только из статических assets, без Worker API-функций, D1, KV, R2 и платных bindings. Платные услуги, домены и тарифы не включаются. [Запросы к Workers Static Assets бесплатны](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/). Render остаётся на Free с его сном и квотами; срок действия бесплатной PostgreSQL не меняется. Внешний OpenAI API не подключается автоматически и не входит в бесплатный хостинг.
