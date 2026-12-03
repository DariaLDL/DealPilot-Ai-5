import type { RequestHandler } from "express";

// Account IDs are the workspace boundary. Anonymous cookies never grant access.
export const dealpilotWorkspace: RequestHandler = (_req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  if (typeof res.locals.workspaceId !== "string") {
    res.status(401).json({ error: "Войдите в аккаунт" });
    return;
  }
  next();
};
