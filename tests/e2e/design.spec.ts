import { test, expect } from "@playwright/test";

const frontend = process.env.FRONTEND_URL || "http://127.0.0.1:3001";
test.use({ baseURL: frontend });
test("public design, static-first entry and accessible authentication fit the viewport", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/landing");
  await expect(page.getByRole("heading", { name: /Закупки/ })).toBeVisible();
  await page.getByLabel("Поиск в демонстрации").fill("несуществующийтовар");
  await expect(
    page.getByText("Нет совпадений. Измените поиск или отрасль."),
  ).toBeVisible();
  await page.getByLabel("Поиск в демонстрации").fill("");
  await page.getByLabel("Профиль демо-компании").selectOption("dp-001");
  await expect(page.locator(".demo-assessment > strong")).toHaveText("—");
  await expect(page.locator(".demo-assessment > strong")).toBeVisible();
  await page.getByLabel("Профиль демо-компании").selectOption("dp-003");
  await page
    .getByRole("button", { name: "Динамика контрактов", exact: true })
    .click();
  await page.getByLabel("Этап примера 1", { exact: true }).selectOption("3");
  await expect(page.getByLabel("Этап примера 1", { exact: true })).toHaveValue(
    "3",
  );
  await page
    .getByRole("button", { name: "Финансовая модель", exact: true })
    .click();
  await page
    .locator(".product-demo")
    .getByLabel("Выручка", { exact: true })
    .fill("1500000");
  await expect(
    page.locator(".product-demo").getByTestId("model-profit"),
  ).toContainText("700");
  await page.getByRole("button", { name: "AI Radar", exact: true }).click();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: test.info().outputPath("graphite-landing.png"),
    fullPage: true,
    animations: "disabled",
  });
  await page
    .getByRole("link", { name: "Создать аккаунт", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Создать аккаунт", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Имя", { exact: true })).toBeVisible();
  await page
    .getByLabel("Пароль", { exact: true })
    .fill("visual-test-no-submit");
  await page.getByRole("button", { name: "Показать пароль" }).click();
  await expect(page.getByLabel("Пароль", { exact: true })).toHaveAttribute(
    "type",
    "text",
  );
  await page.getByRole("button", { name: "Скрыть пароль" }).click();
  await expect(page.getByLabel("Пароль", { exact: true })).toHaveAttribute(
    "type",
    "password",
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByLabel("Пароль", { exact: true }).fill("");
  await page.screenshot({
    path: test.info().outputPath("graphite-register.png"),
    fullPage: true,
    animations: "disabled",
  });
  await page.goto("/login");
  await expect(
    page.getByRole("button", { name: "Войти", exact: true }),
  ).toBeEnabled();
  await expect(page.getByLabel("Email", { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});
