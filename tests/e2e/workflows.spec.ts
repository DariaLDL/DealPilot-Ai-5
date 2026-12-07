import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { application } from "../fixtures";

async function register(page: Page) {
  const email = `browser-${randomUUID()}@example.test`;
  const password = "Browser-test-password-42";
  await page.context().setExtraHTTPHeaders({
    "x-forwarded-for": `198.19.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`,
  });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Создать аккаунт", exact: true })
    .click();
  await page.getByLabel("Имя", { exact: true }).fill("Браузерный тест");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Регистрация", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Рабочий центр", exact: true }),
  ).toBeVisible();
  return { email, password };
}
async function navigate(page: Page, id: string) {
  const open = page.getByTestId("button-open-menu");
  if (await open.isVisible()) await open.click();
  await page.getByTestId(`link-${id}`).click();
}
async function noOverflow(page: Page) {
  const sizes = await page.evaluate(() => ({
    content: document.documentElement.scrollWidth,
    viewport: innerWidth,
  }));
  expect(sizes.content).toBeLessThanOrEqual(sizes.viewport + 1);
}

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  (page as Page & { appErrors?: string[] }).appErrors = errors;
});
test.afterEach(async ({ page }) => {
  expect((page as Page & { appErrors?: string[] }).appErrors).toEqual([]);
});

test("register, logout, login, and reload retain the account", async ({
  page,
}) => {
  const account = await register(page);
  const dock = page.getByRole("navigation", { name: "Быстрая навигация" });
  if (await dock.isVisible()) {
    await dock.getByRole("link", { name: "Radar", exact: true }).click();
    await expect(page).toHaveURL(/\/radar$/);
    await expect(
      dock.getByRole("link", { name: "Radar", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await dock.getByRole("link", { name: "Обзор", exact: true }).click();
  }
  await navigate(page, "account");
  await expect(page.getByText("Email: " + account.email)).toBeVisible();
  await page.reload();
  await expect(page.getByText("Email: " + account.email)).toBeVisible();
  await page.getByRole("button", { name: "Выйти", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Войти", exact: true }),
  ).toBeVisible();
  await page.getByLabel("Email", { exact: true }).fill(account.email);
  await page
    .getByLabel("Пароль", { exact: true })
    .fill("incorrect-password-42");
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Неверный");
  await page.getByLabel("Пароль", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await expect(page.getByText("Email: " + account.email)).toBeVisible();
  await noOverflow(page);
});

test("AI Radar recalculates from saved profile and opens a procurement", async ({
  page,
}) => {
  await register(page);
  const profile = {
    companyName: "ТЕСТ — мебель",
    industry: "Мебель и оснащение",
    homeRegion: "Москва",
    targetRegions: ["Москва", "Санкт-Петербург", "Московская область"],
    productsServices: "офисная мебель, столы, кресла",
    keywords: "мебель, столы, кресла",
    minBudgetRub: 0,
    maxBudgetRub: 100000000,
    exclusionKeywords: "",
  };
  const saved = await page.request.put("/api/dealpilot/profile", {
    data: profile,
  });
  expect(saved.ok()).toBeTruthy();
  await page.reload();
  const radar = page.locator(".radar-panel");
  await expect(
    radar.getByRole("heading", { name: "В фокусе вашего профиля" }),
  ).toBeVisible();
  await expect(radar.locator(".radar-pick").first()).toBeVisible();
  await radar.locator(".radar-pick").first().click();
  await expect(page.getByTestId("opportunity-detail-overlay")).toBeVisible();
  await page.getByTestId("button-close-details").click();
  await navigate(page, "profile");
  await page.getByTestId("input-products-services").fill("несуществующийтовар");
  await page.getByTestId("input-profile-keywords").fill("несуществующийтовар");
  const response = page.waitForResponse(
    (r) =>
      r.url().endsWith("/api/dealpilot/profile") &&
      r.request().method() === "PUT",
  );
  await page.getByTestId("button-save-profile").click();
  expect((await response).ok()).toBeTruthy();
  await navigate(page, "opportunities");
  await expect(
    page.getByText("Пока нет подходящих демо-закупок. Уточните профиль."),
  ).toBeVisible();
  await noOverflow(page);
});

test("assistant requests an answer and displays unconfigured-provider errors", async ({
  page,
}) => {
  await register(page);
  await navigate(page, "assistant");
  const ask = page.getByRole("button", { name: "Спросить AI", exact: true });
  await expect(ask).toBeDisabled();
  await page
    .getByLabel("Вопрос помощнику")
    .fill("Что проверить перед участием?");
  await ask.click();
  await expect(page.locator(".fw-answer")).toContainText("Тестовый анализ");
  await noOverflow(page);
  await page.screenshot({
    path: test.info().outputPath("assistant.png"),
    fullPage: true,
    animations: "disabled",
  });
  await page.route("**/api/dealpilot/assistant", (route) =>
    route.fulfill({
      status: 503,
      json: { error: "Настройте серверный API-ключ модели." },
    }),
  );
  await ask.click();
  await expect(page.getByRole("alert")).toContainText("API-ключ");
});

test("kanban changes survive reload and PDF downloads contain a report", async ({
  page,
}) => {
  await register(page);
  const created = await page.request.post("/api/dealpilot/applications", {
    data: application,
  });
  expect(created.status()).toBe(201);
  await navigate(page, "board");
  await expect(
    page.locator(".fw-ticket").getByText(application.title),
  ).toBeVisible();
  const changed = page.waitForResponse(
    (r) =>
      r.url().includes("/api/dealpilot/applications/") &&
      r.request().method() === "PUT",
  );
  await page.getByLabel("Этап", { exact: true }).selectOption("В работе");
  expect((await changed).ok()).toBeTruthy();
  await page.reload();
  await expect(page.getByLabel("Этап", { exact: true })).toHaveValue(
    "В работе",
  );
  await page.locator(".fw-ticket").scrollIntoViewIfNeeded();
  await noOverflow(page);
  await page.screenshot({
    path: test.info().outputPath("kanban.png"),
    fullPage: true,
    animations: "disabled",
  });
  await navigate(page, "opportunities");
  const stageFilter = page
    .locator(".pipeline-chart")
    .getByRole("button", { name: /В работе/ });
  await stageFilter.click();
  await expect(stageFilter).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.locator(".pipeline-item").getByText(application.title),
  ).toBeVisible();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.screenshot({
    path: test.info().outputPath("liquid-glass-dashboard.png"),
    fullPage: true,
    animations: "disabled",
  });
  await navigate(page, "report");
  const downloadEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "Скачать PDF", exact: true }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe("dealpilot-applications.pdf");
  const bytes = await readFile((await download.path())!);
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
  expect(bytes.length).toBeGreaterThan(5000);
});

test("financial analytics updates after payments and expenses", async ({
  page,
}) => {
  await register(page);
  await navigate(page, "finances");
  await page.getByTestId("button-add-finance-project").click();
  await page
    .getByTestId("input-finance-project-name")
    .fill("ТЕСТ — финансовый проект");
  await page.getByTestId("input-finance-contract").fill("100000");
  await page.getByTestId("button-save-project").click();
  const project = page.locator('[data-testid^="finance-project-"]').first();
  await expect(project).toBeVisible();
  // New project is opened automatically; otherwise expand its ledger.
  const add = page
    .locator('[data-testid^="button-add-finance-entry-"]')
    .first();
  if (!(await add.isVisible()))
    await project
      .locator('[data-testid^="button-toggle-finance-project-"]')
      .click();
  for (const [kind, amount] of [
    ["income", "60000"],
    ["expense", "12000"],
  ]) {
    await add.click();
    await page.getByTestId("select-finance-entry-kind").selectOption(kind);
    await page.getByTestId("input-finance-entry-amount").fill(amount);
    await page.getByTestId("button-save-entry").click();
    await expect(page.getByTestId("button-save-entry")).not.toBeVisible();
  }
  await expect(page.getByTestId("finance-total-received")).toHaveText(
    /60\s*000/,
  );
  await expect(page.getByTestId("finance-total-outstanding")).toHaveText(
    /40\s*000/,
  );
  await expect(page.getByTestId("finance-total-result")).toHaveText(/48\s*000/);
  await page.reload();
  await expect(page.getByTestId("finance-total-result")).toHaveText(/48\s*000/);
  await noOverflow(page);
  await page.screenshot({
    path: test.info().outputPath("finances.png"),
    fullPage: true,
    animations: "disabled",
  });
});

test("navigation and key pages fit a 320px mobile viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Войти", exact: true }),
  ).toBeVisible();
  await noOverflow(page);
  await register(page);
  for (const id of [
    "assistant",
    "board",
    "finances",
    "model",
    "report",
    "account",
    "opportunities",
  ]) {
    await navigate(page, id);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await noOverflow(page);
  }
  await page.screenshot({
    path: test.info().outputPath("mobile-320.png"),
    fullPage: true,
    animations: "disabled",
  });
});
