# Dwelling Load Calc

Residential service load calculator. Runs the NEC 2026 Article 120 Optional method (120.82) and Standard method (Part III) for a one-family dwelling on a 120/240 V single-phase service, and exports a PDF worksheet and an editable Excel workbook. A shared item catalogue is read from Supabase; edits need a team passcode checked on the server.

## Branding

The company name, logos, icons, colours, Supabase address and the name the page saves data under on each device come from a brand folder, not from this repo. `index.html` holds `%%PLACEHOLDERS%%` that `scripts/build.mjs` fills in. It uses `brand/` if present, otherwise the neutral placeholders in `brand-default/`.

## Building

```bash
node scripts/build.mjs   # writes _site/; open _site/index.html to preview
```

Pushing to `main` publishes to GitHub Pages (see `.github/workflows/deploy.yml`). The workflow checks out this app's folder (`BRAND_PATH` repository variable) from the private repo named in `BRAND_REPO`, using the `BRAND_TOKEN` secret.

## Saved calcs by builder and job

`jobs.html` (scripts in `jobs/`) lists every saved load calculation, by builder and job, with search, filters and sorting. It is built like the company's takeoff app (its stylesheet, `jobs/app.css`, is a copy of the takeoff app's) so the two look and work the same.

- **Sign-in:** the same email and 6-digit PIN as the planning and takeoff apps (Supabase function `pin-auth`). Only people on `loadcalc_allowed_emails` can see or save calcs. With a database address in the brand, the calculator needs sign-in too; a build without one (local preview, tests) works on its own.
- **Builders and jobs:** the takeoff app's list (`takeoff.builders`, `takeoff.drive_jobs`), which the Drive script keeps in step with the builders folder on Drive. A job added or renamed here makes or renames its Drive folder within 5 minutes, as in the takeoff app.
- **Calcs and saves:** a job can hold several calcs. Every save adds a version (`loadcalc_versions`) holding the calculator's whole input as JSON, so new kinds of equipment need no database change. Nothing is deleted; a calc can be taken off the list and put back. If two people save the same calc, both saves are kept and the second is told.
- **In the calculator:** a calc opens as `index.html#calc=<id>`, with a strip naming the builder, job and calc, and Save and History. Changes not saved yet stay on the device. Once signed in it shows the Load calcs page's menu, as in the takeoff app: a side bar on screens over 900 px; on phones and tablets a header bar and icon tabs along the bottom, with the result bar just above the tabs.
- **Database:** `supabase/migrations/20261224170000_loadcalc_jobs.sql` (applied to the project). To add a person: `insert into public.loadcalc_allowed_emails (email) values ('name@example.com');` They also need a PIN in the planning app.
- **Tests:** `LIBS=/path/to/node_modules node tests/jobs-browser.cjs` runs the whole flow against a stand-in database (no real data is touched).
