export const defaultFrontendOrigin = "https://dealpilot.dlstudioo.workers.dev";

// An unset/empty Render variable must not disable the published frontend.
// A non-empty value deliberately replaces the default (for another deployment).
export function parseFrontendOrigins(value?: string): Set<string> {
  return new Set(
    (value?.trim() || defaultFrontendOrigin)
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => {
        const invalid = () =>
          new Error(
            "FRONTEND_ORIGINS must contain exact HTTPS origins (HTTP is allowed only on localhost).",
          );
        let url: URL;
        try {
          url = new URL(item);
        } catch {
          throw invalid();
        }
        if (
          !["https:", "http:"].includes(url.protocol) ||
          url.hostname.includes("*") ||
          url.origin !== item.replace(/\/$/, "") ||
          (url.protocol === "http:" &&
            !["localhost", "127.0.0.1"].includes(url.hostname))
        )
          throw invalid();
        return url.origin;
      }),
  );
}
