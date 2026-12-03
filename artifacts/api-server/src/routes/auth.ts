import {
  Router,
  type Request,
  type Response,
  type RequestHandler,
} from "express";
import {
  createHash,
  randomUUID,
  randomBytes,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { db, accounts, accountSessions } from "@workspace/db";
import { and, eq, gt, lte } from "drizzle-orm";

const derive = promisify(scrypt);
const router = Router();
const sessionLifetime = 7 * 86400000;
const cookieOptions = {
  httpOnly: true,
  signed: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/api",
};
const attempts = new Map<string, { count: number; until: number }>();
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
const tokenOf = (req: Request): string | null => {
  const authorization = req.get("authorization");
  if (authorization)
    return /^Bearer ([a-f0-9]{64})$/.exec(authorization)?.[1] ?? null;
  const token = req.signedCookies?.dp_account;
  return typeof token === "string" && /^[a-f0-9]{64}$/.test(token)
    ? token
    : null;
};

async function currentAccount(req: Request) {
  const token = tokenOf(req);
  if (!token) return null;
  const [user] = await db
    .select({ id: accounts.id, email: accounts.email, name: accounts.name })
    .from(accountSessions)
    .innerJoin(accounts, eq(accounts.id, accountSessions.accountId))
    .where(
      and(
        eq(accountSessions.tokenHash, digest(token)),
        gt(accountSessions.expiresAt, new Date()),
      ),
    );
  return user ?? null;
}

export const requireAccount: RequestHandler = async (req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  const user = await currentAccount(req);
  if (!user) {
    res.status(401).json({ error: "Войдите в аккаунт" });
    return;
  }
  res.locals.workspaceId = user.id;
  next();
};

async function revokeSession(req: Request) {
  const token = tokenOf(req);
  if (token)
    await db
      .delete(accountSessions)
      .where(eq(accountSessions.tokenHash, digest(token)));
}

router.use("/auth", (_req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  next();
});
router.post("/auth/:action", async (req, res): Promise<void> => {
  const action = req.params.action;
  if (action === "logout") {
    await revokeSession(req);
    res.clearCookie("dp_account", cookieOptions);
    res.json({ ok: true });
    return;
  }
  if (action !== "login" && action !== "register") {
    res.sendStatus(404);
    return;
  }
  const now = Date.now();
  for (const [key, value] of attempts)
    if (value.until <= now) attempts.delete(key);
  const ip = req.ip ?? "unknown";
  const attempt = attempts.get(ip) ?? { count: 0, until: now + 600000 };
  if (attempt.count >= 10) {
    res.setHeader(
      "Retry-After",
      String(Math.ceil((attempt.until - now) / 1000)),
    );
    res.status(429).json({ error: "Повторите через 10 минут" });
    return;
  }
  attempt.count++;
  attempts.set(ip, attempt);
  const { email: raw, password, name } = req.body ?? {};
  const email = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    email.length > 254 ||
    typeof password !== "string" ||
    password.length < 10 ||
    password.length > 128
  ) {
    res
      .status(400)
      .json({ error: "Введите email и пароль от 10 до 128 символов" });
    return;
  }
  let [user] = await db
    .select()
    .from(accounts)
    .where(eq(accounts.email, email));
  if (action === "register") {
    if (user) {
      res.status(409).json({ error: "Аккаунт уже существует" });
      return;
    }
    const salt = randomBytes(16).toString("hex");
    const hash = ((await derive(password, salt, 64)) as Buffer).toString("hex");
    // Concurrent registration of the same normalized email must also return 409.
    [user] = await db
      .insert(accounts)
      .values({
        id: randomUUID(),
        email,
        password: `${salt}:${hash}`,
        name: typeof name === "string" ? name.trim().slice(0, 100) : "",
      })
      .onConflictDoNothing({ target: accounts.email })
      .returning();
    if (!user) {
      res.status(409).json({ error: "Аккаунт уже существует" });
      return;
    }
  } else {
    const [salt, hash] = (
      user?.password ?? "0".repeat(32) + ":" + "0".repeat(128)
    ).split(":");
    const candidate = (await derive(password, salt, 64)) as Buffer;
    const expected = Buffer.from(hash, "hex");
    if (
      !user ||
      expected.length !== candidate.length ||
      !timingSafeEqual(candidate, expected)
    ) {
      res.status(401).json({ error: "Неверный email или пароль" });
      return;
    }
  }
  await revokeSession(req);
  await db
    .delete(accountSessions)
    .where(lte(accountSessions.expiresAt, new Date()));
  const token = randomBytes(32).toString("hex");
  await db.insert(accountSessions).values({
    tokenHash: digest(token),
    accountId: user.id,
    expiresAt: new Date(now + sessionLifetime),
  });
  const bearer = req.get("x-dealpilot-auth") === "bearer";
  if (!bearer)
    res.cookie("dp_account", token, {
      ...cookieOptions,
      maxAge: sessionLifetime,
    });
  res.json({
    id: user.id,
    email: user.email,
    name: user.name,
    ...(bearer
      ? {
          sessionToken: token,
          sessionExpiresAt: new Date(now + sessionLifetime).toISOString(),
        }
      : {}),
  });
});
router.get("/auth/me", async (req, res): Promise<void> => {
  const user = await currentAccount(req);
  if (!user) {
    res.status(401).json({ error: "Войдите в аккаунт" });
    return;
  }
  res.json(user);
});
export default router;
