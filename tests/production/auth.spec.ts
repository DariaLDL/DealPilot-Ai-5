import { test, expect } from "@playwright/test";
import { randomBytes, randomUUID } from "node:crypto";

const api = process.env.API_URL || "https://dealpilot-ai-lelz.onrender.com";
test("published Worker: registration, session, logout and mobile login", async ({
  page,
}) => {
  const email = `deployment-smoke-${randomUUID()}@example.test`;
  const password = randomBytes(24).toString("base64url");
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByLabel("Email", { exact: true })).toBeVisible();
  await expect(page.getByTestId("server-connection")).toContainText(
    "Сервер подключён",
    { timeout: 90000 },
  );
  await page
    .getByRole("button", { name: "Создать аккаунт", exact: true })
    .click();
  await page.getByLabel("Имя", { exact: true }).fill("Deployment smoke test");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill(password);
  const registered = page.waitForResponse(
    (response) =>
      response.url() === api + "/api/auth/register" &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Регистрация", exact: true }).click();
  expect((await registered).status()).toBe(200);
  await expect(
    page.getByRole("heading", { name: "Рабочий центр", exact: true }),
  ).toBeVisible();
  expect(
    (await page.context().cookies()).some(
      (cookie) => cookie.name === "dp_account",
    ),
  ).toBe(false);
  const verifySession = () =>
    page.evaluate(async (api) => {
      const session = JSON.parse(
        sessionStorage.getItem(`dealpilot-session:${api}`) || "null",
      );
      if (!session?.token) return { status: 0, sameAccount: false };
      const response = await fetch(api + "/api/auth/me", {
        credentials: "omit",
        headers: { Authorization: `Bearer ${session.token}` },
      });
      const account = await response.json();
      return {
        status: response.status,
        sameAccount: account.id === session.user.id,
      };
    }, api);
  expect(await verifySession()).toEqual({ status: 200, sameAccount: true });
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Рабочий центр", exact: true }),
  ).toBeVisible();
  expect(await verifySession()).toEqual({ status: 200, sameAccount: true });
  await page.getByRole("button", { name: "Выйти", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Войти", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      (api) => sessionStorage.getItem(`dealpilot-session:${api}`) === null,
      api,
    ),
  ).toBe(true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill(password);
  const loggedIn = page.waitForResponse(
    (response) =>
      response.url() === api + "/api/auth/login" &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  expect((await loggedIn).status()).toBe(200);
  await expect(
    page.getByRole("heading", { name: "Рабочий центр", exact: true }),
  ).toBeVisible();
  expect(await verifySession()).toEqual({ status: 200, sameAccount: true });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Выйти", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Войти", exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
