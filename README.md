# Dwelling Load Calc

Residential service load calculator. Runs the NEC 2026 Article 120 Optional method (120.82) and Standard method (Part III) for a one-family dwelling on a 120/240 V single-phase service, and exports a PDF worksheet and an editable Excel workbook. A shared item catalogue is read from Supabase; edits need a team passcode checked on the server.

## Branding

The company name, logos, icons, colours, Supabase address and the name the page saves data under on each device come from a brand folder, not from this repo. `index.html` holds `%%PLACEHOLDERS%%` that `scripts/build.mjs` fills in. It uses `brand/` if present, otherwise the neutral placeholders in `brand-default/`.

## Building

```bash
node scripts/build.mjs   # writes _site/; open _site/index.html to preview
```

Pushing to `main` publishes to GitHub Pages (see `.github/workflows/deploy.yml`). The workflow checks out this app's folder (`BRAND_PATH` repository variable) from the private repo named in `BRAND_REPO`, using the `BRAND_TOKEN` secret.
