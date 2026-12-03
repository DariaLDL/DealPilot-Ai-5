import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { application } from "../fixtures";

const frontend = process.env.FRONTEND_URL || "http://127.0.0.1:3001";
const api = process.env.API_URL || "http://localhost:3000";
test.use({ baseURL: frontend });
async function navigate(page: Page, section: string) {
  const menu = page.getByTestId("button-open-menu");
  if (await menu.isVisible()) await menu.click();
  await page.getByTestId(`link-${section}`).click();
}

test("static Worker uses the existing cross-site API without third-party cookies", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.getByLabel("Email", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Создать аккаунт", exact: true })
    .click();
  const email = `cross-${randomUUID()}@example.test`;
  await page.getByLabel("Имя", { exact: true }).fill("Cloudflare тест");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill("Cross-site-test-42");
  await page.getByRole("button", { name: "Регистрация", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Рабочий центр", exact: true }),
  ).toBeVisible();
  expect(
    (await page.context().cookies()).filter(
      (cookie) => cookie.name === "dp_account",
    ),
  ).toEqual([]);
  await navigate(page, "profile");
  await page
    .getByTestId("input-company-name")
    .fill("Cloudflare сохранённый профиль");
  const save = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/dealpilot/profile") &&
      response.request().method() === "PUT",
  );
  await page.getByTestId("button-save-profile").click();
  expect((await save).status()).toBe(200);
  await page.reload();
  await expect(page.getByTestId("input-company-name")).toHaveValue(
    "Cloudflare сохранённый профиль",
  );
  const created = await page.evaluate(
    async ({ api, application }) => {
      const stored = JSON.parse(
        sessionStorage.getItem(`dealpilot-session:${api}`)!,
      );
      const response = await fetch(api + "/api/dealpilot/applications", {
        method: "POST",
        credentials: "omit",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${stored.token}`,
        },
        body: JSON.stringify(application),
      });
      return response.status;
    },
    { api, application },
  );
  expect(created).toBe(201);
  await page.goto("/board"); // Direct asset URL, not a backend SPA fallback.
  await expect(page.getByLabel("Этап", { exact: true })).toHaveValue("Найдено");
  const moved = page.waitForResponse(
    (response) =>
      response.url().includes("/api/dealpilot/applications/") &&
      response.request().method() === "PUT",
  );
  await page.getByLabel("Этап", { exact: true }).selectOption("В работе");
  await expect
    .poll(async () => page.getByLabel("Этап", { exact: true }).inputValue())
    .toBe("В работе");
  expect((await moved).status()).toBe(200);
  await page.reload();
  await expect(page.getByLabel("Этап", { exact: true })).toHaveValue(
    "В работе",
  );
  await navigate(page, "assistant");
  await page.getByLabel("Вопрос помощнику").fill("Что проверить?");
  await page.getByRole("button", { name: "Спросить AI", exact: true }).click();
  await expect(page.locator(".fw-answer")).toContainText("Тестовый анализ");
  await navigate(page, "finances");
  await expect(page.getByTestId("button-add-finance-project")).toBeVisible();
  await navigate(page, "report");
  const event = page.waitForEvent("download");
  await page.getByRole("button", { name: "Скачать PDF", exact: true }).click();
  const download = await event;
  expect(
    (await readFile((await download.path())!)).subarray(0, 5).toString(),
  ).toBe("%PDF-");
  // CSV assets are served by Cloudflare rather than fetched from Render.
  expect(
    (await page.request.get("/csv/dealpilot-test-five.csv")).status(),
  ).toBe(200);
  const oldToken = await page.evaluate(
    (api) =>
      JSON.parse(sessionStorage.getItem(`dealpilot-session:${api}`)!).token,
    api,
  );
  await page.getByRole("button", { name: "Выйти", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Войти", exact: true }),
  ).toBeVisible();
  expect(
    (
      await page.request.get(api + "/api/auth/me", {
        headers: { Authorization: `Bearer ${oldToken}` },
      })
    ).status(),
  ).toBe(401);
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill("Cross-site-test-42");
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Отчёт по заявкам", exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
  await page.screenshot({
    path: test.info().outputPath("cloudflare-connected.png"),
    fullPage: true,
    animations: "disabled",
  });
});

test("cold backend cannot block the static login form or cached workspace shell", async ({
  page,
  request,
}) => {
  await page.route(api + "/api/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      body: "<html>Render is starting</html>",
    }),
  );
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByLabel("Email", { exact: true })).toBeVisible({
    timeout: 2000,
  });
  await expect(page.getByTestId("server-connection")).toContainText(
    /Сервер просыпается|Подключаемся/,
  );
  const created = await request.post(api + "/api/auth/register", {
    headers: {
      "X-DealPilot-Auth": "bearer",
      "x-forwarded-for": "198.21.1." + Math.floor(Math.random() * 240 + 1),
    },
    data: {
      email: `cold-${randomUUID()}@example.test`,
      password: "Cold-start-test-42",
      name: "Холодный старт",
    },
  });
  expect(created.status()).toBe(200);
  const account = await created.json();
  await page.addInitScript(
    ({ api, account }) => {
      sessionStorage.setItem(
        `dealpilot-session:${api}`,
        JSON.stringify({
          user: { id: account.id, email: account.email, name: account.name },
          token: account.sessionToken,
          expiresAt: Date.parse(account.sessionExpiresAt),
        }),
      );
    },
    { api, account },
  );
  await page.goto("/board", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("heading", { name: "Канбан заявок", exact: true }),
  ).toBeVisible({ timeout: 2000 });
  await expect(page.locator(".workspace-content")).toHaveAttribute(
    "disabled",
    "",
  );
  expect(page.url()).toBe(frontend + "/board");
  await navigate(page, "profile");
  await expect(page.getByTestId("input-company-name")).toBeDisabled();
  await page.screenshot({
    path: test.info().outputPath("cloudflare-cold-start.png"),
    fullPage: true,
    animations: "disabled",
  });
  // Retry while the fixture is still unavailable, then verify automatic recovery.
  // After restoring HTTP, a successful probe can remove the retry button immediately.
  await page
    .getByRole("button", { name: "Повторить подключение", exact: true })
    .click();
  await page.unroute(api + "/api/**");
  await expect(page.getByTestId("server-connection")).toContainText(
    "Сервер подключён",
    { timeout: 20000 },
  );
  await expect(page.getByTestId("input-company-name")).toBeEnabled();
});

test("a failed health probe cannot disable registration when auth itself is reachable", async ({
  page,
}) => {
  await page.route(api + "/api/healthz", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        status: "unavailable",
        code: "DATABASE_UNAVAILABLE",
      }),
    }),
  );
  await page.goto("/");
  await expect(page.getByTestId("server-connection")).toContainText(
    "База данных недоступна",
  );
  await page
    .getByRole("button", { name: "Создать аккаунт", exact: true })
    .click();
  await page
    .getByLabel("Email", { exact: true })
    .fill(`health-${randomUUID()}@example.test`);
  await page
    .getByLabel("Пароль", { exact: true })
    .fill("Health-failure-test-42");
  await expect(
    page.getByRole("button", { name: "Регистрация", exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Регистрация", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Рабочий центр", exact: true }),
  ).toBeVisible();
});

test("PostgreSQL, missing auth tables and wrong API HTML are not shown as a cold start", async ({
  page,
}) => {
  let code = "DATABASE_UNAVAILABLE";
  let html = false;
  let missing = false;
  await page.route(api + "/api/healthz", (route) =>
    route.fulfill(
      missing
        ? { status: 404, contentType: "text/plain", body: "Not Found" }
        : html
          ? {
              status: 200,
              contentType: "text/html",
              body: "<html><title>DealPilot frontend</title></html>",
            }
          : {
              status: 503,
              contentType: "application/json",
              body: JSON.stringify({ status: "unavailable", code }),
            },
    ),
  );
  await page.goto("/");
  const status = page.getByTestId("server-connection");
  await expect(status).toContainText("База данных недоступна");
  await status.locator("summary").click();
  await expect(status).toContainText("DATABASE_URL");
  await expect(status).toContainText(api);
  code = "AUTH_SCHEMA_UNAVAILABLE";
  await page
    .getByRole("button", { name: "Повторить подключение", exact: true })
    .click();
  await expect(status).toContainText("Ошибка настройки подключения");
  await expect(status).toContainText("pnpm db:migrate");
  html = true;
  await page
    .getByRole("button", { name: "Повторить подключение", exact: true })
    .click();
  await expect(status).toContainText("config.js");
  await expect(status).not.toContainText("Сервер просыпается");
  missing = true;
  await page
    .getByRole("button", { name: "Повторить подключение", exact: true })
    .click();
  await expect(status).toContainText("Не найден корректный health-check API");
});

test("an old backend cannot create a fake signed-in state without a bearer session", async ({
  page,
}) => {
  await page.route(api + "/api/auth/login", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        id: randomUUID(),
        email: "legacy@example.test",
        name: "Legacy response",
      }),
    }),
  );
  await page.goto("/");
  await page.getByLabel("Email", { exact: true }).fill("legacy@example.test");
  await page
    .getByLabel("Пароль", { exact: true })
    .fill("Legacy-test-password-42");
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Сервер не выдал сессию");
  await expect(
    page.getByRole("button", { name: "Войти", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Рабочий центр", exact: true }),
  ).not.toBeVisible();
});
