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
  await expect(
    page.getByRole("heading", { name: /Каждая сделка/ }),
  ).toBeVisible();
  await expect(page.locator(".liquid-object canvas")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: test.info().outputPath("liquid-glass-landing.png"),
    fullPage: true,
    animations: "disabled",
  });
  await page
    .getByRole("link", { name: "Создать аккаунт", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Начнём с главного.", exact: true }),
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
    path: test.info().outputPath("liquid-glass-register.png"),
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
