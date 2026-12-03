import express, { type Express, type ErrorRequestHandler } from "express";
import path from "node:path";
import cookieParser from "cookie-parser";
import pinoHttp from "pino-http";
import router from "./routes";
import { frontendAccess } from "./middlewares/frontend-access";
import { logger } from "./lib/logger";

const app: Express = express();
// Render has one trusted reverse proxy; do not trust arbitrary forwarded chains.
if (process.env.NODE_ENV === "production") app.set("trust proxy", 1);
const sessionSecret = process.env.SESSION_SECRET;

if (!sessionSecret || sessionSecret.length < 32) {
  throw new Error("SESSION_SECRET must contain at least 32 characters");
}

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use("/api", frontendAccess);
app.use(cookieParser(sessionSecret));
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));

app.use("/api", router);

const apiErrorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  const status =
    error?.status === 413 ? 413 : error?.status === 400 ? 400 : 500;
  logger.error(
    { errorName: error instanceof Error ? error.name : "Error", status },
    "API request failed",
  );
  res
    .status(status)
    .json({
      error:
        status === 413
          ? "Файл слишком большой. Максимум — 1 МБ CSV."
          : status === 400
            ? "Некорректный JSON-запрос."
            : "Не удалось выполнить запрос. Попробуйте ещё раз.",
    });
};
app.use("/api", apiErrorHandler);
app.use("/api", (_req, res) => {
  res.sendStatus(404);
});
const publicDir = path.resolve(
  process.cwd(),
  process.env.STATIC_DIR || "artifacts/dealpilot-ai/dist/public",
);
if (process.env.SERVE_FRONTEND !== "false") {
  app.use(express.static(publicDir));
  app.get("/{*path}", (_req, res) =>
    res.sendFile(path.join(publicDir, "index.html")),
  );
} else {
  app.get("/", (_req, res) =>
    res.json({ service: "DealPilot API", health: "/api/healthz" }),
  );
}

export default app;
