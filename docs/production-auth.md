# Авторизация опубликованного DealPilot

Адреса: frontend `https://dealpilot.dlstudioo.workers.dev`, API `https://dealpilot-ai-lelz.onrender.com`.

## Воспроизведённая ошибка кода

В предыдущей версии незаданный или пустой `FRONTEND_ORIGINS` создавал пустой allowlist. Локальный API с рабочей PostgreSQL возвращал `200 {"status":"ok"}` без Origin, но с `Origin: https://dealpilot.dlstudioo.workers.dev` — **403 без Access-Control-Allow-Origin**. Браузер скрывал ответ из-за CORS. Индикатор трактовал это как недоступность/пробуждение сервера, а форма запрещала вход и регистрацию до успешного health-check. Завершающий `/` в переменной также приводил к ошибке запуска вместо безопасной нормализации корня URL.

Исправление задаёт точный опубликованный Origin в Render YAML и использует его при пустой переменной. Непустой `FRONTEND_ORIGINS` остаётся явным переопределением; wildcard и чужие tenants не разрешены. Форма больше не зависит от успешного health-check. Таблицы/подключение БД проверяются отдельно, старый backend без bearer-сессии не создаёт мнимый вход.

Это подтверждённое воспроизведение ошибки **кода**. Фактическое содержимое production `FRONTEND_ORIGINS`, загруженного `/config.js`, логи Render и причина сбоя именно опубликованного экземпляра на момент подготовки PR не прочитаны: Cloud-среда отклоняет CONNECT к обоим доменам своим сетевым фильтром. Снятый HTTP 403 принадлежит proxy среды, а не Render. Запрос изменения доступа не применился (`The confirmation did not complete. No settings changed`). Утверждать, что PostgreSQL production работает или что опубликованный вход уже исправлен, на этих данных нельзя.

## Обновление существующего сервиса

1. Обновить код существующего Render Web Service из этого PR. Сохранить Free, текущие `DATABASE_URL` и `SESSION_SECRET`; не создавать Blueprint, сервис или базу.
2. Проверить Environment: `FRONTEND_ORIGINS=https://dealpilot.dlstudioo.workers.dev`, `SERVE_FRONTEND=false`, `NODE_ENV=production`.
3. Build: `corepack enable && pnpm install --frozen-lockfile --prod=false && pnpm build:backend`. Start: `pnpm db:migrate && pnpm start`. Health path: `/api/healthz`. Новых SQL-миграций в этом PR нет.
4. Дождаться успешного deploy. Если health без Origin даёт 503, проверить Render logs и существующую PostgreSQL: доступность, срок Free и привязку текущего `DATABASE_URL`. Не публиковать URL/пароли в issues или PR; не заменять БД новым экземпляром.
5. Для новых сообщений диагностики обновить assets **существующего** Worker из собранного ZIP. `config.js` должен указывать на API выше. Серверный CORS совместим и с ранее собранным frontend.

Изменение репозитория/YAML не доказывает применение Environment или deploy в личном аккаунте. Нужен доступ к существующему сервису через подключение Render или его панель. Секреты в чат не нужны.

## Реальные HTTP и браузер

```sh
pnpm test:production:check
pnpm test:production
```

Первая команда выполняет только публичные запросы. Ожидается:

| Запрос                                                    | Результат                                                    |
| --------------------------------------------------------- | ------------------------------------------------------------ |
| Frontend `/`                                              | 200 HTML, CSP разрешает API                                  |
| Frontend `/config.js`                                     | 200, `apiBaseUrl` точно равен API                            |
| API `/api/healthz` без Origin                             | 200, `status=ok`, `auth=bearer-v1`                           |
| API `/api/healthz` с Origin frontend                      | 200, `Access-Control-Allow-Origin` точно равен frontend      |
| OPTIONS `/api/auth/register` с Origin и JSON/auth headers | 204, разрешены Content-Type, Authorization, X-DealPilot-Auth |
| GET `/api/auth/me` без сессии, с Origin                   | 401 с тем же CORS-заголовком                                 |
| OPTIONS от другого workers.dev tenant                     | 403, без разрешающего CORS-заголовка                         |

Вторая команда создаёт один синтетический аккаунт и проверяет UI опубликованного сайта без подмены HTTP. Она проверяет bearer `/auth/me`, сохранение после reload, выход, повторный вход на экране 390 px и отсутствие `dp_account` cookie. Пароль/токен не выводятся, трассы не сохраняются. После проверки сессия закрывается; тестовый аккаунт остаётся, удаления production-данных нет. Обычный CI эту команду не выполняет.

Для Cloudflare → Render используются `X-DealPilot-Auth: bearer`, `Authorization: Bearer …` и `credentials: omit`: сторонние cookies и SameSite=None для этой схемы не требуются. Same-origin HttpOnly/Secure/SameSite=Lax cookie-клиент поддерживается. Если backend возвращает аккаунт без токена, раздельный frontend сообщает, что сервер нужно обновить.

При 503 с `DATABASE_UNAVAILABLE` доступ к API есть, но не проходит запрос к PostgreSQL. `AUTH_SCHEMA_UNAVAILABLE` означает отсутствие ожидаемых таблиц/колонок. HTML вместо JSON указывает на неверный API/config или загрузчик Render (для Render показывается пробуждение). Отсутствие ответа из браузера само по себе не различает CORS, DNS и сбой сети: сравните прямой health с запросом, содержащим Origin, и проверьте preflight.
