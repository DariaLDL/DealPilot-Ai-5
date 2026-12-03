# Авторизация и AI Copilot

Остальные маршруты описаны в `lib/api-spec/openapi.yaml`. Каждый `/api/dealpilot/*` требует действующую сессию; ответ без неё — 401. Public endpoints: `/api/auth/*`, `/api/healthz` и статические файлы. Ответы с аккаунтом и данными пространства имеют `Cache-Control: private, no-store`.

| Метод и путь | Тело / результат |
| --- | --- |
| `POST /api/auth/register` | `{email, password, name?}` → `{id, email, name}` и cookie; 400 при неверном вводе, 409 при занятом email |
| `POST /api/auth/login` | `{email, password}` → `{id, email, name}` и новая сессия; 401 при неверных данных |
| `POST /api/auth/logout` | Отзывает текущую сессию в БД, удаляет cookie → `{ok: true}` |
| `GET /api/auth/me` | Текущий `{id, email, name}`; 401 при истёкшей или отозванной сессии |
| `POST /api/dealpilot/assistant` | `{question, procurement, assessment, profile}` → `{answer}` |
| `GET /api/healthz` | `{status: "ok"}` при доступной PostgreSQL; 503 при ошибке БД |

Email нормализуется в нижний регистр; пароль — 10–128 символов. Лимит входа/регистрации — 10 попыток за 10 минут на IP. На Render доверяется ровно один reverse proxy. Лимиты процесса не распределяются между несколькими экземплярами; при горизонтальном масштабировании нужен общий rate-limit store.

Cookie `dp_account` содержит случайный токен, подписанный SESSION_SECRET, с HttpOnly, SameSite=Lax, Path=/api и Secure в production. В БД хранится только SHA-256 токена, ID аккаунта и срок (семь дней). Старые cookie, содержащие только UUID аккаунта, больше не принимаются. Выход отзывает текущую сессию, другие устройства остаются авторизованными.

Для Copilot `question` — непустая строка до 4000 символов, остальные поля — JSON-объекты; общий контекст не больше 20 000 символов. Лимит — один запрос за восемь секунд на аккаунт. Коды: 400 ввод, 401 сессия, 429 лимит, 503 ключ не настроен, 502 провайдер недоступен/ответ некорректен. Таймаут AI-запроса — 30 секунд. Ключ и внутренний ответ ошибки провайдера не возвращаются браузеру.


## Отдельный frontend в Cloudflare

Точные разрешённые origins задаются через `FRONTEND_ORIGINS` (через запятую). API отвечает на preflight OPTIONS, разрешает Authorization, Content-Type и X-DealPilot-Auth только для этих origins; недоверенные origins отклоняются с 403. Правило cross-site запрета записи допускает доверенный frontend. Wildcard CORS не используется.

При `X-DealPilot-Auth: bearer` у login/register ответ дополнительно содержит `sessionToken` и `sessionExpiresAt`, cookie не выдаётся. Для последующих запросов используется `Authorization: Bearer <sessionToken>`. Тот же хеш токена, срок сессии и отзыв хранятся в существующей таблице; изменения схемы не нужны. Неверный Authorization не подменяется cookie. Стандартная same-origin cookie-авторизация сохранена. Подробнее: [cloudflare.md](cloudflare.md).
