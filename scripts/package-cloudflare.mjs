import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const backend = new URL(
  process.env.FRONTEND_API_URL || "https://dealpilot-ai-lelz.onrender.com",
);
if (
  backend.protocol !== "https:" ||
  backend.username ||
  backend.password ||
  backend.pathname !== "/" ||
  backend.search ||
  backend.hash
)
  throw new Error(
    "FRONTEND_API_URL must be an HTTPS origin without credentials or path.",
  );
const output = path.join(root, "deliverables");
const assets = path.join(output, "cloudflare-public");
await mkdir(output, { recursive: true });
await rm(assets, { recursive: true, force: true });
await cp(path.join(root, "artifacts/dealpilot-ai/dist/public"), assets, {
  recursive: true,
});
await mkdir(path.join(assets, "licenses"), { recursive: true });
for (const font of ["inter", "ibm-plex-mono"]) {
  await cp(
    path.join(
      root,
      "artifacts/dealpilot-ai/node_modules/@fontsource",
      font,
      "LICENSE",
    ),
    path.join(assets, "licenses", font + "-OFL.txt"),
  );
}
const html = await readFile(path.join(assets, "index.html"), "utf8");
// Dashboard asset uploads do not run Wrangler. Explicit HTML aliases preserve direct links.
const routes = [
  "login",
  "register",
  "radar",
  "landing",
  "board",
  "assistant",
  "alerts",
  "account",
  "model",
  "report",
  "catalog",
  "real",
  "import",
  "supplier-comparison",
  "analytics",
  "my-applications",
  "my-clients",
  "finances",
  "ai-sales",
  "calendar",
  "favorites",
  "profile",
  "scoring",
];
for (const route of routes)
  await writeFile(path.join(assets, route + ".html"), html);
await writeFile(
  path.join(assets, "config.js"),
  `// Public configuration. No secrets.\nwindow.DEALPILOT_CONFIG = ${JSON.stringify({ apiBaseUrl: backend.origin })};\n`,
);
await writeFile(
  path.join(assets, "_headers"),
  `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self' ${backend.origin}; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
/config.js
  Cache-Control: no-store
/assets/*
  Cache-Control: public, max-age=31536000, immutable
`,
);
// Static-only Worker configuration for optional CLI deployment; no Worker code or paid bindings.
await writeFile(
  path.join(output, "wrangler.jsonc"),
  JSON.stringify(
    {
      name: "dealpilot-frontend",
      compatibility_date: "2026-11-01",
      assets: {
        directory: "./cloudflare-public",
        not_found_handling: "single-page-application",
      },
    },
    null,
    2,
  ) + "\n",
);
// The phone-upload ZIP contains assets at its root, without source, config files, or dependencies.
const archive = path.join(output, "DealPilot-5.0-Cloudflare-frontend.zip");
const code = `import pathlib,zipfile,sys\nr=pathlib.Path(sys.argv[1])\nwith zipfile.ZipFile(sys.argv[2],'w',zipfile.ZIP_DEFLATED) as z:\n for p in sorted(r.rglob('*')):\n  if p.is_file(): z.write(p,p.relative_to(r).as_posix())\n`;
const result = spawnSync(
  process.env.PYTHON || "python3",
  ["-c", code, assets, archive],
  { stdio: "inherit" },
);
if (result.status !== 0)
  throw new Error("ZIP packaging failed. Install Python 3 or set PYTHON.");
console.log(`Frontend ZIP: ${archive}`);
console.log(
  `API: ${backend.origin}; HTML routes: ${routes.length + 1}; root files: ${(await readdir(assets)).length}`,
);
