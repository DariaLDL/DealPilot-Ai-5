import type { Request, RequestHandler } from "express";
import { parseFrontendOrigins } from "../lib/frontend-origins";

// Exact origins only. Never trust every workers.dev / pages.dev tenant.
const sameOrigin = (req: Request, origin: string) =>
  origin === `${req.protocol}://${req.get("host")}`;
export function createFrontendAccess(value?: string): RequestHandler {
  const allowedOrigins = parseFrontendOrigins(value);
  return (req, res, next) => {
    const origin = req.get("origin");
    const permitted = Boolean(
      origin && (sameOrigin(req, origin) || allowedOrigins.has(origin)),
    );
    res.vary("Origin");
    if (origin && !permitted) {
      res.status(403).json({
        error:
          "Домен frontend не разрешён. Проверьте FRONTEND_ORIGINS на сервере.",
      });
      return;
    }
    // Legacy cookie clients remain same-site. Cross-site requests need an explicit trusted Origin.
    if (
      !permitted &&
      req.get("sec-fetch-site") === "cross-site" &&
      !["GET", "HEAD", "OPTIONS"].includes(req.method)
    ) {
      res.sendStatus(403);
      return;
    }
    if (permitted) {
      res.setHeader("Access-Control-Allow-Origin", origin!);
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader(
        "Access-Control-Allow-Methods",
        "GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS",
      );
      res.setHeader(
        "Access-Control-Allow-Headers",
        "Content-Type, Authorization, X-DealPilot-Auth",
      );
      res.setHeader("Access-Control-Max-Age", "600");
    }
    if (req.method === "OPTIONS") {
      res.sendStatus(204);
      return;
    }
    next();
  };
}
export const frontendAccess = createFrontendAccess(
  process.env.FRONTEND_ORIGINS,
);
