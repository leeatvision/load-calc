// Builds the site into _site/: index.html (the calculator) and jobs.html (the Load calcs page, with its scripts in
// jobs/) with the brand's values filled in, plus vendor/, the brand's stylesheets, logos, icons and manifest. Uses brand/ when present (the private brand files,
// checked out by the deploy workflow), otherwise the neutral placeholders in brand-default/.
// Set REQUIRE_BRAND=1 to refuse the fallback. Preview locally: node scripts/build.mjs, then open _site/index.html.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const dir = existsSync("brand/brand.json") ? "brand" : "brand-default";
if (dir === "brand-default" && process.env.REQUIRE_BRAND) {
  console.error("brand/ is missing: the private brand files didn't check out.");
  process.exit(1);
}
const b = JSON.parse(readFileSync(`${dir}/brand.json`, "utf8"));
const esc = (v) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const values = {
  // Stamped on the Load calcs page's files so phones load new code at once.
  VERSION: (process.env.GITHUB_SHA || String(Date.now())).slice(0, 12),
  // The Load calcs page's header reads "HEADER_NAME HEADER_TAG", as in the takeoff app.
  HEADER_NAME: esc(b.headerName ?? ""), HEADER_TAG: esc(b.headerTag ?? "Load calcs"), COMPANY_SHORT: esc(b.companyShort ?? ""),
  COMPANY: b.company, THEME_COLOR: b.themeColor, STORAGE: b.storagePrefix,
  // The browser tab's title. Brands without one keep the calculator's own name.
  TAB_TITLE: b.tabTitle || "Residential Service Sizing",
  SUPABASE_URL: b.supabaseUrl, SUPABASE_KEY: b.supabaseKey,
  PRINT_ACCENT: b.print.accent, PRINT_SOFT: b.print.soft, PRINT_TINT: b.print.tint, PRINT_PALE: b.print.pale,
};
const fill = (file) => readFileSync(file, "utf8").replace(/%%([A-Z_]+)%%/g, (m, k) => {
  if (values[k] === undefined) throw new Error(`No brand value for ${m} in ${file}`);
  return values[k];
});

rmSync("_site", { recursive: true, force: true });
mkdirSync("_site/jobs", { recursive: true });
for (const f of ["index.html", "jobs.html"]) writeFileSync(`_site/${f}`, fill(f));
for (const f of readdirSync("jobs")) {
  if (f.endsWith(".js")) writeFileSync(`_site/jobs/${f}`, fill(`jobs/${f}`)); else cpSync(`jobs/${f}`, `_site/jobs/${f}`);
}
cpSync("vendor", "_site/vendor", { recursive: true });
for (const f of [...(b.files || []), "jobs-brand.css", "brand.css", "manifest.webmanifest", "logo-mark.png", "logo-print.png", "icon-192.png", "icon-512.png", "apple-touch-icon.png"]) {
  cpSync(`${dir}/${f}`, `_site/${f}`);
}
console.log(`Built _site/ with ${dir}/`);
