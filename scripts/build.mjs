// Builds the site into _site/: index.html with the brand's values filled in, plus the brand's
// stylesheet, logos, icons and manifest. Uses brand/ when present (the private brand files,
// checked out by the deploy workflow), otherwise the neutral placeholders in brand-default/.
// Set REQUIRE_BRAND=1 to refuse the fallback. Preview locally: node scripts/build.mjs, then open _site/index.html.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const dir = existsSync("brand/brand.json") ? "brand" : "brand-default";
if (dir === "brand-default" && process.env.REQUIRE_BRAND) {
  console.error("brand/ is missing: the private brand files didn't check out.");
  process.exit(1);
}
const b = JSON.parse(readFileSync(`${dir}/brand.json`, "utf8"));
const values = {
  COMPANY: b.company, THEME_COLOR: b.themeColor, STORAGE: b.storagePrefix,
  // The browser tab's title. Brands without one keep the calculator's own name.
  TAB_TITLE: b.tabTitle || "Residential Service Sizing",
  SUPABASE_URL: b.supabaseUrl, SUPABASE_KEY: b.supabaseKey,
  PRINT_ACCENT: b.print.accent, PRINT_SOFT: b.print.soft, PRINT_TINT: b.print.tint, PRINT_PALE: b.print.pale,
};
const html = readFileSync("index.html", "utf8").replace(/%%([A-Z_]+)%%/g, (m, k) => {
  if (values[k] === undefined) throw new Error(`No brand value for ${m}`);
  return values[k];
});

rmSync("_site", { recursive: true, force: true });
mkdirSync("_site");
writeFileSync("_site/index.html", html);
for (const f of ["brand.css", "manifest.webmanifest", "logo-mark.png", "logo-print.png", "icon-192.png", "icon-512.png", "apple-touch-icon.png"]) {
  cpSync(`${dir}/${f}`, `_site/${f}`);
}
console.log(`Built _site/ with ${dir}/`);
