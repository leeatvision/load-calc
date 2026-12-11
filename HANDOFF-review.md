# Handoff: independent review of the Dwelling Load Calc (rounds 2 to 11)

**For:** another AI reviewer (GPT or similar) checking work done by Claude.
**Date:** 2026-12-11
**Repo:** `leeatvision/load-calc`. Everything through round 10 is merged to `main` and deployed to GitHub Pages. **Review the round-11 commit on `claude/relaxed-newton-qqsoqx`** (the round-11 table at the end of Section 3). It goes to `main` once the user approves.
**App file:** `index.html`, a single page holding both the calculation engine and the UI. `scripts/build.mjs` fills in brand placeholders and writes `_site/`.
**Round 1:** your first review produced the findings listed in Section 3. Rounds 2 and 3 added the service neutral and the existing-dwelling method. **Round 4** answers your round-3 findings; see the round-3 table at the end of Section 3. **Round 5** answers your review of `bf17fb3`; see the round-5 table at the end of Section 3. **Round 6** is GPT's own closeout of its consolidated audit of `6f89623` (GPT wrote the code; Claude applied it, reviewed it and fixed two problems); see the round-6 table at the end of Section 3, `CLOSEOUT-review.md`, and the regression suite `load-calc-audit.mjs` in the repo. **Round 7** (Claude, at the user's request): several electric heat sources in one house instead of one heat type, and a phone layout fix; see the round-7 table at the end of Section 3, followed by GPT's round-7 closeout (two fixes) and, in Section 7a, the list of code-book checks. **Round 8:** those checks were made against the NFPA 70-2026 text (read by ChatGPT through NFPA's free-access viewer, since Claude has no access) and the rulings are implemented; see the round-8 table at the end of Section 3 and the ruling column in Section 7a. **Round 9** answers GPT's review of `1d2221a` (four permit-use gaps and wording); see the round-9 table at the end of Section 3. **Round 10** answers GPT's review of `4ea7150`; see the round-10 table at the end of Section 3. **Round 11** answers GPT's final review of `42c785a`; see the round-11 table at the end of Section 3. Sections 4 to 9 and the appendix are updated to the current code. **Code edition: everything is calculated per NFPA 70-2026 (NEC 2026), Article 120.**

---

## 1. What you are being asked to do (review of the round-11 fixes)

Please review **the round-11 commit** independently. Don't take Claude's conclusions on trust. It answers your final review of `42c785a` ("Fix before permit use"). Each finding and what was done is in the **"Round 11" table at the end of Section 3** (R11-1 to R11-6). Earlier rounds are background. Every reproduction you gave was added as a test before the code was changed, with its safe path beside it.

The user is an electrical contractor in **Colorado**. The calculator covers a **one-family dwelling on a 120/240 V single-phase service**: **Standard** (Part III), **Optional** (120.82), **Existing dwelling** (120.83) and the **service neutral** (120.61), all per **NEC 2026**. The job now records the permitting authority and the edition it enforces (R11-6).

**Please check:**

1. **R11-1, loading a file never makes an old confirmation current.**
   - Spreadsheet: a record row that is missing, blank or not in the current format reads as unconfirmed. It is never restamped.
   - Browser or PDF saves from before round 10: a confirmation is carried over only when the round-9 algorithm (`LC.legacyKeys`) rebuilds the saved key exactly. Otherwise, and when there is no key at all, the answer stays on screen as a suggestion: both counted, provisional.
   - The basis is tied to the equipment **and** the answer (`noteKey` = equipment + answer). Switching "unlikely" to "interlock" needs the basis edited or retyped.
   - The separate-cooling tick has its own record (`sepKey`). After the A/C is replaced, it must be ticked again.
   - A stale basis or tick stays stale in both exports.
2. **R11-2, heat pump plus independent heat (120.6).** With a heat pump and other electric heat (furnace, storage or space heaters), "No" now covers the heat pump's own changeover only. The cooling mode counts the cooling **plus** the independent heat, and the reversing compressor is counted once per mode. The motor allowance, heavier leg and neutral are recomputed in each mode as before. Your fixture now gives 26,925 VA / 125 A. One heat pump alone, and independent A/C plus furnace, are unchanged. Optional and Existing with mixed heat stay provisional.
   - Is counting the independent heat in every cooling mode the right conservative model? A listed control that also locks out the other heat isn't modeled.
3. **R11-3, EV credit scoped to what was confirmed.**
   - Setpoints are used only after **"Listed system and its settings for these chargers"** is filled in. That entry is tied to the charger rows (name, VA, Qty, setpoint, 240 V) and to the load-management answers. Any change, or a file that can't show the record, goes back to nameplate (final, with a note).
   - "Shared by the row" applies only when exactly one row with Qty over 1 has a setpoint. With more such rows, each charger is counted at its setting and the result is provisional: your two-row case gives 30,720 VA, provisional, not 15,360 final.
   - The overload question now has three answers: "Yes, and all load-managed chargers are on this one device" (summed 80% check), "Yes, on more than one device" (provisional, manual review), and "No (as documented)".
   - **Existing:** EV chargers are always at nameplate (120.83(3)(e)), so a setpoint changes neither the total nor the adequacy decision. When the settings are documented, a "120.7 alternative, for information only" line gives the setpoint figure separately. Your fixture: 29,416 VA / 123 A, not adequate on 110 A, with or without the setting.
4. **R11-4, missing ratings.** A named row with no rating (cooking, appliances, other loads and HVAC rows of ticked sources) makes the result provisional: "Equipment with no rating: …". New and untouched rows have no name, with an example name shown as grey placeholder text. Saves from before this round lose an example name only on a row left blank. Dryers and EV chargers with no rating are counted at 5,000 VA and 7,200 VA as before.
5. **R11-5, Note 6.** Note 6 is no longer used for the service. The service always counts each cooking unit; your two 8 kW wall ovens give 10,400 VA. With the tick, a warning gives the Note 6 branch-circuit load, labeled as a branch-circuit figure. This is why one baseline check changed (see the Round 11 table).
6. **R11-6, permitting authority and edition.** New job fields: "Permitting authority (AHJ)" and "NEC edition the AHJ enforces". An edition other than 2026 makes the result provisional. A blank edition gives a warning asking for it. The fields print in the PDF and the Excel export.

**Cases to try.** All are in `load-calc-audit.mjs`, or in `tests/round11-browser.cjs` where noted:

| Case | Expected |
|---|---|
| Workbook with a garbled or round-9 record, A/C 12,000 VA, "No" | Both counted (22,000 VA), provisional |
| Intact workbook record for the same equipment | Same total and status as before export |
| Round-9 browser save, key matches its equipment / for other equipment / no key | Final / suggestion, provisional / provisional |
| Basis written for "unlikely", answer switched to "interlock" | Provisional, "Record the basis" |
| Heat pump + A/C, "Yes", separate tick, then A/C replaced and "Yes" re-answered | Provisional again |
| Heat pump 4,500 VA heating / 9,600 VA cooling + 10,000 VA furnace, "No" | 26,925 VA, 125 A |
| Two Qty-2 setpoint rows, "shared by the row" | At least 23,040 VA (30,720), provisional |
| Existing 2,000 ft², 30,000 VA existing 240 V, new 11,520 VA EVSE with a 3,840 VA setting | 29,416 VA, 123 A, not adequate on 110 A; 120.7 figure shown separately |
| Setpoint with no documentation, or documentation for another setpoint | Nameplate |
| Condenser, water heater and wall oven named with no rating | Provisional |
| Two 8 kW wall ovens, Note 6 ticked | 10,400 VA for the service; Note 6 figure in a warning |
| Edition "2023" / "2026" | Provisional / final |
| Browser: enter, export, reopen XLSX and PDF; edit the workbook; old save; EV edit after documenting (`tests/round11-browser.cjs`) | 25 checks |
| Annex D D1(a)–D2(c), tsaielectro, PowerEstimator, the example house | Unchanged |

**To run the checks:**

```bash
node load-calc-audit.mjs index.html
```

It should print 341/341. For the browser tests, build the site with `node scripts/build.mjs`, then run each test with `LIBS` set to a `node_modules` folder holding exceljs, jspdf, jspdf-autotable and xlsx. You also need Playwright's Chromium.

```bash
LIBS=/path/to/node_modules node tests/round11-browser.cjs
```

```bash
LIBS=/path/to/node_modules node tests/round10-browser.cjs
```

**Left for manual review on purpose (provisional or flagged):**
- EV chargers on more than one monitored device;
- several Qty-over-1 charger rows answered "shared";
- systems that also monitor other loads, or the whole service (Annex D15);
- a listed control that locks out independent heat while a heat pump cools;
- zone-by-zone heating and cooling;
- interlocks across several heat-pump systems;
- mixed heat in Optional and Existing;
- cooking past 12 units in a Table 120.55 column;
- loads over 600 A;
- any job whose AHJ enforces an edition other than 2026.

**How to report:**
- **Code issues:** cite the NEC section, say what the app does and what it should do, and give a worked example.
- **Bugs:** give the input, the expected result and the actual result.
- Label each finding **must fix**, **should fix** or **note**.

Section 10 has the full calculation engine source. The UI and Excel code is in `index.html` on the branch.

---

## 2. Commits on `main`

| Commit | Change |
|---|---|
| `60471bd` | Renamed "Air handler / blower" to "Air handler / furnace". Added a Qty to each heating and cooling field. |
| `0e89f09` | Added the VA each / Qty column labels. |
| `7bf7729` | Heating and cooling categories became lists you can add rows to. |
| `660f59b` | Round-0 compliance fixes: the 120.53 500 VA threshold, the dryer warning, the laundry warning. |
| `6a48f7f` | **Round 2**: round-1 fixes, the neutral (120.61) and the existing-dwelling method (120.83). |
| `11e0694` | **Round 3**: 120.83 side choice by result, neutral assumptions shown, EV 240 V flag. |
| `0ba868b` | **Round 4**: HVAC operating modes, explicit wiring for the neutral, EV load-management confirmation, provisional results, export fixes. |
| `e85196c`, `bf17fb3` | Heavier-leg sizing (Annex D1(b)); Douglas County cross-check. |
| `6f89623` | **Round 5**: mode chosen after the leg check, neutral max across modes, existing leg adequacy, Excel heat type first, 120.53 confirmation, leg assignments, new small-appliance circuits. |
| `e98382a` | **Round 6 (GPT)**: closeout of the consolidated audit; adds `load-calc-audit.mjs` (172 checks) and `CLOSEOUT-review.md`. |
| `20a84da` | Round 6 follow-up (Claude): spreadsheet warnings clear when the entry is corrected; older Note 4 ticks are kept. |
| `559629b` | Handoff for round 6. |
| `224c8e3` | **Round 7** (Claude): several electric heat sources per house; phone list layout fix. |
| `0293eec`, `f219244` | Round-7 handoff fixes; round-7 closeout (converted 120 V heater totals, invalid Yes/No cells, 186 checks, code-book checklist). |
| `82aa072`, `e44dfe3` | **Round 8**: NFPA 70-2026 code-book rulings C1–C13 implemented (Section 3, round-8 table); Annex D2(b) regression. |
| `1d2221a` | Thousands separators in VA, setpoint and floor-area inputs. |
| `6405f0d` | **Round 9**: GPT review of `1d2221a` (Section 3, round-9 table). |
| `4ea7150` | **Round-9 review fixes** (Section 3, round-9 review table). |
| `42c785a` | **Round 10**: GPT review of `4ea7150` (Section 3, round-10 table). |
| `1274cb6` | Handoff for round 10. |
| (branch) | **Round 11**: GPT final review of `42c785a` (Section 3, round-11 table). |

---

## 3. Round-1 findings and what was done

| # | Your finding | Disposition | Where / how |
|---|---|---|---|
| 1 | The old-format Excel import drops cooling and air handler loads | **Fixed.** The bug was real: the older import path started from a blank job that already had one empty cooling row and one empty air handler row, so `migrateHV` skipped moving the old values across. | `parseInputs` now starts every HVAC list empty. `migrateHV` replaces lists that hold only blank rows. Tested: old values 4,000 / 15,000 / 900 → Optional (C) = 10,650 VA. |
| 2 | Standard: compare heating and cooling after each mode's motor allowance | **Fixed.** | `standard()`: each side's score = side VA + 25% × the largest motor among appliance motors and that side's own motors. The higher score governs, and the 25% line then uses that side's motors. |
| 3 | Count standalone blowers, and HVAC loads that can run together | **Blowers fixed. The run-together part is not changed** (see J6). | The air handler / furnace now counts with no electric heat and no cooling (a gas furnace blower): in Standard as its own line, in Optional as an "Air handler / furnace only" option. |
| 4 | Cooking tables past 12 units; restrict Note 4; flag over 27 kW | **Warnings added. Tables not extended.** The over-27 kW warning already existed. | More than 12 units in a column → warning, and the 12-unit value is used. Note 4 with more than 3 units combined → warning. Claude doesn't have reliable Table 120.55 values above 12 and doesn't think more than 12 is realistic in one house. |
| 5 | Use 500 W or ¼ hp for the 75% appliance factor | **Already done in `660f59b`.** VA ≥ 500 is used. A ¼ hp motor draws about 700 VA from Table 430.248, so a separate hp test adds nothing. | `standard()` 120.53 block. |
| 6 | Include the required laundry load; reject quantities over 50 instead of clipping | **Fixed, with a different cap.** | Laundry: at least 1 circuit is now always counted (`Math.max(1, …)`), with a warning if the user entered 0. Qty: the cap is now **200** and a warning names each row over it. Rows over the cap are still counted as 200 rather than rejected, so the result stays usable. |
| 7 | Validate EV load-management limits; count shared limits once | **Partly done.** | A warning appears when a setpoint is above the nameplate. The EV hint now says: "If one system limits several chargers together, enter them as one row, Qty 1, with the shared setpoint." There's no separate shared-limit model. |
| 8 | Apply dryer demand factors from five dryers | **Fixed.** | `dryerPct()`: 1 to 4 at 100%, 5 at 85, 6 at 75, 7 at 65, 8 at 60, 9 at 55, 10 at 50, 11 at 47, 12 to 23 at 47 − (n − 11), 24 to 42 at 35 − 0.5 × (n − 23), 43 or more at 25. |
| 9 | Check the actual service or feeder rating for Optional eligibility | **Changed.** The old warning compared the calculated amps with 100 A, which was misleading, so it was removed. A one-family service is always at least 100 A (230.79(C)), so 120.82(A) is always met. | `optional()` end. |
| 10 | Align the Excel floor-area instructions with the web form; flag unmapped HVAC rows | **Fixed.** | The Excel note now reads "Leave out open porches, garages, and unfinished space not adaptable for future use." `parseInputsV2` warns on any heating and cooling row it can't recognize. |
| 11 | Base the 25% on the largest individual motor in the governing mode, including the heat pump compressor | **Done**, through #2. | The compressor counts in heating when it runs. When interlocked, it counts only if compressor ≥ supplemental. |
| 12 | Model interlocks per system; count the blower once per operating mode | **Blower: already counted once per side. Interlock per system: not changed** (see J7). | |
| 13 | Keep small cooking units at full load | **Already the case.** Units of 1¾ kW or less are counted at nameplate. | `cooking()` |
| 14 | Neutral load | **Added** (Section 5). | |
| 15 | Existing-dwelling additions | **Added** (Section 6). | |
| 16 | General energy-management support | **Not added** (see J8). | |
| 17 | Verify the 2026 values and Colorado's date | **Checked against secondary sources** (Section 7). They agree, but none of them is the NFPA text itself. | |
| 18 | Test a real Excel export and re-import | **Done** (Section 8). | |

### Round-2 findings (GPT) and what was done, commit after `173080a`

| # | Finding | Disposition |
|---|---|---|
| R2-1 | 120.83: heating or cooling was picked by connected VA before the demand factors. With the first 8 kVA already filled, 12 kVA of existing cooling contributes 4.8 kVA, but 10 kVA of new central resistance heat contributes 8 kVA. | **Fixed.** `existing()` now runs the whole Table 120.83 allocation twice, once with each side, and keeps the larger total. The first worksheet line shows both totals. Your case: heating governs, 32,728 VA against 29,528 VA with cooling (a 3,200 VA difference). The earlier test D is unchanged at 40,200 VA. Whether 120.83 treats heating and cooling as noncoincident this way still needs the code text (X2). |
| R2-2 | Neutral: dividing the total 120 V VA by 240 V assumes the legs are evenly split. A single 1,200 VA load would give 10 A on its leg, not 5 A. | **Assumption now stated, method kept.** This is the usual dwelling practice for the 120 V load as a whole, and the app has no information on which leg each load is on. The results panel, PDF and Excel now say "÷ 240 V, legs assumed balanced", and the PDF adds "Size for the actual leg loading if the panel is not balanced." |
| R2-3 | The 70% of the part over 200 A shouldn't be applied silently. | **Made visible.** When it applies, the amps before the reduction are shown next to the reduced amps. The calculation is unchanged (250 A → 235 A) until the 2026 wording is confirmed (N3). |
| R2-4 | Use the actual wiring for HVAC and EVSE. A 120 V furnace blower still counts when cooling runs. | **Blower: already handled.** A gas furnace blower is on the neutral whether heating or cooling governs. **EV: added a 240 V tick box on EV rows, ticked by default.** Unticking it (Level 1, 120 V) puts that charger's 120.57 value on the neutral. Electric air handlers, compressors and strips are still taken as 240 V. |

### Round-3 findings (GPT) and what was done (round 4)

| # | Finding | Disposition |
|---|---|---|
| R3-1 | Standard: with an interlocked heat pump, the compressor mode was dropped before the 25% motor allowance. 9,000 VA compressor vs 10,000 VA strips: compressor mode 9,000 + 2,250 = 11,250 should govern. | **Fixed.** `hvacParts()` now builds **operating modes**. An interlocked heat pump gives two heating modes, "compressor (strips locked out)" and "supplemental (compressor locked out)". Cooling is its own mode. Every mode is scored as its VA + 25% of the largest motor among the appliance and other-load motors plus that mode's motors. Your case: the compressor mode governs, 9,000 + 2,250. |
| R3-2 | Existing: the interlock picked a mode before the Table 120.83 percentages were applied. | **Fixed.** `existing()` runs the full allocation (first 8 kVA, then 40/50/80%) once per operating mode and keeps the largest total. Case: existing 12,000 VA heat pump interlocked with new 10,000 VA strips. The strips mode governs (new central resistance heat at 80%), 32,728 VA. |
| R3-3 | The form can't hold a heat pump plus independent resistance heat (baseboard, bath heaters). | **Fixed.** New list "Other electric heat that can run at the same time" (`hvSpace`), shown for every heat type except separately controlled space heaters. It's added to every heating mode. Optional method: at 65% (fewer than four units) or 40% (four or more) inside each heating option. Case: heat pump 4,000 + baseboard 5,000 → Standard heating 9,000; Optional option 4,000 + 65% × 5,000 = 7,250. |
| R3-4 | Other loads need a Motor input. | **Fixed.** Other-load rows have a Motor tick box, and ticked rows join the 25% largest-motor comparison. Case (gas heat, 3,000 VA A/C, 600 VA blower): 4,800 VA shop compressor unticked → largest motor 3,000 (750); ticked → 4,800 (1,200), +450 VA. |
| R3-5 | The neutral drops real 120 V loads: an electric air handler always taken as 240 V, a "pool pump" name match, the catalogue picker carrying the voltage over. | **Fixed.** Name inference now only reads an explicit "240 V" in the name. Air handler rows have a 240 V box, ticked by default unless the heat type is None (a gas furnace blower defaults to 120 V). An unticked air handler goes on the neutral in whichever mode governs. Picking a catalogue item resets the row's 240 V box to its default. The water heater in the starting rows is explicitly 240 V. Case: heat pump air handler 1,200 VA unticked → neutral 18,461 → 19,661 VA. **Side effect:** an older saved job with an unflagged water heater now counts it on the neutral until 240 V is ticked. That errs high. |
| R3-6 | Excel amps with 240 V = No should convert at 120 V. | **Fixed.** `convert()` takes the row's voltage. A row with 240 V = No reads A × 120. A blank 240 V cell uses the same default as the form. Case: L1 charger, 12 A, 240 V = No → 1,440 VA. |
| R3-7 | The workbook omits the neutral assumptions, and the Existing workbook opens on a Summary that compares only Standard and Optional. | **Fixed.** Each results sheet and the Summary carry a note: Standard demand of neutral loads, ÷ 240 V with balanced legs, 240 V loads left out, and the amps before the 70% step when it applies. The Summary gains an Existing column, with the existing-service check, whenever 120.83 is used. The workbook opens on the selected method's sheet. |
| R3-8 | The PDF and Excel should snapshot inputs when the button is clicked. | **Fixed.** `makePDF` and `makeXLSX` start with `const S = snap()` (a deep copy). Every sheet builder takes that copy as a parameter. |
| R3-9 | Missing or unsupported inputs should mark the result provisional. | **Fixed.** `finish()` returns `provisional` reasons: blank living area, Qty over 200, cooking outside Table 120.55 (over 27 kW or over 12 per column), Note 4 with more than 3 units, load over 600 A. Then the results panel shows "PROVISIONAL" and a red box, the PDF and Excel say "PROVISIONAL, NOT FOR PERMIT", and the existing-service check reads "not checked" instead of adequate or too small. |
| R3-10 | 120.53 should use 500 W or ¼ hp, not 500 VA. | **Changed.** A row counts toward the four if VA ≥ 500, or, for a motor row, VA ≥ 696 (¼ hp from Table 430.248: 5.8 A × 120 V). The app has VA only, so VA stands in for W. Please confirm the motor threshold is what you meant; it can only exclude small motors that a 500 VA test would have included. |
| R3-11 | A typed EV setpoint overrides nameplate without establishing a listed EMS and its scope. | **Fixed.** Setpoints are ignored unless a new box is ticked: "Setpoints are enforced by a listed load-management system (120.7)". Without it, a warning says setpoints were ignored and chargers count at the larger of nameplate or 7,200 VA. The box exports as Excel row `ev.ems` and is in the PDF state. Shared-scope modeling is unchanged: one system limiting several chargers is entered as one row (J8). |

### Round-5 findings (GPT, on `bf17fb3`) and what was done

| # | Finding | Disposition |
|---|---|---|
| R5-1 | Standard picked the HVAC mode before the heavier-leg check. 5,000 VA 240 V heat vs a 2,400 VA 120 V cooling motor: the app chose heat → 100 A, but cooling gives 110 A. | **Fixed.** `standard()` now runs each permitted mode through the whole result (`evalMode`): mode VA, the 25% motor allowance and per-leg loading. It keeps the mode with the highest heavier-leg current; ties go to the higher motor-allowance score. Your case: cooling governs, 101 A → **110 A**. |
| R5-2 | The governing service mode can hide the governing neutral. | **Fixed.** The neutral is the maximum across all permitted modes, worked out separately from the service. When the neutral comes from another mode, the results and exports say "worst case with \<mode\> running". Your case (8,000 VA heat vs 2,400 VA 120 V cooling): heat governs the service and the neutral comes from cooling (43 A). |
| R5-3 | Existing said "adequate" while the leg warning called for 110 A; the warning disappeared above 600 A. | **Fixed.** When the heavier leg is above the existing rating, the existing check now reads "too small on the heavier leg (about N A)" in the panel, PDF, Excel and Summary. Above 600 A, the warning still shows ("over the 600 A this calculator covers"). Test: 23,810 VA = 99 A on a 100 A service with 2,500 VA of 120 V load on one leg → too small on the heavier leg, about 110 A. |
| R5-4 | Excel: a 5 A blower with a blank voltage cell imported as 600 VA when it came before the heat type row. | **Fixed.** `parseInputsV2` reads the heat type in a first pass, before any equipment row. Tested with real uploaded workbooks in both row orders: 1,200 VA both times. |
| R5-5 | 120.53: the 696 VA motor cutoff still uses input VA, not rated hp or W; 600 VA / 480 W appliances still got 75%. | **Changed to require confirmation.** The 75% is applied only when the user ticks "Each appliance counted toward the four is rated 500 W or ¼ hp or more on its nameplate". That's a new `rated53` field, exported as Excel row `dw.rated53`. Without the tick the appliances stay at 100%, with a warning. The VA filter still applies (below 500 VA, or below 696 VA for motors, is never counted). New jobs start unticked; the example house is ticked. |
| R5-6 | Leg assignments are automatic only; the neutral motor allowance was added to both legs. | **Fixed.** 120 V rows have a **Leg** choice (Auto / A / B). It shows on the Existing tab, and in any list where a row already has a leg set. It's exported and imported as an Excel "Leg (A/B)" column. Rows with a set leg go there; Auto rows are placed largest first on the lighter leg. Two 2,400 VA loads: Auto gives 38 A; both set to A gives 58 A (+4,800 VA heavier-leg line). The neutral now adds 25% of the largest 120 V motor **on each leg** to that leg only. Annex D1(b) neutral: 78 A here against 81 A printed (see 9a). |
| R5-7 | New small-appliance and laundry circuits were always classed as existing. | **Fixed.** New Existing-tab input: "Of which new small-appliance and laundry circuits". Those go to the 50% new-load group (Excel row `dw.newSa`). |
| R5-8 | Interlocks are whole-house; whole-service power control isn't modeled. | **Not changed** (J7, J8). PowerEstimator's verified D15(a)–(d) give a target if 120.7 power control systems are added later. |

### Round-6: GPT's consolidated audit of `6f89623` and closeout

GPT's audit found 11 failures out of 170 checks. GPT wrote the fixes (commit `e98382a`); Claude applied them, read the whole change, ran both test sets and fixed the two problems marked "Claude" below (`20a84da`). `node load-calc-audit.mjs index.html` now passes **172 of 172**.

| # | Finding | Disposition |
|---|---|---|
| R6-1 | Standard kept only the largest cooling unit and largest air handler as motor candidates, so a smaller 240 V motor (which counts on both legs) could lose to a larger 120 V motor on one leg. | **Fixed (GPT).** Every cooling and air-handler unit is a motor candidate (`motorsFor`); the 25% allowance is then taken per leg. Test: 3,000 VA 120 V cooling on A + 2,400 VA 240 V cooling → 125 A. |
| R6-2 | Existing checked the heavier leg in one mode only, against Standard-method demand. | **Fixed (GPT).** `existing()` works out the heavier leg for every HVAC mode. Each Table 120.83 group's reduction (40% existing, 50%, 80%) is spread proportionally over that group's 120 V loads. The highest heavier leg sets the **service size** for Existing and the adequacy check. Test from round 5: 99 A total, 2,500 VA 120 V on one leg on a 100 A service → heavier leg **104 A** (was 110 A on Standard demand), still too small. Over 600 A on a leg → provisional. |
| R6-3 | Optional's leg warning used Standard demand and one mode. | **Changed (GPT).** `optional()` estimates the heavier leg per mode at Optional demand (general load at its 8 kVA/40% ratio, HVAC at the 120.82(C) percentages). When that estimate needs a larger service, a warning gives the amps and the result is **provisional**. The total is unchanged, so D2 still matches. |
| R6-4 | Several heat pumps under one interlock tick could drop real coincident load (J7). | **Fixed (GPT).** When more than one compressor or strip unit is entered with the interlock ticked, the interlock is ignored (compressor + strips both count) and the result is provisional: "Multi-unit heat-pump interlocks need a system-by-system review". |
| R6-5 | Invalid inputs were accepted silently: new area above total area, new circuits above total, negative or non-numeric ratings, Qty 0 or fractional, EV with only a setpoint and no EMS box. | **Fixed (GPT).** `inputProblems()` makes each of these provisional with a reason. |
| R6-6 | Note 4 could combine two separate ranges. | **Fixed (GPT).** The box now reads "Confirm one cooktop and one or two wall ovens share a branch circuit in the same room (Note 4)" and sets `cookVerified`. Note 4 applies only when confirmed; fewer than 2 or more than 3 units → provisional. Editing, adding or removing a cooking item un-ticks it. Same pattern for 120.53: editing appliances un-ticks `rated53`. New Excel row `dw.cookVerified`. |
| R6-7 | Primary space heat had no voltage or leg, so 120 V space heaters never reached the neutral. | **Superseded in round 7 (R7-2):** space heaters are now a list with 240 V and Leg per row. GPT's original fix: **Fixed (GPT).** New "Space heaters are 240 V only" tick (default ticked) and "120 V space-heater leg" (Auto / A / B); Excel rows `hv.spaceV240`, `hv.spaceLeg`. Several 120 V heaters entered as one total → provisional. Test: one 2,400 VA 120 V heater on A → neutral 41 A. |
| R6-8 | Spreadsheet: bad numbers, unknown units, bad 240 V or Leg values and bad quantities were read with a guess and no flag. | **Fixed (GPT); clearing fixed by Claude.** Each becomes an import warning and makes the result provisional. GPT stored them in one job-wide list that never cleared, so the result stayed provisional after the user corrected the entry. **Claude** tied each warning to its row (`importIssue`) or field (`importIssues[field]`); editing that entry clears it. Skipped heating and cooling rows clear on any heating and cooling edit. |
| R6-9 | Older saves with Note 4 ticked. | **Claude.** After R6-6, those opened unticked and provisional. Saves and spreadsheets without `cookVerified` that had Note 4 ticked now count as confirmed. A new spreadsheet with the confirmation set to No stays unconfirmed. |
| R6-10 | Phone tabs overflowed at 390 px. | **Fixed (GPT).** Tabs wrap; checked by screenshot. |

### Round 7 (Claude, user request): several electric heat sources; phone list layout

| # | Change | Detail |
|---|---|---|
| R7-1 | **Electric heat is now four tick boxes**, not one dropdown: Heat pump, Central electric furnace / strips, Electric thermal storage, Space heaters (baseboard, wall, bath). Any combination; none = gas heat. | Stored as `hvac.heatSrc = {heatpump, furnace, storage, space}`. Each ticked source shows its list: `hvComp` + `hvSupp`, `hvHeat` (furnace only now), **`hvStore` (new list for thermal storage)**, `hvSpace`. Equipment of an unticked source is kept in the job but not counted, and not written to Excel. |
| R7-2 | **Space heaters are one list.** | The old "Separately controlled space heaters" type (one total VA + number of units + 240 V tick + leg + new tick) and the old "Other electric heat" list are merged into `hvSpace`, with Qty, VA, 240 V, New and Leg per row. The 4-or-more count is the sum of Qty. Several 120 V heaters are now placed on the legs one by one, so GPT's R6-7 provisional reason ("multiple 120 V space heaters entered as one total") is gone. |
| R7-3 | **Standard:** all ticked heat sources run together in heating; heating vs cooling stays noncoincident (120.60). | Interlocked heat pump (one unit): two heating modes, compressor + other sources and strips + other sources. Labels list the sources, e.g. "Heat pump compressor + supplemental heat + electric furnace / strips + space heaters". |
| R7-4 | **Optional 120.82(C):** each ticked source at its own percentage, **added together** into one heating option, compared with cooling at 100%. | Heat pump compressor 100% + strips 65% (interlocked: larger of the two, J1); central furnace 65%; thermal storage 100%; space heaters 65%, or 40% for 4+ units. Air handler at 100% added to each option (J3). **J17** below. |
| R7-5 | **Existing 120.83:** new furnace and heat-pump strips at 80% (central resistance heat); new storage and space heaters at 50%. | Unchanged rule; the 50% line is now labeled "New heating or cooling other than central resistance heat (\<mode\>)". |
| R7-6 | **Old jobs, PDFs and spreadsheets convert automatically** (`LC.normHeat`, used by the engine and the load path). | heatType → the matching tick; storage rows move from `hvHeat` to `hvStore`; space-heater total T with N units → one row, Qty N × T/N VA, with its 240 V, leg and New; an old "Other electric heat" list ticks Space heaters. GPT's audit inputs (which use `heatType`) go through the same conversion. Old spreadsheets keep the old 240 V default for a blank air-handler voltage. |
| R7-7 | **Air handler 240 V default:** 240 V when a heat pump, furnace or storage is ticked; 120 V otherwise (gas furnace blower, or space heaters only). | Before, "space heaters" as the heat type also defaulted it to 240 V. |
| R7-8 | **Excel:** `hv.heatType`, `hv.heat`, `hv.units`, `hv.heatNew`, `hv.spaceV240`, `hv.spaceLeg` rows are replaced by four Yes/No rows `hv.src.heatpump`, `hv.src.furnace`, `hv.src.storage`, `hv.src.space`, and a new list ID `hvstore`. | The old rows are still read. |
| R7-10 | **The separate "Other electric heat" section is gone.** | Its loads (baseboard, wall, bath heaters running with the main heat) are space heaters: tick Space heaters with the other sources. Year-round heat such as heat tape, snow-melt mats, sauna, pool or spa heaters is not space heating; enter it under Other loads, where it always counts at 100% and isn't dropped when cooling governs. |
| R7-9 | **Phone list layout.** | On phones the × sat in a 36 px column but was 40 px wide, so every row ran 4 px past the card and the × was clipped. Lists with many columns (EV charger on the Existing tab) squeezed the nameplate box to nothing. Now: the × sits on the name line; value columns share the second line equally; header labels are bottom-aligned, start where the input text starts, and tick-box labels are centred on one line; number spinners are hidden in lists; gaps tighten under 380 px. Measured at 320, 360, 375, 390 and 430 px: no overflow, every label within 6 px of its box's centre. |

### Round-7 closeout (GPT review of `0293eec`; fixes by Claude)

| # | Finding | Disposition |
|---|---|---|
| R7-11 | A converted old job with several 120 V space heaters entered as one total is split equally, which can understate the neutral and the heavier leg. | **Fixed.** `normHeat` marks that row (`importIssue`) when there was more than one heater and they were 120 V. The result is provisional ("Space heaters were converted from one N VA total for U heaters at 120 V. Enter each heater's rating and leg") until the row is edited. One heater, or 240 V heaters, aren't flagged: an equal split doesn't change the legs there. |
| R7-12 | A typo in a spreadsheet heat-source Yes/No cell was read as No and silently switched that heating off. | **Fixed.** Any filled Yes/No cell (heat sources and the other Yes/No rows) that isn't Yes/No/Y/N/True/False/X/1/0 gives an import warning: "…is not Yes or No; read as No". The job is provisional until a heat-source tick (or that field) is changed in the form. |
| Tests | `load-calc-audit.mjs` now has **186 checks**: GPT's 172, six mixed-source checks (Standard and Optional mixed house, interlocked heat pump + storage both methods, Existing furnace 80% / storage 50%, unticked source ignored), and eight for R7-11 and R7-12. All pass. | Also rechecked in the browser: old save with 4 × 120 V heaters provisional → final after entering a rating; spreadsheet "Yse" provisional → final after ticking Heat pump. Annex D, tsaielectro, PowerEstimator, example house, round 4–7 cases, Excel and PDF round trips, phone layout at 320–430 px: unchanged. |

### Round 8: NFPA 70-2026 code-book rulings (read by ChatGPT; implemented by Claude)

ChatGPT read the 2026 text for each item in Section 7a and gave a ruling. What changed:

| # | Ruling | What the calculator does now |
|---|---|---|
| C1, C2, C6, C8, C13 | Match the code. | Unchanged. Table 310.12 lookup stays blank above 400 A. |
| C3 120.53 | Eligibility is per appliance: 500 W or ¼ hp or more on the nameplate. 696 VA isn't a code threshold. 100% unless confirmed. | **Each appliance row has a "500 W+" tick** (Standard tab only). Four or more ticked → those at 75%, the rest at 100%. The single global confirmation box and the VA filter for eligibility are gone. Older saves and spreadsheets with the global Yes are converted to per-row ticks using the old VA filter, so their results don't change. Picking a different catalog item unticks the row. Excel Inputs has a new column, "500 W / ¼ hp (Yes/No)", before Notes. A sheet without it reads as before. When four or more rows could qualify and fewer than four are ticked, a warning asks for the ticks. |
| C4 120.54 | Table 120.54: 1–2 dryers 100%, 3–5 80%, 6 75%, 7 65%, 8 60%, 9 55%, 10 50%, 11 47%, 12–23 47% less 1 point per dryer over 11, 24–42 35% less 0.5 point per dryer over 23, 43+ 25%. A dryer that is present with an unknown nameplate is 5,000 VA. | `dryerPct` follows the table, so three dryers now take 80% (before, 100% up to four). A named dryer row with no VA counts 5,000 VA in all three methods. The result is provisional ("A dryer has no nameplate rating…"). A blank row with no name is ignored. |
| C4 Table 120.55 | Column C is the default for every unit over 1¾ kW. Note 3 (Columns A and B, added) is an alternative. Don't auto-split A/B/C. The cooktop + ovens rule is **Note 6**. Note 4 is a single range branch circuit; Note 5 is one wall oven or counter unit. | With large (over 8¾ kW) and smaller units mixed, the calculator works out Column C for all of them and the Note 3 split, and uses the larger. This is the conservative choice, labeled in the detail. A or B units on their own still use Note 3 as before. Every "Note 4" reference (engine, UI, Excel labels, warnings) is now "Note 6". Over 12 units in a column stays provisional. |
| C5 120.57 | 7,200 VA is a fallback, not a floor: use the nameplate, and 7,200 VA only for a charger that is present with an unknown rating. A blank placeholder row is no charger. 120.83(3)(e) uses the nameplate. | `evseVA`: nameplate if entered, otherwise 7,200 VA. A row counts when it has a rating, setpoint or name (`evOn`). A 16 A charger is now 3,840 VA, where it was 7,200. On the Existing tab, a charger with no nameplate makes the result provisional. |
| C7 120.6 | The noncoincident-load section is **120.6**, not 120.60. 25% of the largest motor is right. Don't assume all heating excludes all cooling unless the controls support it. | Cited as 120.6 (line ref, basis text, UI). A new printed assumption appears whenever both a heating and a cooling mode exist: "heating and cooling do not run at the same time… (120.6). Confirm the controls prevent it." |
| C9 120.82(C) | Use the largest of the 120.82(C) alternatives. Thermal storage can't be combined. Interlocks only on documented controls. The air handler is counted once per mode it runs in. Count actual independently controlled units. Mixed independent sources aren't covered: provisional, use Standard or get the AHJ's agreement. | Heating alternatives are grouped: (1) heat pump, with or without supplemental heat; (2) **electric space heat**: furnace / strips and space heaters together, at 65% for fewer than four separately controlled units or 40% for four or more, counting furnace and heater units together; (3) thermal storage at 100%. One group: as before. **More than one group:** their sum is used and the result is provisional ("Mixed heat sources are not covered by one 120.82(C) alternative"). Air handler: unchanged (J3). |
| C10 120.83 | The factors match. The code doesn't set the order for the first 8 kVA, so keep ours and label it a conservative allocation. HVAC is chosen by the **larger connected** A/C or space-heating load. Show that comparison, and flag another mode that gives a higher demand or a heavier leg. New ducted heat-pump strips are 80%. | The "percentages from summaries, verify" warning is replaced by a note that the fill order (existing first) is a conservative allocation. The governing mode is now the one with the larger connected heating or cooling VA (before: the larger result after the percentages). The detail lists connected and result for each mode. A warning appears when another mode gives a larger result. The heavier-leg check still uses the worst mode, as before. Strips stay at 80%. |
| C11 120.61 | Keep the per-leg maximum. Unknown legs make permit use provisional. Keep 81 A as the printed D1(b) benchmark; the printed example combines allowances across legs. | Neutral method unchanged (78 A on D1(b), recorded below). **Existing tab with an existing service rating entered:** any 120 V load left on Auto makes the result provisional ("Set the actual panel leg…"), so adequacy isn't reported from a guessed layout. Standard and Optional print the assumption "120 V loads without a set leg are placed by the calculator…". |
| C12 120.7, D15 | Controlled loads only: substitute the setting. With mixed monitoring, use the minimum operating current. The 80% cap applies to the monitored OCPD. Mark shared or whole-service cases for manual review. | Unchanged model: per-charger setpoints with the listed-system tick. The tick and hint now say "for that charger". The old advice to enter several chargers as one row with a shared setpoint is removed. When setpoints are used, a printed note says shared or whole-service systems aren't modeled and need separate review. |
| Exports | Make the unresolved HVAC and neutral assumptions visible. | The assumption notes above are ordinary warnings, so they print on the PDF and in the Excel results sheets. |
| Tests | — | `load-calc-audit.mjs` now has **227 checks**: 186 before, 33 for round 8, and 8 for Annex D2(b). One older check now sets its 120 V load on leg A, because Auto legs on an existing-service check are now provisional. |

### Round 9: GPT review of `1d2221a` (fixes by Claude)

| # | Finding | What the calculator does now |
|---|---|---|
| R9-1 | 120.6: heating and cooling were always treated as unable to run together. 10,000 VA heat with 9,600 VA A/C could be undersized. The Optional hint still said thermal storage is added to other heat. | **New question under Heating and cooling: "Can heating and cooling run at the same time? (120.6)"**: Not answered / No (one system, or controls prevent it) / Yes or not sure. Shown whenever there is cooling and some electric heat. **Not answered:** only the larger counts, as before, and the result is **provisional** in all three methods. **No:** only the larger counts; a printed note says it was confirmed. **Yes:** every heating mode carries the cooling too. Standard and Existing run those combined modes; in Optional the heating option takes the cooling as well. In the test case: Standard 16,925 VA / 100 A (No) against 26,925 VA / 125 A (Yes); Optional 17,800 against 24,300 VA. The example house and the D2(b) test answer No (one heat pump; the printed example omits the heater). Old saves have no answer, so they open provisional until it is chosen. Excel: new row `hv.together` (Yes / No / blank). The Optional hint now says thermal storage can't be combined with another option, and a mix is added up and provisional. |
| R9-2 | 120.82(C)(4)–(5) count separately controlled units, not pieces of equipment. Four baseboards on one thermostat took 40%. | **New field "Separately controlled electric space-heat units (thermostats)"**, shown when a furnace or space heaters are ticked. 40% needs four or more entered; blank or fewer than four uses 65%. The detail says "separately controlled units not entered" when blank. A warning explains the 65% when the equipment count is four or more and the field is blank. Four 2,500 VA baseboards: 6,500 VA blank or 1 unit; 4,000 VA with 4 entered. Old saves whose heat type was "separately controlled space heaters" with a unit count carry that count into the field (D2(a) stays 19,680 VA). Excel: new row `hv.ctrlUnits`. |
| R9-3 | 120.53: old files with the global confirmation auto-ticked appliances that pass the VA filter. Four 600 VA appliances that may each be 300 W got 75%. | Migration ticks nothing. Old files with the global Yes open with every appliance unticked (100%) and a warning: "This job is from an older version that confirmed 120.53 ratings once… Tick 500 W+ on each appliance…". The warning goes once four are ticked (or any tick is changed). The engine no longer reads the old flag for eligibility. |
| R9-4 | 120.7: one "listed system" tick didn't say what the system monitors. The Existing hint said EVSE counts at 100%. | The tick is replaced by **"Load management for the setpoints (120.7)"**: None or not known / listed system monitoring and controlling only the chargers / listed system that also monitors other loads (panel or whole service). **Setpoints are used only for the chargers-only system.** For the second, chargers count at nameplate, the result is provisional ("needs manual review"), and a note gives the 120.7 basis (minimum operating setting, 80% of the monitored overcurrent device) that isn't modeled. Old saves with the tick open as "None" (setpoints ignored, with a warning) until a type is chosen. Excel: `ev.pcs` replaces `ev.ems` (an old `ev.ems` row is read and ignored). The EV hint now follows the method; on the Existing tab: existing chargers are existing load (40% past the first 8 kVA), new chargers in the 80% class past the first 8 kVA. |
| R9-5 | A 120 V room A/C on Auto gave a neutral with no Auto-leg note. Planned leg assignments weren't distinguished from estimates. | The Auto-leg note now includes 120 V cooling, space heaters and air handlers. The neutral line (screen, PDF notes, Excel note) now says either "legs as entered (planned panel layout)" or "legs estimated for N of M 120 V load(s) (Auto); not a planned panel layout". |
| R9-6 | Handoff wording: round 8 called branch-only; D2(a) row said the 2026 figure wasn't found. | Fixed (top of this file; Section 9a). |
| Tests | — | `load-calc-audit.mjs`: **250 checks**. 227 before; 3 changed for the new rules (Existing mode test and D2(b) answer "No"; the old 120.53 confirmation now gives 100%); 23 added (120.6 in all methods, controlled units, 120.53 legacy, 120.7 system types, Auto-leg note for 120 V A/C, leg basis). |

### Round-9 review (GPT on `6405f0d`) and fixes by Claude

| # | Finding | What the calculator does now |
|---|---|---|
| R9-7 must | Optional showed heating + cooling run together as a final 120.82(C) result (storage 8,000 + A/C 9,600 → 25,800 VA, final). Existing labeled the combined case as the 120.83 larger-connected-load result. | **Optional:** whenever heating and cooling are added together (answer Yes, or unanswered), the combined figure is kept as a planning estimate and the result is provisional ("Heating and cooling together are not one 120.82(C) option"). A warning gives the 120.82(C) largest-option-alone result for comparison and points to Standard or the AHJ. **Existing:** the same, with the 120.83 comparison result alone shown separately. The detail no longer says "has the larger connected load" in the combined case; it says "a planning estimate, not the 120.83 larger-connected-load comparison". Standard counting both is final, since 120.6 only permits leaving the smaller out. |
| R9-8 must | The 40% count accepted impossible and invalid entries (one furnace with 4, 4.5 or "4x"); the workbook turned "4xyz" into 4. | The count must be a whole number from 1 to the heating units entered (furnace and space-heater rows, by Qty). Anything else keeps 65%, the result is provisional ("Separately controlled units entry is not valid"), and a warning says why. The hint says to enter a heater with several separately controlled sections as one row per section. Excel: the count is read as entered, not number-parsed; a non-whole number gives an import warning. |
| R9-9 must | A charger row with Qty 2 and a shared 7,680 VA limit counted 15,360 VA with no flag. The monitored OCPD and 80% ceiling weren't captured. "Also other loads" with no setpoint read as checked. | For a chargers-only system there are two new fields. **"For a row with Qty over 1, the setpoint is":** each charger's own limit (per charger) or one limit shared by the row (counted once: 7,680 VA). Unanswered with Qty over 1 counts each charger and is provisional. **"Overcurrent device the system monitors (A)":** each setting is checked against 80% of it, and a setting above that is provisional. When blank, a note asks for it where the system provides overload protection. "Also other loads" with no setpoint now says: nameplate only, no load-management credit, the system itself not checked. Excel rows: `ev.share` and `ev.ocpd`. |
| R9-10 should | Keep the unanswered 120.6 state provisional but count both. "No" should record its basis; equipment changes should require reconfirmation; "one system" alone isn't a basis. | Unanswered now counts both (a conservative preview) and stays provisional. "No" is split into **"No: interlock or controls"** and **"No: unlikely (finding)"**, with a **basis** text field printed with the result ("Basis recorded: …", or a request to record it in the job notes). Each answer is tied to a fingerprint of the heating and cooling equipment (sources, interlock, every row's VA and Qty). Any change makes it stale: both are counted, the result is provisional, and the screen says to answer again. Round-9 saves that said only "No" open unanswered. The example house answers "interlock" with its basis. |
| R9-11 should | A migrated control count should be a suggestion; changing the heaters should invalidate a confirmed count. | Counts carried from the old "separately controlled space heaters" type are marked as a suggestion: 65%, with a note "carried over from an older file: confirm the count", until the field is retyped. A confirmed count is tied to a fingerprint of the furnace and space-heater rows, and changing them returns it to 65% with a note. D2(a) in the regression scripts now enters its 5 units explicitly (19,680 VA). |
| R9-12 should | EV hint and Excel row note still mentioned the old tick; the parser accepted "Chargers only?". | Hint and Excel note name the selector. Choice cells (`ev.pcs`, `ev.share`, `hv.together`) must match a listed choice exactly, with case and extra spaces ignored. Anything else gives an import warning and reads as None or unanswered. |
| R9-13 note | Existing should say "actual panel legs as entered", not "planned panel layout". | The Existing tab now uses "actual panel legs as entered" (or "legs estimated … not the actual panel legs"). Standard and Optional keep "planned panel layout". |
| Exports | — | An answer or count that went stale (equipment changed) is not exported as current. The re-imported job asks again, from Excel or PDF. |
| Tests | — | `load-calc-audit.mjs`: **287 checks** (250 before plus 37 for this review). Annex D, tsaielectro and PowerEstimator unchanged (regression scripts answer the 120.6 question as the printed examples do). Excel and PDF round trips unchanged except the stale-answer wording. Phone 320–430 px: no overflow. |



### Round 10: GPT review of `4ea7150` and fixes by Claude

| # | Finding | What the calculator does now |
|---|---|---|
| R10-1 must | The Excel writer number-parsed the controlled-units count, so "4xyz" was exported as 4 and gave 40% after a round trip. | The writer exports the count and the monitored device rating as entered (a whole number as a number, anything else as text). Re-imported, "4xyz" stays invalid: 65%, provisional. Browser writer-to-import test added. |
| R10-2 must | An edited workbook renewed a stale "No": the sheet carried no record of the equipment, and import restamped it. | Hidden rows `hv.togetherKey`, `hv.noteKey` and `hv.ctrlKey` carry the equipment record. Import compares it with the sheet's equipment, so an edit to the HVAC rows asks again. A sheet answer with no record row reads as given for other equipment: asked again. In-app saves with the older key format are restamped. |
| R10-3 must | The Optional "largest option alone" figure was a sum (furnace + storage + A/C → 22,700 VA). The combined line was still labeled "largest option". | The comparison is the largest single 120.82(C) option: cooling, or one heating alternative alone, plus the air handler. When heat is from more than one alternative, or heating and cooling are added together, the line is "Heating / A/C (planning estimate, not one 120.82(C) option)" with that basis, on screen, in the PDF and in Excel. The two warnings (mixed heat, together) are merged into one. |
| R10-4 must | The 80% check was per row and accepted "50abc" as 50 A; two 32 A rows on one 50 A device passed. Whether the system provides overload protection wasn't asked. | New question: "Does the system provide overload protection for the device it monitors?" Unanswered → provisional. Yes → the device rating must be a positive whole number (else provisional), and the settings of all setpoint rows are added (per charger, or once for a shared row) and checked against 80% of the device; over → provisional. All setpoint rows are taken as on one device (stated in the warning). No → setpoints used, no 80% check. Excel rows `ev.overload`, `ev.ocpd` (as entered). |
| R10-5 should | "No" without a basis gave a final result (125 A → 100 A on an empty "unlikely"). Old notes carried forward to new equipment. | "No" without a basis is provisional. The basis has its own equipment record (`noteKey`): after an equipment change, an old basis doesn't count until edited or retyped, and the screen says so. The fingerprint now includes row names (a rename and a replacement look the same) and skips rows of unticked heat sources; VA, Qty, sources and the interlock are in it as before. |
| R10-6 should | Standard could count a reversible heat pump twice on "Yes" (4,500 heat + 4,000 cool = 8,500, final). | Heat pump + cooling + "Yes" is provisional until "The cooling equipment is separate from the heat pump" is ticked (shown with a heat pump and cooling), or the answer is changed to No. Excel row `hv.hpCoolSeparate`. |
| Tests | — | `load-calc-audit.mjs`: **313 checks** (287 before; existing fixtures give a basis or answer the overload question; 26 added). New browser test: 21 checks covering the Excel writer to import, edited and record-less workbooks, the EV question, the heat pump tick, the planning label and old key formats. Annex D, tsaielectro, PowerEstimator and the earlier browser scripts unchanged. Phone 320–430 px: no overflow. |


### Round 11: GPT final review of `42c785a` and fixes by Claude

| # | Finding | What the calculator does now |
|---|---|---|
| R11-1 must | Loading a file could make an old confirmation current: a workbook with a nonempty, unrecognized record was restamped, and old browser or PDF saves were restamped without checking. The basis carried over to a different answer, and the separate-cooling tick carried over to a replaced A/C. | The parser turns any record that isn't in the current format into "unconfirmed" (`!sheet`). Migration restamps a pre-round-10 key only when the round-9 algorithm rebuilds it exactly from the saved equipment (`LC.legacyKeys`); otherwise the answer is kept as a suggestion (`!old`): both counted, provisional. The basis record includes the answer (`LC.noteKey`). The separate-cooling tick has its own record (`sepKey`, Excel row `hv.sepKey`). Stale records stay stale through Excel and PDF, and the example house is confirmed for its own equipment. |
| R11-2 must | One heat pump's changeover rule excluded independent heat: heat pump 4,500 / 9,600 VA plus a 10,000 VA furnace, "No", gave 20,550 VA / 100 A, final. | With a heat pump and other electric heat, the cooling mode is cooling plus the independent heat. Each mode counts the reversing compressor once and recomputes the motor allowance, heavier leg and neutral. The fixture gives 26,925 VA / 125 A. A warning explains it, and the 120.6 question says "No" must cover every load left out. One heat pump alone and independent A/C + furnace are unchanged. |
| R11-3 must | A job-wide "shared" answer applied to every Qty-2 row (15,360 VA, final, checked at 64 A). A setting changed the Existing 120.83 result and its adequacy (29,416 VA / 123 A not adequate → 23,272 VA / 97 A adequate). | Setpoints need the listed system and its settings documented for these chargers (`evDoc`). The documentation is tied to the charger rows and the load-management answers (`LC.evKey`; Excel rows `ev.doc` and hidden `ev.key`). Without it, or after any change, the chargers are at nameplate. "Shared" covers one Qty-over-1 row only; with more, each charger is counted at its setting and the result is provisional. The overload answer says whether all chargers are on one monitored device (summed 80% check) or on more than one (manual review). Existing always uses nameplate for 120.83 and its adequacy, and shows the 120.7 figure separately, for information. |
| R11-4 should | Named equipment with blank ratings dropped out silently (4,925 VA, final). | A named row with no rating is provisional ("Equipment with no rating: …"). New and untouched rows have no name and show an example as grey placeholder text. Older saves lose the example name only on rows left blank (state version `v: 11`). |
| R11-5 should | Note 6 was accepted for two wall ovens and no cooktop (9,600 VA, final, instead of 10,400 VA), and used for the service. | The service always counts each cooking unit. The tick now shows the Note 6 branch-circuit load in a warning, worded as a branch-circuit figure. **Changed baseline:** "Cooking cites Note 6 for cooktop + ovens" now checks the warning, not the service line. |
| R11-6 should | Record the permitting authority and the confirmed NEC edition; a 2026 worksheet isn't a permit result where 2023 governs. | New job fields: "Permitting authority (AHJ)" and "NEC edition the AHJ enforces", in the PDF and Excel. An edition other than 2026 makes the result provisional. A blank edition gives a warning. |
| Tests | — | `load-calc-audit.mjs`: **341 checks**. That is the 313 baseline plus 28 new reproduction and safe-path checks. Baseline inputs were adjusted only where a new required entry applies: the EV documentation on chargers-only fixtures, and "Yes, one device" for the renamed overload choice, with a new check that a bare "Yes" stays unanswered. One baseline expectation changed by design (Note 6, above). New browser test `tests/round11-browser.cjs` (25 checks); `tests/round10-browser.cjs` (21) is now in the repo too. The Annex D, tsaielectro and PowerEstimator figures and the example house (56,265 / 45,100 / 31,512 VA) are unchanged. Phone 320–430 px: no overflow. |

---

## 4. How each method is calculated now

### 4.1 Standard method (`standard()`)

1. **General lighting (120.41):** 2 VA/ft², plus small-appliance circuits (minimum 2) and laundry circuits (**minimum 1**) at 1,500 VA each. Then **Table 120.45**: first 3,000 VA at 100%, 3,001 to 120,000 VA at 35%, remainder at 25%.
2. **Fastened-in-place appliances (120.53):** each row has a **500 W+** tick for a nameplate of 500 W or ¼ hp or more (round 8). When four or more are ticked, those are taken at 75%; the rest stay at 100%.
3. **Dryers (120.54):** each at the larger of 5,000 VA or nameplate (5,000 VA and provisional when no nameplate is entered), then the **Table 120.54** factor for the count (1–2 at 100%, 3–5 at 80%, 6 at 75%, … 43+ at 25%).
4. **Cooking (Table 120.55):** units of 1¾ kW or less at nameplate. Over 1¾ kW to under 3½ kW uses Column A, 3½ to 8¾ kW uses Column B (Note 3), and over 8¾ kW uses Column C with Notes 1 and 2. When units over 8¾ kW are mixed with smaller ones, the larger of Column C for all units over 1¾ kW and that split is used (round 8). Note 6 applies only when the user confirms one cooktop and one or two wall ovens on one branch circuit in the same room (R6-6); outside 2–3 units the result is provisional.
5. **Heating versus cooling (120.51, 120.6), by operating mode.** Round 9: the user answers whether heating and cooling can run at the same time. Unanswered: provisional. Yes: each heating mode includes the cooling (the modes below then always carry both).
   - **Heating (round 7):** every ticked heat source (heat pump compressor + supplemental, furnace / strips, thermal storage, space heaters) runs together in one heating mode. When the heat pump is **interlocked**, there are two heating modes instead, compressor-only and supplemental-only, each with the other ticked sources. With more than one compressor or strip unit, the interlock is ignored, both count and the result is provisional (R6-4).
   - Cooling mode: the cooling rows.
   - The **air handler / furnace is added to every mode**, and is its own mode when nothing else exists (gas furnace blower).
   - **Which mode governs (round 5):** each mode is run through the whole result: its VA, 25% of the largest motor, and the per-leg loading (step 9). The mode with the highest heavier-leg current governs; ties go to the higher (mode VA + 25% motor) score, then to the earlier mode.
6. **25% of the largest motor (120.50):** the largest single unit among the appliance and other-load motors and the governing mode's motors. Those are the air handler / furnace, plus the A/C compressor or the heat pump compressor when that mode includes it.
7. **EV chargers (120.57):** nameplate, at 100%; 7,200 VA only when no nameplate is entered (round 8). The setpoint (120.7) replaces it only when the "listed load-management system" box is ticked.
8. **Other loads:** at 100%. A Motor tick puts the row into the largest-motor comparison.
9. **Heavier leg (added after round 4, from Annex D Example D1(b)):** 240 V loads split evenly across both legs. Each 120 V load goes on its set leg (A or B, round 5). Rows on Auto go largest first onto whichever leg is lighter. Each leg's current = (total − 120 V loads − motor line) ÷ 240 + that leg's 120 V loads ÷ 120 + 25% of the largest motor on that leg (240 V motors count on both legs). When the heavier leg is above total ÷ 240, the difference goes in as a line "Heavier leg: 120 V loads on separate legs", so total ÷ 240 equals the heavier leg. D1(b): Leg A 96 A, Leg B 101 A, 110 A service, the same as the 2026 printed figures.

### 4.2 Optional method (`optional()`)

1. **General load (120.82(B)):** 2 VA/ft², plus 1,500 VA per small-appliance and laundry circuit (laundry minimum 1), plus the nameplate of cooking, dryers (no 5,000 VA minimum), appliances, motors and other loads. **First 8 kVA at 100%, remainder at 40%.**
2. **Heating and cooling (120.82(C)), the largest of:**
   - Cooling at 100%.
   - **Heating (round 8): the 120.82(C) alternative for the heat in the house** (J17):
     - heat pump: with no supplemental heat at 100%; with supplemental, compressor 100% + supplemental 65%; interlocked, the larger of compressor or 65% of supplemental (J1);
     - electric space heat: central furnace / strips and space heaters together, at 65%, or 40% when four or more separately controlled units (thermostats) are entered (round 9; equipment Qty doesn't count);
     - thermal storage at 100%.
     - When the house has heat from more than one of these alternatives, their sum is used and the result is provisional (use the Standard method or get the AHJ's agreement).
   - "Air handler / furnace only" when there's no electric heat or cooling.
   - The air handler / furnace is added at 100% to every option (J3).
3. **EV chargers (120.82(D)):** at 100%, nameplate (7,200 VA when none is entered), or the setpoint (J2).

**Optional:** Annex D's Optional examples (D2) divide the total by 240 V, and the calculator does the same, so it matches them. It estimates the heavier leg per HVAC mode at Optional demand; when that needs a larger service, it warns and marks the result provisional (R6-3).

**Existing:** total ÷ 240 as in D2, but the service size and adequacy check use the larger of that and the heavier leg across all modes, with each Table 120.83 group's reduction spread over its 120 V loads (R6-2).

### 4.3 Shared

- **Amps:** VA ÷ 240, rounded per 120.5.
- **Service:** at least 100 A (230.79(C)). Standard sizes run from 100 A to 600 A.
- **Conductors:** Table 310.12 (83%, 75 °C).
- **Warnings shared by all methods (`commonWarn`, `overWarn`, `assumeWarn`):** laundry entered as 0, setpoints ignored without the load-management box, setpoint above nameplate, Qty over 200. Printed assumptions (round 8): heating and cooling noncoincident (120.6) when both exist; 120 V loads on Auto legs (Standard and Optional); setpoints are per-charger, shared or whole-service systems not modeled.
- **Provisional (`finish()`, `inputProblems()`):** blank living area, Qty over 200, cooking outside Table 120.55, Note 6 unconfirmed or outside 2–3 units, over 600 A, invalid inputs (R6-5), multi-unit interlock (R6-4), uncorrected spreadsheet warnings (R6-8), Optional heavier leg needing a larger service (R6-3); round 8: dryer with no nameplate, Optional heat from more than one 120.82(C) alternative, Existing EV charger with no nameplate, Existing service check with 120 V loads on Auto legs. A provisional result is labeled as such everywhere and skips the existing-service check.

---

## 5. NEW: service neutral (120.61)

The neutral is computed inside `standard()` as `res.neutral`. It's shown in all three methods, labeled "Standard-method demand", and appears in the PDF and in every Excel results sheet. What goes on the neutral:

| Load | On the neutral |
|---|---|
| General lighting, small-appliance and laundry (Table 120.45 demand) | 100% |
| Fastened-in-place appliances on 120 V | Their 120.53 demand share (75% when that factor applies) |
| Appliances and other loads marked **240 V** | 0 |
| Cooking (Table 120.55 demand) | **70%** (120.61(B)) |
| Dryers (120.54 demand) | **70%** |
| Air handler / furnace with its 240 V box unticked (default when electric heat is "None") | 100%, in whichever mode governs |
| Other HVAC: compressors, strips, ticked air handlers | 0 (240 V) |
| EV chargers | 0 when 240 V is ticked (the default). When unticked (120 V), their 120.57 value at 100%. |
| 25% of the largest motor | Added only if that motor is on 120 V |
| Other loads on 120 V | 100% |

**Changed after round 4:** the loads that use both legs (lighting and receptacles, plus ranges and dryers at 70%) are divided by 240 V. 120 V loads are placed on legs as in Section 4.1 step 9. The neutral takes the heavier leg's 120 V load ÷ 120 V. Each leg includes 25% of the largest 120 V motor on that leg (round 5). It's the maximum over all HVAC modes, which need not be the mode that governs the service (round 5). **Above 200 A, the part over 200 A is taken at 70%** (120.61(B)(2)). Cooling and other-heat rows now have a 240 V box too, ticked by default, so a 120 V room A/C or bath heater can be marked.

**The 240 V flag:** appliance, other-load, EV and air handler rows have a **240 V** tick box. Defaults when untouched: EV ticked; air handler ticked when a heat pump, furnace or thermal storage is ticked, else unticked (gas furnace blower, or space heaters only; R7-7); space heaters and cooling ticked; appliances and other loads unticked unless the name contains "240 V". (Round 4 removed the old name match on water heater, pool, spa and so on.) Picking a catalogue item resets the box to its default.

Example house: (6,290 + 70% × 7,930 + 70% × 5,600) ÷ 240 = 65.7 A, plus the heavier leg's 120 V loads (dishwasher 900 and disposal 675 at 75%, with the microwave's 1,125 on the other leg), 1,575 + 25% × 900 = 1,800 VA ÷ 120 = 15 A, giving **81 A**. The water heater row is explicitly 240 V and left out.

**Questions for you:**
- **N1.** Is it right to base the neutral on Standard-method demand while the service is sized by the Optional method?
- **N2.** Are the 240 V assumptions for EV chargers and HVAC acceptable?
- **N3.** Does the 70% rule over 200 A still read this way in the 2026 text?
- **N4.** Should a gas furnace blower count on the neutral when cooling governs?

---

## 6. NEW: existing dwelling (120.83), the third tab

**Inputs:**
- Every list row gets a **New** tick box in this tab, the heating and cooling rows included.
- Space heaters get a "These space heaters are new" tick box.
- Dwelling: **"Of which new floor area (ft²)"**, the part of the living area that is new, and **"Existing service rating (A)"**, used for an adequate / too small check.

**Table 120.83 as implemented.** Confirmed against the 2026 text in round 8 (C10).

| Load | Percent |
|---|---|
| First 8 kVA of existing + new load | 100% |
| Remainder of existing load | 40% |
| New EVSE | 80% |
| New central electric resistance space heating | 80% |
| All other new load | 50% |

**How the calculator applies it (`existing()`):**
- **Existing load (E):**
  - Existing floor area × 2 VA.
  - All small-appliance and laundry circuits × 1,500 VA (treated as existing).
  - Nameplate of existing cooking, dryers, appliances and other loads.
  - Existing EVSE at nameplate (or the setpoint). With no nameplate, 7,200 VA is used as an estimate and the result is provisional (120.83(3)(e), round 8).
  - Existing HVAC on the governing side.
- **New at 50% (N50):** new floor area × 2 VA, the nameplate of new cooking, dryers, appliances and other loads, and new HVAC other than central resistance heat.
- **New at 80% (N80):** new EVSE, and new central electric resistance heat. That's the central furnace / strips list and the heat pump supplemental strips.
- **Heating versus cooling (changed in rounds 3, 4 and 8):** run the whole Table 120.83 allocation once per operating mode (Section 4.1; an interlocked heat pump gives two heating modes). **Round 8:** the mode with the larger connected heating or cooling VA is used, per 120.83; the detail lists connected VA and result for each mode, and a warning appears when another mode gives a larger result. The heating side includes the air handler / furnace, and so does the cooling side. The larger side counts and the other is left out. Each row of the governing side then goes to E, N50 or N80 by its New tick.
  - When a heat pump is interlocked, only the compressor or the strips count, whichever has the larger connected load.
  - New thermal storage (`hvStore`) and new space heaters (`hvSpace`) are not treated as "central", so they go to N50.
  - With several ticked heat sources, each row goes to its own group: e.g. a new furnace to N80 and new storage to N50 in the same mode.
- **Filling the first 8 kVA:** existing load first, then N50, then N80. The code doesn't set the order; this is the conservative allocation and is labeled as such (J9, C10).
- **Warnings:** a warning appears when nothing is marked New, and a note says the 8 kVA fill order is a conservative allocation. With an existing service rating entered, 120 V loads on Auto legs make the result provisional (C11).

**Worked test (D):** example house with 400 ft² of the 3,200 marked new, a new 11,520 VA EV charger, and new 10,000 VA heat pump strips.
- E = 5,600 + 6,000 + 12,200 + 5,600 + 8,100 + 6,960 = **44,460**. The existing heating is the 5,760 compressor + 1,200 air handler.
- N50 = **800**. N80 = 11,520 + 10,000 = **21,520**.
- 8,000 + 40% × 36,460 + 50% × 800 + 80% × 21,520 = 8,000 + 14,584 + 400 + 17,216 = **40,200 VA → 168 A**.
- An existing 150 A service shows **"too small"**.

**Questions for you:**
- **X1.** Are the Table 120.83 percentages right?
- **X2.** How is HVAC handled in 2026 120.83: larger of heating or cooling, existing at 40%?
- **X3.** Which loads fill the first 8 kVA?
- **X4.** Is new heat pump supplemental heat "central electric resistance space heating" (80%)?
- **X5.** Should existing EVSE use the 7,200 VA minimum?
- **X6.** Should new small-appliance or laundry circuits be separable (today they're all treated as existing)?

---

## 7. What was verified and how

Claude could not read the NFPA 70-2026 text. NFPA's site and the code-text mirrors were unreachable from Claude's sandbox. The table below comes from **secondary sources**. **In round 8, ChatGPT checked each item against the NFPA 70-2026 text (free-access viewer); its rulings are in Section 7a and the round-8 table.**

| Item | Value used | Confidence |
|---|---|---|
| Lighting load, 120.41 and 120.82(B)(1) | 2 VA/ft² (branch-circuit count still 3 VA/ft², 120.13) | Several sources agree |
| 120.82(B) breakpoint | 8 kVA at 100%, then 40% | Several sources agree |
| EVSE in the Optional method, 120.82(D) | 100%, outside the 40% pool | Agree. One source says the 7,200 VA default is used only when the nameplate is unknown (J2). |
| Table 120.83 | Section 6 | Agree on values. One source is less certain about the 50% rate. |
| 120.61 neutral | 70% for ranges and dryers; 70% of the part over 200 A | 2023 wording. Sources differ slightly on the 200 A step. |
| 120.7 | A power control system's setting may be used; one source says it's capped at 80% of the overcurrent device rating | Only the EV setpoint is implemented |
| Colorado | 2026 NEC adopted by the State Electrical Board on May 27, 2026 (Rule 1.5, 3 CCR 710-1), **effective Aug 1, 2026** | Most sources. One lists Jul 15, 2026, possibly the rule-version date. |
| Table 310.12 | 100→4 AWG Cu / 2 AWG Al … 400→400 / 600 kcmil | Matches the 2023 table |

Sources consulted: sparkshift.app (2026 dwelling load changes), keentelengineering.com (NEC 2026 load calculations), kopperfield.com (NEC 2026 load calculations; EV charger load calc), intrysys.com (2023 vs 2026; NEC adoption by state), dakotaprep.com (new unit load), thepowerestimator.com (2023 vs 2026; methodology), ultimateelectriciansguide.com (standard vs optional 2026), necmastery.com (neutral; 220.83), wirewoman.com (120.7 / 705.13), threecrownselectric.com and dailybuilt.co (Colorado adoption), mikeholt.com (NEC adoption list).

---

## 7a. Code-book checks (NFPA 70-2026): rulings, round 8

ChatGPT read the 2026 text for each item. The ruling and what the calculator does now:

| # | Section | Ruling (2026 text) | Calculator now |
|---|---|---|---|
| C1 | 120.41, 120.82(B)(1) | 2 VA/ft² confirmed (120.13 branch-circuit count stays 3 VA/ft²) | 2 VA/ft² |
| C2 | Table 120.45 | Table number and steps confirmed | As stated (J14) |
| C3 | 120.53 | 75% for four or more rated 500 W or ¼ hp or more; record W/hp per appliance; 696 VA isn't a code value; 100% without confirmation | Per-appliance "500 W+" tick (Standard) |
| C4 | 120.54, Table 120.55 | Table 120.54 factors as listed in the round-8 table (3–5 dryers 80%); unknown dryer 5,000 VA; Column C default, Note 3 alternative, cooktop + ovens is Note 6 | Implemented; mixed cooking uses the larger of Column C for all and the Note 3 split |
| C5 | 120.57 | Nameplate; 7,200 VA only when unknown; placeholder row is no charger | Implemented in all three methods; Existing provisional when unknown |
| C6 | 120.5(E) | No 125% in load calculations | Not applied |
| C7 | 120.6, 120.50 | Cite 120.6; 125% / 25% of the largest motor; noncoincidence needs support | Cited 120.6; printed assumption |
| C8 | 120.82(A)–(D) | Confirmed | As Section 4.2 |
| C9 | 120.82(C) | Largest of the alternatives; storage not combinable; air handler once per mode; mixed independent sources not covered | Alternatives grouped; mixed → sum + provisional |
| C10 | 120.83 / Table 120.83 | Factors confirmed; 8 kVA order not specified; HVAC by larger connected load; new ducted strips 80% | Connected-load selection; fill order labeled conservative; other-mode warning |
| C11 | 120.61 | Per-leg maximum kept; unknown legs provisional for permit; D1(b) printed 81 A is the benchmark | Existing service check provisional with Auto legs; assumption printed elsewhere; 78 A vs 81 A recorded (Section 9a) |
| C12 | 120.7, Annex D Example D15 | Controlled loads only: setting substituted; mixed monitoring: minimum operating current; 80% cap on the monitored OCPD; shared / whole-service = manual review | Per-charger setpoints only; shared / whole-service flagged for manual review |
| C13 | 230.79(C), Table 310.12 | Confirmed; table lookup blank above 400 A | As Section 4.3 |

**Limits that need manual review on every job (the calculator can't model them):** independent systems that can heat one zone while cooling another; interlocks across several systems (provisional when entered); whole-service power control and shared EV limits; actual panel leg assignments for existing services (automatic balancing is an estimate); appliance W/hp eligibility (the user's tick); cooking outside Table 120.55 and Qty over 200 (both provisional).

---

## 8. Test results

All tests ran in headless Chromium against the built page. The CDN libraries were swapped for identical npm versions: ExcelJS 4.4.0, SheetJS 0.18.5, jsPDF 2.5.1 and autotable 3.8.2. No page errors occurred.

| Test | Expected | Result |
|---|---|---|
| Example house, Optional | 45,100 VA, 188 A, 200 A service | ✓ |
| Example house, Standard | 55,815 VA, 233 A, 250 A service | ✓ |
| Example house, Existing (nothing new) | 8,000 + 40% × 58,780 = 31,512 VA | ✓ |
| Neutral, example house | 18,461 VA → 77 A | ✓ |
| A. Gas furnace blower 800 VA, no electric heat or A/C | Counted: Optional (C) = 800; Standard line = 800 | ✓ |
| B. Furnace 10,000 VA vs A/C 9,000 VA, disposal 900 motor | Cooling governs (9,000 + 2,250 = 11,250 > 10,000 + 225) | ✓ |
| C. 6 dryers × 5,000 | 30,000 × 75% = 22,500 | ✓ |
| C. Note 4, four units totaling 14 kW | One 14 kW range: 8 kW + 10% = 8.8 kW, plus the Note 4 warning | ✓ |
| C. Laundry 0, Qty 250, setpoint 9,000 > nameplate 7,680 | Counted as 1 laundry circuit, with warnings for all three | ✓ |
| D. Existing dwelling with new loads | 40,200 VA, 168 A, "too small" against 150 A | ✓ |
| E. Old saved job with blank list rows + old fields | Migrated: (C) = 10,650 | ✓ |
| F. **Real Excel export → re-import** (all three methods, New/240 V flags, Qty) | Identical results in all three methods | ✓ Untouched 240 V flags come back as explicit Yes/No, which gives the same results. |
| F. **Real PDF export → re-import** (state embedded in the PDF) | Identical state and results | ✓ |
| G. **Excel exported by the previous live version → imported by the new one** | Identical Optional and Standard results | ✓ |
| Workbook | Sheets: Inputs, Optional 120.82, Standard Part III, Existing 120.83 (when used), Summary. Inputs columns: ID, Section, Item, Qty, Value, Unit, Motor, 240 V, New, Setpoint, Notes. | ✓ |
| Layout | Desktop, plus phone (390 px): list names on their own line; heating and cooling rows | Checked by screenshot |
| **Round 4** R3-1: interlocked 9,000 compressor vs 10,000 strips | Compressor mode: 9,000 + 25% × 9,000 = 11,250 governs | ✓ |
| R3-2: existing 12,000 heat pump interlocked, new 10,000 strips | Strips mode governs: 32,728 VA | ✓ |
| R3-3: heat pump 4,000 + baseboard 5,000 | Standard heating 9,000; Optional option 7,250 | ✓ |
| R3-4: other load 4,800 VA, Motor ticked, gas heat | Largest motor 3,000 → 4,800 (+450 VA) | ✓ |
| R3-5: air handler 1,200 VA unticked | Neutral 18,461 → 19,661 VA | ✓ |
| R3-6: Excel L1 charger 12 A, 240 V = No | 1,440 VA | ✓ |
| R3-7: workbook with New loads | Sheets Inputs, Optional, Standard, Existing, Summary. Opens on the selected method's sheet. Summary has the Existing column and "150 A, too small". | ✓ |
| R3-9: blank living area, Existing tab, 200 A service | "Provisional"; existing check "not checked" | ✓ |
| R3-11: EV 11,520, setpoint 7,200 | Box unticked: ignored, warning, 55,815 VA. Ticked: 51,495 VA. | ✓ |
| Round-4 Excel and PDF round trip (`hvSpace`, air handler 240 V = No, other-load motor, EMS box, 120 V charger) | Identical results in all three methods | ✓ |
| Example house regression | Optional 45,100; Standard 55,815; neutral 18,461 | ✓ |
| **Round 6** `node load-calc-audit.mjs index.html` (GPT's suite) | 172 checks | ✓ 172/172 |
| Annex D D1(a), D1(b), D2(a), D2(c); tsaielectro 120.83; PowerEstimator; example house (now Standard 56,265 / 250 A, Optional 45,100, neutral 81 A) | Unchanged from round 5 | ✓ |
| Real Excel and PDF export → re-import after round 6 | Identical results in all three methods | ✓ |
| Spreadsheet warnings: bad value, bad living area, unknown unit, skipped HVAC row | Provisional until that entry is corrected; editing another row doesn't clear it; clean import final | ✓ |
| Note 4: old save / old spreadsheet ticked; new spreadsheet confirmation No; cooking edited after confirming | Kept; unconfirmed and provisional; un-ticked and provisional | ✓ |
| Phone 390 px | Tabs wrap, page width 390 | ✓ |
| **Round 7** GPT suite, Annex D, tsaielectro, PowerEstimator, example house, round 4–6 cases, Excel and PDF round trips | Unchanged (one wording change: "+ space heaters" for "+ other electric heat") | ✓ |
| Mixed: heat pump 5,760 + strips 10,000 + furnace 5,000 + 2 × 1,500 baseboard + 1,200 air handler | Standard heating 24,960; Optional 5,760 + 6,500 + 3,250 + 1,950 + 1,200 = 18,660 | ✓ |
| Interlocked heat pump 9,000 / 10,000 + storage 8,000 + air handler 1,200 | Standard: compressor mode governs (18,200 + 2,250 motor > 19,200); Optional max(9,000, 6,500) + 8,000 + 1,200 = 18,200 | ✓ |
| Existing: new furnace 10,000 + new storage 8,000, 2,000 ft² | 8,000 + 40% × 500 + 50% × 8,000 + 80% × 10,000 = 20,200 | ✓ |
| Old saves: space type 6,000 VA × 4 units (120 V, new); storage in `hvHeat`; gas + "other electric heat" | 4 × 1,500 row, 40% in Optional; moved to `hvStore`, 100%; Space heaters ticked | ✓ |
| Mixed house (all four ticked, 120 V heaters on leg B) → real Excel and PDF → re-import | Identical results in all three methods; ticks, rows, legs kept | ✓ |
| Old spreadsheet with "Separately controlled space heaters", total and unit count | Converted; Space heaters ticked; fan 5 A at 240 V = 1,200 VA as before | ✓ |
| Phone lists at 320 / 360 / 375 / 390 / 430 px, Standard and Existing, all heat sources ticked | No overflow; labels aligned | ✓ |
| **Round 9** `load-calc-audit.mjs` | 250 checks, including the round-9 cases in Section 3 | ✓ 250/250 |
| Round 9 in the browser | 120.6 question shown with heat and cooling; Not answered → provisional, Yes → both counted, No → larger; controlled-unit field changes 65% / 40%; load-management type: chargers-only uses the setpoint, also-other-loads uses nameplate and is provisional; Excel and PDF export → import keep all three answers; old save with the global 120.53 Yes and the old EV tick opens unticked at 100% with setpoints off | ✓ |
| Annex D D1(a), D1(b), D2(a), D2(b), D2(c); tsaielectro; PowerEstimator; example house; Excel and PDF round trips; phone 320–430 px; input commas (after round 9) | Unchanged | ✓ |
| **Round 8** `load-calc-audit.mjs` | 227 checks (Annex D2(b), EV fallback, dryer table, unknown dryer, cooking mix, per-appliance 120.53, Excel 500 W column, Optional space-heat grouping and mixed provisional, Existing connected selection, Auto legs, printed assumptions) | ✓ 227/227 |
| Annex D D1(a), D1(b), D2(a), D2(b), D2(c); tsaielectro 120.83 (16,640 / 22,400 / 24,640); PowerEstimator (Standard 44,540 / 44,240 all 240 V; Optional 33,035); example house | Unchanged | ✓ |
| Per-appliance 500 W+ tick in the browser | Standard shows the column, Optional doesn't; unticking one of four → 100%; global box gone; Excel export → import keeps the ticks; old save with the global Yes converts (a 100 VA fan stays unticked) | ✓ |
| Excel and PDF round trips, import warnings, Note 6 old saves, mixed heat sources, round-7 closeout cases | Unchanged | ✓ |
| Existing 100 A service, 120 V loads on Auto (round-5 leg case) | Now provisional ("not checked") instead of "too small"; with legs set, as before | ✓ (intended, C11) |
| Phone 320–430 px with the extra 500 W+ column | No overflow; tick-box headers wrap to two lines | ✓ |

**Not tested:** opening the .xlsx in Microsoft Excel itself (it was read back with SheetJS and openpyxl), and the old pre-Inputs-sheet legacy Excel layout as a real file (only its parser path was fixed, by code reading and the migration test).

---

## 9. Judgment calls (please rule on these)

- **J1.** Optional method, interlocked heat pump: uses max(compressor, 65% of supplemental). The code allows 65% of the supplemental alone, so this is never lower.
- **J2.** EVSE: nameplate in all methods; 7,200 VA only when no nameplate is entered (ruled in round 8, C5). Provisional on the Existing tab when unknown.
- **J3.** Optional method: the air handler / furnace is added at 100% to each 120.82(C) option.
- **J4.** Cooking units of 1¾ kW or less are counted at nameplate in the cooking line.
- **J5.** Rows with Qty over 200 are counted as 200 with a warning, not rejected.
- **J6.** Heating and cooling are treated as noncoincident only when the user answers No to the 120.6 question (round 9); Yes counts both, unanswered is provisional. There's no zone-by-zone model.
- **J7.** One heat pump with an interlock: compressor and strips are separate modes. More than one unit with the interlock ticked: the interlock is ignored and the result is provisional until reviewed system by system (R6-4).
- **J8.** Power control systems (120.7): setpoints are used only for a listed system that monitors and controls only the chargers. A system that also monitors other loads is counted at nameplate and marked for manual review (round 9).
- **J9.** 120.83: the first 8 kVA is filled with existing load first. The code doesn't set the order; this is labeled as a conservative allocation (round 8, C10).
- **J10.** The neutral (Section 5) is always from Standard-method demand.
- **J11.** 120.53: eligibility is the user's per-appliance 500 W+ tick (round 8, C3). Older jobs with one global confirmation are reconfirmed row by row (round 9). The 696 VA / 500 VA filter only prompts for ticks.
- **J12.** Optional electric space heat (furnace / strips and space heaters together) takes 40% only with four or more separately controlled units entered; otherwise 65% (round 9).
- **J17.** Ruled in round 8 (C9): 120.82(C) alternatives aren't combined. Heat from one alternative uses it. Heat from more than one alternative (heat pump, electric space heat, thermal storage) is summed as a conservative estimate and the result is provisional: use the Standard method or get the AHJ's agreement.
- **J13.** Heavier-leg sizing is added to the total in the Standard method only, as in Annex D Example D1(b). Existing sizes the service on the heavier leg without changing the total (R6-2). Optional keeps total ÷ 240 and marks the result provisional when its leg estimate needs a larger service (R6-3).
- **J15.** 120.53 is applied only to appliances the user ticks as 500 W or ¼ hp or more (R5-5, round 8).
- **J16.** Automatic leg placement is an estimate. For an existing service, set the actual legs (R5-6).
- **J14.** The lighting demand table is cited as **Table 120.45**, per PowerEstimator's check against the NFPA text (2023 had moved it to 220.45). Earlier versions cited 120.42.

---

## 9a. External cross-check against published examples (after round 4)

Claude ran published worked examples through the current engine. Page fetches were blocked from Claude's sandbox, so the reference figures come from search-result extracts of the sources listed, not from the NFPA text.

| Example | Reference | This calculator | Result |
|---|---|---|---|
| Annex D **D1(a)**, Standard: 1,500 ft², 12 kW range, 5.5 kW dryer | 2023 printed 78 A (3 VA/ft²); 2026 printed **75 A** (thepowerestimator.com's verification table) | 18,075 VA, **75 A**, 100 A service. Neutral 14,025 VA = 58 A (same method as the 2023 printed 61 A at 3 VA/ft²) | ✓ |
| Annex D **D2(a)**, Optional, heating larger: 1,500 ft², range 12 kW, water heater 2.5 kW, dishwasher 1.2 kW, dryer 5 kW, 9 kW heat in 5 rooms, 1.38 kVA room A/C | 2023 printed 21,480 VA / 89.5 A. The 2026 rules give 16,080 + 40% × 9,000 = 19,680 | 19,680 VA, 82 A | ✓ (2026 printed 19,680 VA / 82 A; see the printed-values table below) |
| Annex D **D2(c)**, Optional, heat pump: 2,000 ft², range 12 kW, water heater 4.5 kW, dishwasher 1.2 kW, dryer 5 kW, 5,760 VA heat pump + 15 kW strips | 2023 printed 34,790 VA / 145 A; 2026 **32,790 VA / 137 A / 150 A** | 32,790 VA, 137 A, 150 A | ✓ exact |
| 120.83, all existing, 29,600 VA connected (tsaielectro.com) | 8,000 + 40% × 21,600 = **16,640 VA** | 16,640 VA | ✓ |
| Table 120.83 percentages and fill order | Several sources: 8 kVA at 100%, existing 40%, new EVSE and central resistance heat 80%, other new 50%. The 8 kVA is filled with existing load first, then new load at the lowest percentage first. | Same (J9) | ✓ |
| Annex D **D1(b)**, Standard: D1(a) + 6 A 240 V and 12 A 120 V room A/C, 8 A disposer, 10 A dishwasher | 2026 printed (per thepowerestimator.com): Line A **96 A**, neutral **81 A**, Line B **101 A**, **110 A** service | Before the change: 98 A → 100 A. **Now: Leg A 96.3 A, Leg B 101.3 A, 110 A service.** Neutral 79 A (see below). | ✓ service; neutral 2 A lower |
| PowerEstimator 2,050 ft² house: 10 kW range, 5 kVA dryer, 4.5 kVA water heater, dishwasher, disposal, 3,600 VA heat pump + 7.5 kW strips, 32 A EV | 2026 Standard 44,240 VA / 184 A / 200 A; Optional 33,035 VA / 138 A / 150 A | Optional **33,035** ✓. Standard **44,240** with the dishwasher and disposal set to 240 V; with them on 120 V, 44,540 (+300 VA heavier leg; their engine has no per-leg model) | ✓ |
| **Douglas County, CO** "Single-Family Dwelling Service Entrance Standard Calculations" (7/26/2019, Article 220): Standard method, 16 lines | Example house through the sheet at 2 VA/ft²: 6,290 + 7,930 + 5,600 + 16,960 + 6,075 + 1,440 + 11,520 (EV) = 55,815 VA; at the sheet's 3 VA/ft², 56,935 VA; 250 A either way | 55,815 VA before the heavier-leg line; 56,265 VA with it; 250 A | ✓ Same structure. Differences: the sheet uses 3 VA/ft² (pre-2026); it applies 75% to every fastened-in-place appliance when there are four or more, with no 500 W / ¼ hp threshold, and lists the gas furnace blower among them (we take the blower at 100% with HVAC); line 15 adds hot tubs and EV chargers "based on ampere rating" without saying whether 125% applies (120.5(E) says no 125% in 2026); line 16 is total ÷ 240 with no per-leg step. In each case we come out equal or higher, except possibly line 15 if the county expects 125%. |
| tsaielectro.com 120.83: 1,800 ft², 12 kW range, 5 kW dryer, 4.5 kW water heater; then a new 7,200 VA EVSE or a new 10 kW furnace | 16,640; 22,400 (93.3 A); 24,640 (102.7 A) | 16,640; 22,400; 24,640 | ✓ |

**Printed NFPA 70-2026 Annex D values (read by ChatGPT, round 8):**

| Example | Printed 2026 | This calculator |
|---|---|---|
| D1(a) | 18,075 VA → 75 A; neutral 14,025 VA → 58 A | 18,075 VA, 75 A; neutral 14,025 VA, 58 A ✓ |
| D1(b) | Line A 96 A, neutral 81 A, Line B 101 A, 110 A service | 96.3 A / 101.3 A, 110 A ✓; neutral 78 A (difference 1 below) |
| D2(a) | 19,680 VA → 82 A; neutral 14,175 VA → 59 A | 19,680 VA, 82 A ✓. The printed neutral takes the dryer at 4,000 VA × 70%, though the example's dryer is 5 kW. Recorded only; the dryer rule wasn't changed for it. |
| D2(b) | 27,400 VA → 114 A; neutral 14,315 VA → 60 A | **27,400 VA, 114 A ✓** (connected 31,300 → demand 17,320; cooling 6 × 1,680 = 10,080 governs; the 1,540 VA bath heater is omitted). Neutral logged separately below. |
| D2(c) | 32,790 VA → 137 A, 150 A | 32,790 VA, 137 A, 150 A ✓ |
| D15(a)–(d) | Before the PCS: 29,040 VA / 121 A. After: (a) 17,040 / 71 A, (b) 23,760 / 99 A, (c) 17,040 / 71 A, (d) 19,200 / 80 A | Not modeled (whole-service PCS, J8, C12) |

**D2(b) inputs used** (audit checks): 1,500 ft²; 2 small-appliance and 1 laundry circuit; two 4 kW wall ovens and a 5.1 kW cooktop, Note 6 combine off; water heater 4,500 VA (240 V); dishwasher 1,200 VA (voltage and leg not given, left at 120 V Auto); dryer 5,000 VA; six 7 A 240 V room A/C units (1,680 VA each); one 1,540 VA bathroom heater.

**D2(b) neutral, kept apart from the service result:** printed 14,315 VA / 60 A. The calculator's balanced part is 4,575 + 70% × 7,205 (cooking, Column B, 3 units at 55%) + 70% × 5,000 (dryer) = **13,118.5 VA**. That matches the printed figure less the dishwasher, within 3.5 VA (the printed example rounds the cooking to 5,040). The printed example then adds the 1,200 VA dishwasher divided by 240 V, giving 14,315 / 60 A. The calculator puts a 120 V load on one leg (divided by 120 V) and gets **65 A**; marked 240 V, the dishwasher leaves the neutral and the result is **55 A**. This is the same per-leg vs ÷ 240 difference as D2(a) and D1(b) (C11; the per-leg maximum is kept).

**Where we still differ from the published examples:**
1. **D1(b) neutral: 78 A here, 81 A printed** (kept; ruled in round 8, C11). The printed neutral column adds the 120 V A/C (12 A, Line A), the disposer (8 A, Line B) and 25% of the A/C (3 A). Those loads are on opposite legs. Since round 5, the calculator takes the heavier leg's 120 V load with 25% of the largest 120 V motor on that leg: dishwasher 10 + disposer 8 + 25% × 8 = 20 A. Annex D Example D2(a), however, divides its 120 V dishwasher by 240 V (62 A printed). The calculator gives 67 A there, which is higher. So Annex D isn't consistent on this point. Please rule on it.
2. **120.57 EVSE value.** Resolved in round 8: nameplate if available, otherwise 7,200 VA, as PowerEstimator and the 2026 text say (J2).
3. **125% on EVSE.** Most 2026 summaries say 120.5(E) removes the 125% continuous-load factor from load calculations. The calculator doesn't apply it. At least one online calculator (sparkshift.app) still adds 125% for EVSE, so its results run higher.
4. **Power control systems (Annex D Example D15, 120.7).** In D15(a), a 29,040 VA / 121 A dwelling on a 100 A service adds a 50 A charger behind a monitoring PCS set to 80 A, and gets 17,040 VA / 71 A. The calculator has no model of a whole-service PCS, only per-charger setpoints (J8).

Sources: thepowerestimator.com (methodology page and "one house run both ways"), tsaielectro.com (120.83 and 120.84), jcrproductions.com (Annex D examples), flylib.com (2005 Annex D D2(a), (b), (c) text), forums.mikeholt.com (D1(b) threads), kopperfield.com, sparkshift.app, voltagelab.com, keentelengineering.com, ecmag.com (D15 and PCS articles; extracts only).

---

## 10. Appendix: calculation engine source (from `index.html`, round 11)

```js
// ---- Load calculation engine: NEC 2026 Article 120, one-family dwelling, 120/240 V single-phase ----
const LC = (() => {
  const V = 240;
  const STD_SIZES = [100, 110, 125, 150, 175, 200, 225, 250, 300, 350, 400, 450, 500, 600];
  const CONDUCTORS = { // typical dwelling service conductors at 83% of rating (310.12), 75 °C terminations
    100: ['4 AWG', '2 AWG'], 110: ['3 AWG', '1 AWG'], 125: ['2 AWG', '1/0 AWG'], 150: ['1 AWG', '2/0 AWG'],
    175: ['1/0 AWG', '3/0 AWG'], 200: ['2/0 AWG', '4/0 AWG'], 225: ['3/0 AWG', '250 kcmil'],
    250: ['4/0 AWG', '300 kcmil'], 300: ['250 kcmil', '350 kcmil'], 350: ['350 kcmil', '500 kcmil'],
    400: ['400 kcmil', '600 kcmil']
  };
  const COL_A = [80, 75, 70, 66, 62, 59, 56, 53, 51, 49, 47, 45];
  const COL_B = [80, 65, 55, 50, 45, 43, 40, 36, 35, 34, 32, 32];
  const COL_C = [8, 11, 14, 17, 20, 21, 22, 23, 24, 25, 26, 27];

  const num = v => { const n = parseFloat(v); return isFinite(n) && n > 0 ? n : 0; };
  const r0 = v => Math.round(v);
  const fmt = v => r0(v).toLocaleString('en-US');

  // 120.5: fraction of an ampere 0.5 or more rounds up, less than 0.5 dropped
  const amps = va => { const a = va / V; return Math.floor(a) + ((a - Math.floor(a)) >= 0.5 ? 1 : 0); };
  const serviceFor = a => STD_SIZES.find(s => s >= Math.max(a, 100)) || null;

  // Table 120.55 for a set of cooking appliances (kW). Returns {va, notes[]}
  function cooking(list, combine) {
    const kws = list.map(c => num(c.kw)).filter(k => k > 0);
    if (!kws.length) return { va: 0, notes: ['No electric cooking'], parts: [] };
    if (combine) {
      const total = kws.reduce((a, b) => a + b, 0);
      const r = cooking([{ kw: total }], false);
      r.notes.unshift(`Note 6: ${kws.length} unit(s) treated as one ${total.toFixed(2)} kW range`);
      r.parts.forEach(p => { p.label = 'Combined as one range (Note 6)'; p.qty = kws.length; p.qu = 'appliances'; });
      return r;
    }
    const small = kws.filter(k => k <= 1.75), a = kws.filter(k => k > 1.75 && k < 3.5),
      b = kws.filter(k => k >= 3.5 && k <= 8.75), c = kws.filter(k => k > 8.75);
    // Column C is the default for every unit over 1¾ kW. Note 3 permits Columns A and B (added) for units up to 8¾ kW.
    // With a mix of larger and smaller units the table doesn't direct a split, so the larger of Column C for all
    // and the column-by-column split is used.
    if (c.length && (a.length || b.length)) {
      const split = cooking(list.filter(x => num(x.kw) <= 1.75 || num(x.kw) > 8.75), false), lo = cooking(list.filter(x => num(x.kw) > 1.75 && num(x.kw) <= 8.75), false);
      const all = cooking(list.map(x => num(x.kw) > 1.75 ? { kw: Math.max(num(x.kw), 8.76) } : x), false);
      all.parts.filter(p => p.label === 'Column C units').forEach(p => { p.conn = list.filter(x => num(x.kw) > 1.75).reduce((t, x) => t + num(x.kw), 0) * 1000; });
      const sp = split.va + lo.va;
      if (all.va > sp) { all.notes.unshift(`Column C for all ${a.length + b.length + c.length} units over 1¾ kW (larger than Note 3 for the smaller units plus Column C, ${fmt(sp)} VA)`); return all; }
      return { va: sp, notes: [...split.notes, ...lo.notes, `Larger than Column C for all units, ${fmt(all.va)} VA`], parts: [...split.parts, ...lo.parts] };
    }
    let kw = 0; const notes = [], parts = [];
    if (small.length) { const s = small.reduce((x, y) => x + y, 0); kw += s; notes.push(`${small.length} unit(s) ≤1¾ kW at nameplate: ${s.toFixed(2)} kW`); parts.push({ label: 'Units 1¾ kW or less', qty: small.length, qu: 'appliances', conn: s * 1000, pct: 100, va: s * 1000, basis: 'Counted at nameplate' }); }
    [['A', a], ['B', b], ['C', c]].forEach(([n, g]) => { if (g.length > 12) notes.push(`Column ${n} has more than 12 units; the 12-unit value is used. Check Table 120.55 for the larger count.`); });
    if (a.length) { const s = a.reduce((x, y) => x + y, 0), f = COL_A[Math.min(a.length, 12) - 1]; kw += s * f / 100; notes.push(`Col A, ${a.length} unit(s): ${s.toFixed(2)} kW × ${f}%`); parts.push({ label: 'Column A units', qty: a.length, qu: 'appliances', conn: s * 1000, pct: f, va: s * f * 10, basis: 'Column A demand factor, over 1¾ kW to under 3½ kW' }); }
    if (b.length) { const s = b.reduce((x, y) => x + y, 0), f = COL_B[Math.min(b.length, 12) - 1]; kw += s * f / 100; notes.push(`Col B, ${b.length} unit(s): ${s.toFixed(2)} kW × ${f}%`); parts.push({ label: 'Column B units', qty: b.length, qu: 'appliances', conn: s * 1000, pct: f, va: s * f * 10, basis: 'Column B demand factor, 3½ kW to 8¾ kW' }); }
    if (c.length) {
      const base = COL_C[Math.min(c.length, 12) - 1];
      const avg = c.map(k => Math.max(k, 12)).reduce((x, y) => x + y, 0) / c.length;
      const over = avg - 12, steps = over > 0 ? Math.floor(over) + ((over - Math.floor(over)) >= 0.5 ? 1 : 0) : 0;
      const val = base * (1 + 0.05 * steps);
      kw += val;
      parts.push({ label: 'Column C units', qty: c.length, qu: 'appliances', conn: c.reduce((x, y) => x + y, 0) * 1000, rate: steps ? steps * 5 : '', ru: steps ? '% increase' : '', pct: '', va: val * 1000,
        basis: steps ? 'Column C maximum demand, increased per Note ' + (c.length > 1 && new Set(c).size > 1 ? '2' : '1') : 'Column C maximum demand' });
      notes.push(steps ? `Col C, ${c.length} unit(s): ${base} kW + ${steps * 5}% (Note ${c.length > 1 && new Set(c).size > 1 ? '2' : '1'}, ${avg.toFixed(2)} kW rating) = ${val.toFixed(2)} kW`
        : `Col C, ${c.length} unit(s): ${base} kW`);
      if (c.some(k => k > 27)) notes.push('Unit over 27 kW: Table 120.55 does not cover it; calculate separately');
    }
    return { va: kw * 1000, notes, parts };
  }

  // A charger row counts when it has a rating, a setpoint or a name; a fully blank row is a placeholder.
  const evOn = e => !!(num(e.va) || num(e.setpoint) || String(e.name || '').trim());
  function evseVA(e) {
    const sp = num(e.setpoint);
    if (sp) return { va: sp, how: `Load-managed setpoint (120.7)`, np: num(e.va), basis: 'Load-management setpoint (120.7)' };
    // 120.57: the nameplate rating if available; 7,200 VA only when it isn't (a charger row with no rating).
    const np = num(e.va);
    return np ? { va: np, how: 'Nameplate', np, basis: 'Nameplate (120.57)' } : { va: 7200, how: '7,200 VA (nameplate not entered, 120.57)', np: 0, basis: 'Nameplate not available: 7,200 VA (120.57)', unknown: true };
  }

  // Heating side details shared by both methods
  const QMAX = 200;
  // Qty of a row: whole number 1..200. Anything larger is counted as 200 and reported in s._over.
  // 120.53 counts appliances rated 500 W or ¼ hp or more. Without watts, a non-motor load is taken at its VA
  // (resistive, VA = W); a motor qualifies at ¼ hp, 696 VA (Table 430.248: 5.8 A at 120 V, 2.9 A at 240 V).
  const elig53 = a => num(a.va) >= (a.motor ? 696 : 500);
  const dryOn = d => !!(num(d.va) || String(d.name || '').trim());
  const dryVA = d => num(d.va) || (dryOn(d) ? 5000 : 0);
  // 120.53 eligibility: the user ticks each appliance rated 500 W or ¼ hp or more (r53). Older saves had one tick
  // for all, backed by a VA filter; that still reads the same way.
  const r53 = a => a.r53 != null && a.r53 !== '' && !!a.r53 && a.r53 !== 'false';
  const qtyOf = (r, over, label) => { const q = Math.max(1, parseInt(r.qty) || 1); if (q > QMAX && over) over.push(`${label || r.name || 'A row'} (Qty ${q})`); return Math.min(q, QMAX); };
  // 240 V-only loads (no neutral) put nothing on the neutral (120.61). Rows carry v240 once the user ticks or
  // unticks it. Until then: the caller's default if given (EV chargers: yes), else yes only when the name says
  // "240 V", else no, so an unknown load counts on the neutral.
  const is240 = (r, dflt) => r.v240 != null && r.v240 !== '' ? !!r.v240 && r.v240 !== 'false' : dflt != null ? dflt : /240\s*V\b/i.test(r.name || '');

  // Electric heat sources are ticked separately in hvac.heatSrc (heat pump, central furnace / strips, thermal
  // storage, space heaters), so one house can have several. Older saves held a single hvac.heatType, kept thermal
  // storage in the furnace list, and entered space heaters as one total VA with a unit count; convert those.
  const HEAT_SRC = ['heatpump', 'furnace', 'storage', 'space'];
  function normHeat(s) {
    if (!s || (s.hvac && s.hvac.heatSrc)) return s;
    const h = { ...(s.hvac || {}) }, t = h.heatType || 'none', o = { ...s, hvac: h };
    if (t === 'storage') { o.hvStore = [...(Array.isArray(s.hvStore) ? s.hvStore : []), ...(Array.isArray(s.hvHeat) ? s.hvHeat : num(h.heat) ? [{ name: 'Thermal storage', qty: h.heatQty || 1, va: h.heat }] : [])]; o.hvHeat = []; }
    if (t === 'space') { const u = Math.max(1, parseInt(h.units) || 1), tv = num(h.heat);
      // The old heat type was "separately controlled space heaters" with a unit count: that count is the controlled-unit count.
      // It is only a suggestion until the user confirms it (ctrlFrom 'legacy').
      if (u > 1 && (h.ctrlUnits == null || h.ctrlUnits === '')) { h.ctrlUnits = u; h.ctrlFrom = 'legacy'; }
      o.hvSpace = tv ? [{ name: 'Space heaters', qty: u, va: tv / u, v240: h.spaceV240, leg: h.spaceLeg || undefined, isNew: !!h.heatNew,
        // Several 120 V heaters entered as one total: an equal split can understate the neutral and the heavier leg.
        // Stays provisional until the row is edited (the UI clears importIssue on edit).
        ...(u > 1 && !is240({ v240: h.spaceV240 }, true) ? { importIssue: `Space heaters were converted from one ${fmt(tv)} VA total for ${u} heaters at 120 V. Enter each heater's rating and leg` } : {}) }] : []; }
    h.heatSrc = { heatpump: t === 'heatpump', furnace: t === 'furnace', storage: t === 'storage',
      space: t === 'space' || (Array.isArray(o.hvSpace) && o.hvSpace.some(r => num(r.va))) };
    return o;
  }

  // Fingerprints of the equipment an answer was given for. An answer whose equipment has since changed no longer counts.
  // Names are included: the calculator can't tell a renamed unit from a replaced one of the same VA, so either asks again.
  // Rows of an unticked heat source don't count and aren't exported, so they don't change the key.
  const ROW_SRC = { hvComp: 'heatpump', hvSupp: 'heatpump', hvHeat: 'furnace', hvStore: 'storage', hvSpace: 'space' };
  const rowsKey = (s, keys) => keys.map(k => (Array.isArray(s[k]) && (!ROW_SRC[k] || ((s.hvac || {}).heatSrc || {})[ROW_SRC[k]]) ? s[k] : []).filter(r => num(r.va)).map(r => [String(r.name || '').trim(), num(r.va), Math.max(1, parseInt(r.qty) || 1)]));
  const srcKey = h => HEAT_SRC.map(k => !!(h.heatSrc || {})[k]);
  const hvKey = s0 => { const s = normHeat(s0), h = s.hvac || {}; return 'v2:' + JSON.stringify([srcKey(h), !!h.interlock, rowsKey(s, ['hvCool', 'hvComp', 'hvSupp', 'hvHeat', 'hvStore', 'hvSpace', 'hvAir'])]); };
  const heatKey = s0 => { const s = normHeat(s0); return 'v2:' + JSON.stringify([srcKey(s.hvac || {}), rowsKey(s, ['hvHeat', 'hvSpace'])]); };
  // The basis for "No" is tied to the equipment and to the answer it was written for.
  const noteKey = s0 => hvKey(s0) + '|' + ((s0.hvac || {}).together || '');
  // Keys saved before round 10 (4ea7150). A saved confirmation is carried over only when this rebuilds it exactly.
  const legacyKeys = s0 => { const s = normHeat(s0), h = s.hvac || {}, src = { heatpump: false, furnace: false, storage: false, space: false, ...(h.heatSrc || {}) };
    const rk = ks => ks.map(k => (Array.isArray(s[k]) ? s[k] : []).filter(r => num(r.va)).map(r => [num(r.va), Math.max(1, parseInt(r.qty) || 1)]));
    return { hv: JSON.stringify([src, !!h.interlock, rk(['hvCool', 'hvComp', 'hvSupp', 'hvHeat', 'hvStore', 'hvSpace', 'hvAir'])]), heat: JSON.stringify([src, rk(['hvHeat', 'hvSpace'])]) }; };
  // 120.6 answer: 'interlock' (an interlock or the controls prevent it), 'unlikely' (a finding that simultaneous
  // use is unlikely), 'yes'. '' when unanswered, or when the heating or cooling equipment changed after answering.
  const hvAnswer = s => { const h = s.hvac || {}, a = h.together; if (!['interlock', 'unlikely', 'yes'].includes(a)) return { a: '' };
    if (h.togetherKey != null && h.togetherKey !== hvKey(s)) return { a: '', stale: true };
    // A "No" counts only with a basis recorded for this same equipment (an old note doesn't carry over).
    const basis = String(h.togetherNote || '').trim() && (h.noteKey == null || h.noteKey === noteKey(s));
    return { a, basis: !!basis }; };
  // Separately controlled units for 120.82(C)(4)-(5): a whole number from 1 to the heating units entered, confirmed
  // by the user for the equipment as it is now.
  const ctrlCount = s => { const h = s.hvac || {}, raw = String(h.ctrlUnits ?? '').trim();
    if (raw === '') return { n: 0 };
    const sh = normHeat(s), eq = ['hvHeat', 'hvSpace'].filter(k => (sh.hvac.heatSrc || {})[k === 'hvHeat' ? 'furnace' : 'space'])
      .reduce((t, k) => t + (sh[k] || []).filter(r => num(r.va)).reduce((u, r) => u + Math.max(1, parseInt(r.qty) || 1), 0), 0);
    if (!/^\d+$/.test(raw) || +raw < 1) return { n: 0, bad: `"${raw}" is not a whole number of units` };
    if (+raw > eq) return { n: 0, bad: `${raw} units is more than the ${eq} heating unit(s) entered. Enter each separately controlled section as its own row` };
    if (h.ctrlFrom === 'legacy') return { n: 0, legacy: +raw };
    if (h.ctrlKey != null && h.ctrlKey !== heatKey(s)) return { n: 0, stale: +raw };
    return { n: +raw }; };
  const ambiguousInterlock = s0 => { const s = normHeat(s0); return !!(s.hvac?.heatSrc?.heatpump && s.hvac.interlock &&
    ['hvComp', 'hvSupp'].some(key => (s[key] || []).reduce((count, row) =>
      count + (num(row.va) ? qtyOf(row) : 0), 0) > 1)); };

  function hvacParts(s0) {
    const s = normHeat(s0), h = s.hvac || {}, src = h.heatSrc || {}, over = s._over || [];
    // Each HVAC category is a list of rows {name, qty, va each}; older saves held one VA field plus <field>Qty.
    const rowsOf = (key, f) => (Array.isArray(s[key]) ? s[key] : [{ va: h[f], qty: h[f + 'Qty'] }])
      .map(r => ({ q: qtyOf(r, over), va: num(r.va), isNew: !!r.isNew, v240: r.v240, leg: r.leg })).filter(r => r.va);
    // Only the ticked heat sources count. heat = central furnace / strips, stor = thermal storage, xheat = space
    // heaters (baseboard, wall, bath or other separately controlled heaters).
    const on = (k, key, f) => src[k] ? rowsOf(key, f) : [];
    const L = { cool: rowsOf('hvCool', 'cool'), comp: on('heatpump', 'hvComp', 'hpComp'), supp: on('heatpump', 'hvSupp', 'hpSupp'), blower: rowsOf('hvAir', 'blower'),
      heat: on('furnace', 'hvHeat', 'heat'), stor: on('storage', 'hvStore', ''), xheat: on('space', 'hvSpace', '') };
    // tot(k) sums a category; tot(k, true/false) sums only its new / existing rows (120.83).
    const tot = (k, nw) => L[k].reduce((t, r) => t + (nw == null || r.isNew === nw ? r.q * r.va : 0), 0);
    const big = k => L[k].reduce((m, r) => Math.max(m, r.va), 0);
    // "3,000", "2 × 3,000 = 6,000" or "2 × 3,000 + 2,400 = 8,400"
    const d = k => { const rs = L[k]; if (!rs.length) return '0'; if (rs.length === 1 && rs[0].q === 1) return fmt(rs[0].va);
      return rs.map(r => r.q > 1 ? `${r.q} × ${fmt(r.va)}` : fmt(r.va)).join(' + ') + ` = ${fmt(tot(k))}`; };
    // Air handler wiring: a gas furnace blower (no electric heat) defaults to 120 V; an electric air handler to 240 V.
    const airDflt = !!(src.heatpump || src.furnace || src.storage);
    const air120 = L.blower.filter(r => !is240(r, airDflt)).reduce((t, r) => t + r.q * r.va, 0);
    const motorsFor = (key, label, default240) => L[key].map(row => ({
      n: label, va: row.va, v120: !is240(row, default240)
    }));
    // 120 V rows of a mode, one item per unit, for the leg and neutral calculations. Cooling and space heaters
    // default to 240 V; the air handler defaults by heat source (a gas furnace blower is 120 V).
    const rows120 = keys => keys.flatMap(k => ['cool', 'xheat', 'blower'].includes(k) ? L[k].filter(r => !is240(r, k === 'blower' ? airDflt : true))
      .flatMap(r => Array.from({ length: r.q }, () => ({ n: NAME[k], va: r.va, motor: k !== 'xheat', leg: r.leg, isNew: r.isNew }))) : []);
    const xUnits = L.xheat.reduce((t, r) => t + r.q, 0), heatUnits = L.heat.reduce((t, r) => t + r.q, 0);
    // Operating modes. Each lists the categories that run together. All ticked heat sources run together in
    // heating; an interlocked heat pump gives two heating modes (compressor only, strips only), each with the other
    // heat sources. The air handler runs in every mode.
    const NAME = { heat: 'Electric furnace / strips', stor: 'Thermal storage', comp: 'Heat pump compressor', supp: 'Supplemental heat', xheat: 'Space heaters', cool: 'A/C or heat pump cooling', blower: 'Air handler / furnace' };
    const tot0 = k => tot(k);
    const join = ks => ks.map((k, i) => i ? NAME[k].toLowerCase() : NAME[k]).join(' + ');
    const heatModes = [], hp = ['comp', 'supp'].filter(k => tot0(k)), base = ['heat', 'stor', 'xheat'].filter(k => tot0(k));
    const plus = base.length ? ' + ' + join(base).toLowerCase() : '';
    if (hp.length === 2 && h.interlock && !ambiguousInterlock(s)) {
      heatModes.push({ keys: ['comp', ...base], label: 'Heat pump compressor (strips locked out)' + plus });
      heatModes.push({ keys: ['supp', ...base], label: 'Supplemental heat (compressor locked out)' + plus });
    } else if (hp.length || base.length) heatModes.push({ keys: [...hp, ...base], label: join([...hp, ...base]) });
    heatModes.forEach(m => m.kind = 'heat');
    // 120.6 lets the smaller of heating and cooling be left out only when they can't run at the same time. The user
    // answers that (hvac.together: 'no' / 'yes'); with 'yes' every heating mode also carries the cooling.
    // Unanswered (or answered for other equipment) counts both, as a conservative preview; the result is provisional.
    const ans = hvAnswer(s), together = ans.a !== 'interlock' && ans.a !== 'unlikely' && tot0('cool') && heatModes.length;
    // "No" with a heat pump covers its own changeover only: other electric heat (furnace, storage, space heaters)
    // is independent of it, so it is counted with the cooling as well (the reversing compressor once per mode).
    const indep = !together && hp.length && base.length && tot0('cool');
    const modes = together ? heatModes.map(m => ({ kind: 'both', keys: [...m.keys, 'cool'], label: m.label + ' + cooling (can run together)' }))
      : [...heatModes, ...(tot0('cool') ? [indep ? { kind: 'both', keys: ['cool', ...base], label: 'Cooling + ' + join(base).toLowerCase() + ' (independent of the heat pump)' } : { kind: 'cool', keys: ['cool'], label: 'Cooling' }] : [])];
    if (!modes.length && tot0('blower')) modes.push({ kind: 'air', keys: [], label: 'Air handler / furnace only' });
    modes.forEach(m => { if (tot0('blower')) m.keys.push('blower');
      m.va = m.keys.reduce((t, k) => t + tot0(k), 0);
      m.desc = m.keys.map(k => `${NAME[k]} ${d(k)}`).join(' + ') + ' VA';
      m.motors = [...(m.keys.includes('comp') ? [{ n: 'Heat pump compressor', va: big('comp') }] : []), ...(m.keys.includes('cool') ? motorsFor('cool', 'A/C compressor', true) : []),
        ...(m.keys.includes('blower') ? motorsFor('blower', 'Air handler / furnace blower', airDflt) : [])]; });
    const both = !!(tot0('cool') && heatModes.length), asked = !!ans.a;
    // A heat pump's heating and cooling are one machine: counting both needs confirmation that the cooling is separate.
    const hpTwice = !!(together && ans.a === 'yes' && src.heatpump && tot0('cool') && (tot0('comp') || tot0('supp')) && !(h.hpCoolSeparate && (h.sepKey == null || h.sepKey === hvKey(s))));
    return { both, indep: !!indep, together: !!together, asked, answer: ans.a, basis: !!ans.basis, stale: !!ans.stale, hpTwice, blower: tot('blower'), cool: tot('cool'), src, heat: tot('heat'), stor: tot('stor'), comp: tot('comp'), supp: tot('supp'), xheat: tot('xheat'), xUnits, heatUnits,
      blowerEach: big('blower'), coolEach: big('cool'), compEach: big('comp'), d, tot, modes, air120, rows120,
      interlock: !!h.interlock && !ambiguousInterlock(s) };
  }

  // A row with Qty > 1 is counted as that many separate units, so count-based rules
  // (75% for four or more appliances, Table 120.55 columns, the 7,200 VA EV minimum, largest motor) still apply.
  function expandQty(arr, over) {
    const out = [];
    (arr || []).forEach(it => { const q = qtyOf(it, over);
      for (let i = 0; i < q; i++) out.push(q > 1 ? { ...it, qty: 1, name: (it.name || '') + ` (${i + 1} of ${q})` } : it); });
    return out;
  }
  // EV setpoints count only when the user confirms a listed load-management system enforces them (120.7);
  // otherwise they are dropped here and a warning says so.
  // 120.7 credit is given only for what was confirmed: a listed system that monitors and controls just the chargers,
  // with the system and its settings documented for these chargers. The documentation is tied to the charger rows
  // and the answers below; any change (or a file that can't show it) drops back to nameplate.
  const evKey = s => 'v2:' + JSON.stringify([(s.evse || []).filter(evOn).map(e => [String(e.name || '').trim(), num(e.va), Math.max(1, parseInt(e.qty) || 1), num(e.setpoint), is240(e, true)]),
    s.evPcs || '', s.evShare || '', s.evOverload || '', String(s.evOcpd ?? '').trim(), String(s.evDoc || '').trim()]);
  const evState = s => { const sp = (s.evse || []).filter(e => evOn(e) && num(e.setpoint));
    const multi = sp.filter(e => (parseInt(e.qty) || 1) > 1).length;
    if (s.evPcs !== 'ctl' || !sp.length) return { credit: false, sp: sp.length, multi };
    if (!String(s.evDoc || '').trim()) return { credit: false, sp: sp.length, multi, why: 'nodoc' };
    if (s.evKey != null && s.evKey !== evKey(s)) return { credit: false, sp: sp.length, multi, why: 'stale' };
    // One shared/each answer covers one row with Qty over 1; with more, each charger is counted at its setting.
    return { credit: true, sp: sp.length, multi, group: s.evShare === 'group' && multi === 1 }; };
  const prep = s0 => { const s = normHeat(s0), over = [], es = evState(s);
    // 120.7: a setting replaces the nameplate only when credited (evState). A single row of several chargers
    // held to one shared limit counts that limit once.
    const ev = es.credit ? (s.evse || []).map(e => num(e.setpoint) && es.group && (parseInt(e.qty) || 1) > 1
        ? { ...e, va: num(e.va) * Math.min(QMAX, parseInt(e.qty) || 1), qty: 1, name: `${e.name || 'EV chargers'} (${parseInt(e.qty)} sharing one limit)` } : e)
      : (s.evse || []).map(e => ({ ...e, setpoint: '' }));
    return { ...s, _raw: s, _evCredit: es.credit, _inputProblems: inputProblems(s), _missingEvRating: (s.evse || []).some(e => num(e.setpoint) && !num(e.va) && !es.credit), _over: over, cooking: expandQty(s.cooking, over), dryers: expandQty(s.dryers, over), appliances: expandQty(s.appliances, over), evse: expandQty(ev, over), other: expandQty(s.other, over) }; };
  // Warnings every method shares: quantities over the limit, the laundry minimum, EV setpoints above nameplate.
  function commonWarn(s, warn) {
    if (!String((s.job || {}).nec || '').trim()) warn.push('Record the permitting authority (AHJ) and the NEC edition it enforces under Job details. This worksheet follows NEC 2026 Article 120; where the AHJ has adopted another edition, it is not a permit calculation.');
    if ((parseInt(s.laundry) || 0) < 1) warn.push('A one-family dwelling needs at least one 20 A laundry circuit (210.11(C)(2)). Counted as 1 circuit at 1,500 VA (120.52(B)).');
    if (!s.evPcs && (s.evse || []).some(e => num(e.setpoint))) warn.push('EV setpoints are ignored until you choose what the listed load-management system monitors (120.7). Chargers are counted at nameplate (7,200 VA where the nameplate isn\'t entered).');
    if (s.evPcs === 'mixed' && (s.evse || []).some(e => num(e.setpoint))) warn.push('The load-management system also monitors other loads. 120.7 then sizes on the system\'s minimum operating setting with the 80% limit on the monitored overcurrent device, which this calculator does not model. Chargers are counted at nameplate; have the arrangement reviewed.');
    if (s.evPcs === 'ctl') (s.evse || []).forEach(e => { if (num(e.setpoint) && num(e.va) && num(e.setpoint) > num(e.va)) warn.push(`${e.name || 'EV charger'}: setpoint ${fmt(num(e.setpoint))} VA is above the ${fmt(num(e.va))} VA nameplate. Check the entry.`); });
  }
  // Assumptions the result rests on, printed with it (and on the PDF and Excel exports).
  // 120.7 check when the listed system provides overload protection: every charger setting on the monitored
  // device, added together, may not exceed 80% of that device. All setpoint rows are taken as on one device.
  const evPcsCheck = s => { const rows = (s.evse || []).filter(e => evOn(e) && num(e.setpoint)), es = s._evCredit == null ? evState(s) : { credit: s._evCredit, group: false };
    if (!es.credit || !rows.length) return { need: false };
    const raw = String(s.evOcpd ?? '').trim(), oc = /^\d+$/.test(raw) && +raw > 0 ? +raw : 0, bad = raw !== '' && !oc;
    const amps = rows.reduce((t, e) => t + num(e.setpoint) / (is240(e, true) ? 240 : 120) * (es.group ? 1 : Math.max(1, parseInt(e.qty) || 1)), 0);
    return { need: true, ans: s.evOverload || '', oc, bad, raw, amps: Math.round(amps * 10) / 10, over: !!(s.evOverload === 'yes' && oc && amps > 0.8 * oc + 1e-9) }; };
  const s0Of = s => s._raw || s;
  const assumeWarn = (s, h, warn) => {
    const spRows = (s.evse || []).filter(e => evOn(e) && num(e.setpoint));
    { const es = evState(s0Of(s));
      if (s.evPcs === 'ctl' && es.sp && es.why === 'nodoc') warn.push('EV setpoints are not used yet: record the listed load-management system and its settings for these chargers under EV chargers (120.7). Chargers are counted at nameplate until then.');
      if (s.evPcs === 'ctl' && es.sp && es.why === 'stale') warn.push('The EV chargers or load-management answers changed after the system and settings were documented (or the file can\'t show which setup they were written for). Chargers are counted at nameplate until you edit or retype the documentation under EV chargers to confirm it (120.7).');
      if (es.credit && es.multi > 1 && s.evShare === 'group') warn.push('More than one charger row with Qty over 1 has a setpoint. One "shared by the row" answer can\'t cover them all, so each charger is counted at its setting and the result is provisional. Enter chargers that share a limit as the only row with Qty over 1, or have the arrangement reviewed (120.7).'); }
    if (s._evCredit && spRows.some(e => (parseInt(e.qty) || 1) > 1) && !s.evShare) warn.push('A charger row with Qty over 1 has a setpoint. Say under EV chargers whether each charger has its own limit or the chargers on the row share one; until then each is counted at the setpoint and the result is provisional.');
    { const c = evPcsCheck(s);
      if (c.need && !c.ans) warn.push('Say under EV chargers whether the load-management system provides overload protection for the overcurrent device it monitors. Its settings may then not exceed 80% of that device (120.7). Until then the result is provisional.');
      if (c.need && c.ans === 'yes' && c.bad) warn.push(`The monitored overcurrent device rating "${c.raw}" is not a whole number of amps. Enter the device's rating; until then the result is provisional.`);
      if (c.need && c.ans === 'yes' && !c.oc && !c.bad) warn.push('The load-management system provides overload protection: enter the rating of the overcurrent device it monitors under EV chargers, for the 80% check (120.7). Until then the result is provisional.');
      if (c.need && c.ans === 'yes' && c.oc) warn.push(`120.7 check: the charger settings add up to ${c.amps} A on the ${c.oc} A monitored device (80% is ${0.8 * c.oc} A)${c.over ? ': too high. Lower the settings or check the device; the result is provisional.' : '.'} Confirmed: all load-managed chargers are on that one monitored device. Branch circuits and equipment are not checked here.`);
      if (c.need && c.ans === 'multi') warn.push('The load-managed chargers are on more than one monitored device. Each device needs its own 80% check, which this calculator does not model: the result is provisional (120.7).');
      if (c.need && c.ans === 'no') warn.push('The documented system does not provide overload protection for a monitored device, so no 80% device check applies. The setpoints are used as documented; branch circuits and equipment are not checked here (120.7).'); }
    if (s.evPcs === 'mixed' && !spRows.length && (s.evse || []).some(evOn)) warn.push('Load management that also monitors other loads is selected, but no setpoint is entered: chargers are counted at nameplate, with no load-management credit (120.7). The system itself is not checked.');
    if (s._evCredit && spRows.length) warn.push('EV setpoints are used in place of nameplate because the listed system monitors and controls only the chargers (120.7). Each row\'s setpoint must be that system\'s setting for the charger(s) on the row. A system that also monitors other loads, or manages the whole service, is not modeled.');
    const note = String((s.hvac || {}).togetherNote || '').trim();
    if (h.both && h.answer === 'interlock') warn.push('Heating and cooling are taken as noncoincident because an interlock or the controls prevent them running together; only the larger is counted (120.6).' + (h.basis ? ` Basis recorded: ${note}.` : ' No basis is recorded for this equipment: name the listed interlock or control under Heating and cooling. The result is provisional until then.'));
    if (h.both && h.answer === 'unlikely') warn.push('Heating and cooling are taken as noncoincident on a finding that simultaneous use of the feeder or service loads is unlikely; only the larger is counted (120.6).' + (h.basis ? ` Basis recorded: ${note}.` : ' No basis is recorded for this equipment: state the finding under Heating and cooling. The result is provisional until then.'));
    if (h.indep) warn.push('There is a heat pump and other electric heat. "No" covers the heat pump\'s own changeover only: the other electric heat doesn\'t depend on it and can run while the heat pump cools, so it is counted with the cooling (120.6). The heat pump compressor is counted once in each mode.');
    if (h.hpTwice) warn.push('Heating and cooling are both counted, and a heat pump is ticked. If the cooling row is the same heat pump, it can\'t heat and cool at once: answer "No: interlock or controls". If the cooling is separate equipment, tick that under Heating and cooling. The result is provisional until then.');
    if (h.both && h.stale) warn.push('The heating or cooling equipment changed after the 120.6 answer was given. Answer again under Heating and cooling; until then both are counted and the result is provisional.');
    else if (h.both && !h.asked) warn.push('Answer under Heating and cooling whether heating and cooling can run at the same time (120.6). Until then both are counted, as a conservative preview, and the result is provisional.');
    if (h.together && h.answer === 'yes') warn.push('Heating and cooling can run at the same time, so both are counted (120.6).');
    if (s.method === 'existing') return;
    const ev = (s.evse || []).filter(evOn);
    const loose = [...(s.appliances || []), ...(s.other || [])].filter(r => num(r.va) && !is240(r)).concat(ev.filter(e => !is240(e, true)), h.rows120(['cool', 'xheat', 'blower']).filter(r => r.va)).some(r => r.leg !== 'A' && r.leg !== 'B');
    if (loose) warn.push('Assumption: 120 V loads without a set leg are placed by the calculator (largest first, on the lighter leg) for the neutral and heavier-leg checks. Set the actual leg where the panel layout is known.');
  };
  const overWarn = (s, warn) => { if (s._over.length) warn.push(`Qty above ${QMAX} is counted as ${QMAX}: ${[...new Set(s._over)].join(', ')}. Split the row or check the entry.`); };
  // Table 120.54 (NFPA 70-2026): 1–2 dryers 100%, 3–5 80%, 6 75%, then falling with the count.
  const dryerPct = n => n <= 2 ? 100 : n <= 5 ? 80 : n === 6 ? 75 : n === 7 ? 65 : n === 8 ? 60 : n === 9 ? 55 : n === 10 ? 50 : n === 11 ? 47
    : n <= 23 ? 47 - (n - 11) : n <= 42 ? 35 - 0.5 * (n - 23) : 25;

  function standard(s0) {
    const s = prep(s0);
    const lines = [], warn = [];
    const sqft = num(s.sqft), sa = Math.max(2, parseInt(s.sa) || 0), ld = Math.max(1, parseInt(s.laundry) || 0);
    commonWarn(s0, warn);
    // 1. General lighting group
    const gl = sqft * 2, sav = sa * 1500, lav = ld * 1500, grp = gl + sav + lav;
    const glDem = Math.min(grp, 3000) + Math.max(0, Math.min(grp, 120000) - 3000) * 0.35 + Math.max(0, grp - 120000) * 0.25;
    lines.push({ ref: '120.41', label: 'General lighting and receptacles', detail: `${fmt(sqft)} ft² × 2 VA`, va: gl, sub: true, x: { qty: sqft, qu: 'ft²', rate: 2, ru: 'VA per ft²', conn: gl, basis: 'Dwelling unit load' } });
    lines.push({ ref: '120.52(A)', label: 'Small-appliance circuits', detail: `${sa} × 1,500 VA`, va: sav, sub: true, x: { qty: sa, qu: 'circuits', rate: 1500, ru: 'VA per circuit', conn: sav, basis: 'Minimum of two circuits' } });
    lines.push({ ref: '120.52(B)', label: 'Laundry circuit', detail: `${ld} × 1,500 VA`, va: lav, sub: true, x: { qty: ld, qu: 'circuits', rate: 1500, ru: 'VA per circuit', conn: lav, basis: 'Minimum of one circuit' } });
    lines.push({ ref: 'Table 120.45', label: 'General lighting demand', detail: `${fmt(grp)} VA: first 3,000 at 100%, next at 35%`, va: glDem, x: { conn: grp, basis: 'First 3,000 VA at 100%, 3,001 to 120,000 VA at 35%, remainder at 25%' } });
    // 2. Fastened-in-place appliances
    const apps = (s.appliances || []).filter(x => num(x.va));
    const appSum = apps.reduce((t, x) => t + num(x.va), 0);
    // 120.53: the 75% factor applies to four or more appliances rated 500 W (¼ hp) or more. Smaller ones neither
    // count toward the four nor get the 75%; they stay at 100%.
    // Eligibility is the user's per-appliance tick (nameplate 500 W or ¼ hp or more); VA is used for the load.
    const big = apps.filter(a => r53(a, s)), bigSum = big.reduce((t, x) => t + num(x.va), 0);
    const four = big.length >= 4, appDem = four ? bigSum * 0.75 + (appSum - bigSum) : appSum;
    if ((s.rated53 === true || s.r53Legacy) && !four) warn.push('This job is from an older version that confirmed 120.53 ratings once for all appliances. Tick 500 W+ on each appliance whose nameplate is 500 W or ¼ hp or more; until four are ticked, appliances are taken at 100%.');
    if (!four && apps.filter(elig53).length >= 4) warn.push('Four or more appliances may qualify for the 120.53 75% factor. Tick "500 W+" on each appliance whose nameplate is 500 W or ¼ hp or more; four or more ticked take 75%.');
    const smallN = apps.length - big.length;
    if (apps.length) lines.push({ ref: '120.53', label: 'Fastened-in-place appliances',
      detail: four ? `${big.length} appliance(s) rated 500 W or ¼ hp or more, ${fmt(bigSum)} VA × 75%` + (smallN ? `; ${smallN} not ticked, ${fmt(appSum - bigSum)} VA at 100%` : '')
        : `${apps.length} appliance(s), ${fmt(appSum)} VA at 100% (fewer than four ticked as rated 500 W or ¼ hp or more)`,
      va: appDem, x: { qty: apps.length, qu: 'appliances', conn: appSum, pct: appSum ? Math.round(appDem / appSum * 1000) / 10 : 100, basis: four ? '75% of the four or more ticked as rated 500 W or ¼ hp or more' + (smallN ? '; the others at 100%' : '') : '100% when fewer than four are ticked as rated 500 W or ¼ hp or more' },
      parts: apps.map(a => ({ label: a.name || 'Appliance', conn: num(a.va), pct: four && r53(a, s) ? 75 : 100, basis: (a.motor ? 'Motor' : '') + (!r53(a, s) ? (a.motor ? '; ' : '') + 'Not ticked as 500 W or ¼ hp or more: not counted toward the four, at 100%' : '') })) });
    // 3. Dryers
    // A dryer row with a name but no rating is a dryer of unknown nameplate: 5,000 VA, and the result is provisional.
    const dr = (s.dryers || []).filter(dryOn); let drDem = 0;
    if (dr.length) {
      const dv = dr.reduce((t, x) => t + Math.max(5000, num(x.va)), 0), dp = dryerPct(dr.length);
      drDem = dv * dp / 100;
      lines.push({ ref: '120.54', label: 'Clothes dryer' + (dr.length > 1 ? 's' : ''), detail: (dr.length > 2 ? `${dr.length} dryers, ${fmt(dv)} VA × ${dp}% (Table 120.54)` : dr.map(x => !num(x.va) ? 'nameplate not entered → 5,000 VA' : num(x.va) < 5000 ? `${fmt(num(x.va))} → 5,000 VA min` : `${fmt(num(x.va))} VA`).join(', ')), va: drDem, x: { qty: dr.length, qu: 'dryers', conn: dv, pct: dp, basis: 'Larger of 5,000 VA or nameplate, each' + (dr.length > 2 ? `; Table 120.54, ${dp}% for ${dr.length} dryers` : '') }, parts: dr.map(d => ({ label: d.name || 'Dryer', qty: num(d.va), qu: 'VA nameplate', conn: Math.max(5000, num(d.va)), basis: num(d.va) < 5000 ? '5,000 VA minimum applies' : 'Nameplate' })) });
    }
    // 4. Cooking
    // Note 6 is written for the branch-circuit load (one cooktop and up to two wall ovens on one branch circuit in
    // the same room). The service uses each unit separately; the Note 6 figure is shown for the branch circuit only.
    const combine = false, n6 = s.cookCombine && s.cookVerified;
    const ck = cooking(s.cooking || [], combine);
    const ckList = (s.cooking || []).filter(c => num(c.kw));
    if (ck.va) lines.push({ ref: 'Table 120.55', label: 'Cooking equipment', detail: ck.notes.join('; '), va: ck.va, x: { qty: ckList.length, qu: 'appliances', conn: ckList.reduce((t, c) => t + num(c.kw) * 1000, 0), basis: combine ? 'Table 120.55, Note 6 (treated as one range)' : 'Table 120.55, by column' }, parts: ck.parts });
    ck.notes.filter(n => n.includes('27 kW') || n.includes('more than 12')).forEach(n => warn.push(n));
    if (n6 && ckList.length >= 2 && ckList.length <= 3) { const b = cooking(s.cooking || [], true);
      warn.push(`Table 120.55 Note 6 (branch circuit): if these are one counter-mounted cooktop and one or two wall ovens on one branch circuit in the same room, that circuit's load is ${fmt(b.va)} VA (treated as one range). Note 6 is a branch-circuit rule, so the service calculation above uses each unit separately (${fmt(ck.va)} VA).`); }
    else if (n6) warn.push(`Note 6 covers one counter-mounted cooktop and one or two wall ovens on one branch circuit; ${ckList.length} cooking unit(s) are entered. The service uses each unit separately.`);
    // 5–8. Heating vs cooling (120.51, 120.6), largest motor (120.50), EVSE (120.57), other loads.
    // Every permitted HVAC operating mode is run through the whole result: its VA, the 25% of the largest motor,
    // and the heavier-leg check. The mode giving the highest heavier-leg current governs the service. The neutral
    // takes its own maximum across the modes (120.61), which may come from a different mode.
    const h = hvacParts(s);
    assumeWarn(s, h, warn);
    const baseMotors = [...apps, ...(s.other || []).filter(x => num(x.va))].filter(x => x.motor).map(x => ({ n: x.name || 'Motor', va: num(x.va), v120: !is240(x) }));
    const top = ms => ms.reduce((m, x) => x.va > m.va ? x : m, { va: 0 });
    const evLines = (s.evse || []).filter(evOn).map(e => { const r = evseVA(e); return { ref: '120.57', label: e.name || 'EV charger', detail: r.how + ' at 100%', va: r.va, x: { qty: r.np, qu: 'VA nameplate', conn: r.va, pct: 100, basis: r.basis } }; });
    const othLines = (s.other || []).filter(x => num(x.va)).map(x => ({ ref: '—', label: x.name || 'Other load', detail: 'At 100%', va: num(x.va), x: { conn: num(x.va), pct: 100, basis: 'At 100%' } }));
    // 120 V loads that don't depend on the HVAC mode, one item per unit, at Standard-method demand.
    const fixed120 = [
      ...apps.filter(a => !is240(a)).map(a => ({ n: a.name || 'Appliance', va: num(a.va) * (four && r53(a, s) ? 0.75 : 1), mva: a.motor ? num(a.va) : 0, leg: a.leg })),
      ...(s.evse || []).filter(e => evOn(e) && !is240(e, true)).map(e => ({ n: e.name || 'EV charger', va: evseVA(e).va, mva: 0, leg: e.leg })),
      ...(s.other || []).filter(x => num(x.va) && !is240(x)).map(x => ({ n: x.name || 'Other load', va: num(x.va), mva: x.motor ? num(x.va) : 0, leg: x.leg }))];
    const pre = lines.filter(l => !l.sub).reduce((t, l) => t + l.va, 0) + [...evLines, ...othLines].reduce((t, l) => t + l.va, 0);
    const nb = [{ label: 'General lighting, small-appliance and laundry (Table 120.45 demand)', va: glDem }];
    if (ck.va) nb.push({ label: 'Cooking at 70% of demand (120.61(B))', va: ck.va * 0.7 });
    if (drDem) nb.push({ label: 'Dryers at 70% of demand (120.61(B))', va: drDem * 0.7 });
    const bal = nb.reduce((t, p) => t + p.va, 0);
    const evalMode = m => {
      const motors = [...baseMotors, ...(m ? m.motors : [])].sort((x, y) => y.va - x.va);
      const motorVA = motors.length && motors[0].va ? motors[0].va * 0.25 : 0;
      const items = [...fixed120, ...(m ? h.rows120(m.keys).map(r => ({ n: r.n, va: r.va, mva: r.motor ? r.va : 0, leg: r.leg })) : [])];
      const lg = legSplit(items);
      const sum = pre + (m ? m.va : 0) + motorVA;
      // Each leg: loads on both legs ÷ 240 V, its own 120 V loads ÷ 120 V, and 25% of the largest motor on it
      // (240 V motors are on both legs), as Annex D Example D1(b) does.
      const m240 = motors.filter(x => !x.v120).reduce((t, x) => Math.max(t, x.va / V), 0);
      const mLeg = side => Math.max(m240, ...side.filter(i => i.mva).map(i => i.mva / 120));
      const base = (sum - motorVA - lg.A - lg.B) / V;
      const legA = base + lg.A / 120 + 0.25 * mLeg(lg.onA), legB = base + lg.B / 120 + 0.25 * mLeg(lg.onB);
      const heavy = Math.max(legA, legB, sum / V);
      // Neutral: loads on both legs ÷ 240 V + the heavier leg's 120 V load ÷ 120 V, each leg with 25% of the
      // largest 120 V motor on that leg.
      const n120 = side => side.filter(i => i.mva).reduce((t, i) => Math.max(t, i.mva), 0) * 0.25;
      const nA = lg.A + n120(lg.onA), nB = lg.B + n120(lg.onB), heavyN = Math.max(nA, nB);
      return { m, motors, motorVA, items, lg, legA, legB, heavy, sum, nA, nB, heavyN, na: bal / V + heavyN / 120,
        score: m ? m.va + 0.25 * top([...baseMotors, ...m.motors]).va : 0 };
    };
    const runs = h.modes.length ? h.modes.map(evalMode) : [evalMode(null)];
    const g = runs.reduce((b, r) => !b || r.heavy > b.heavy + 1e-9 || (Math.abs(r.heavy - b.heavy) <= 1e-9 && r.score > b.score) ? r : b, null);
    const gov = g.m, hv = gov ? gov.va : 0;
    if (gov) lines.push({ ref: '120.51 / 120.6', label: gov.kind === 'cool' ? 'Cooling governs' : gov.kind === 'heat' ? 'Heating governs: ' + gov.label : gov.kind === 'both' ? 'Heating and cooling together: ' + gov.label : 'Air handler / furnace (no electric heat or cooling)',
      detail: gov.desc + (runs.length > 1 ? ` (other mode${runs.length > 2 ? 's' : ''} omitted: ${runs.filter(r => r !== g).map(r => `${r.m.label} ${fmt(r.m.va)} VA`).join('; ')})` : ''), va: hv,
      x: { conn: hv, pct: 100, basis: 'Largest operating mode after its 25% motor allowance and the heavier-leg check; the others are noncoincident and omitted (120.6)' },
      parts: runs.length > 1 ? runs.map(r => ({ label: r.m.label, conn: r.m.va, va: r.heavy * V, basis: (r === g ? 'Used' : 'Omitted') + '; VA column is the result with this mode (heavier leg × 240 V)' })) : [] });
    const motors = g.motors;
    if (g.motorVA) lines.push({ ref: '120.50', label: '25% of largest motor', detail: `${motors[0].n}: ${fmt(motors[0].va)} VA × 25%`, va: g.motorVA, x: { conn: motors[0].va, pct: 25, basis: 'Largest motor: ' + motors[0].n } });
    lines.push(...evLines, ...othLines);
    overWarn(s, warn);
    const items = g.items, lg = g.lg, legA = g.legA, legB = g.legB;
    if (g.heavy * V - g.sum > 0.5) lines.push({ ref: '120.5 / Annex D', label: 'Heavier leg: 120 V loads on separate legs',
      detail: `Leg A ${Math.round(legA * 10) / 10} A, Leg B ${Math.round(legB * 10) / 10} A, each with 25% of the largest motor on it; the service is sized on the heavier leg` + (items.some(i => !i.leg) ? '. Loads without a set leg are placed largest first on the lighter leg' : ''), va: g.heavy * V - g.sum,
      x: { conn: g.heavy * V - g.sum, pct: 100, basis: 'Added so that total ÷ 240 V equals the heavier leg' } });
    const total = lines.filter(l => !l.sub).reduce((t, l) => t + l.va, 0);
    const res = finish(lines, total, warn, s, [...(ck.notes.some(n => n.includes('27 kW') || n.includes('more than 12')) ? ['Cooking equipment outside Table 120.55'] : []), ]);
    // Service neutral (120.61): the largest across the permitted modes, which need not be the mode governing the service.
    const nrun = runs.reduce((b, r) => !b || r.na > b.na ? r : b, null);
    const na = nrun.na, nva = na * V, nadj = na > 200 ? 200 + (na - 200) * 0.7 : na;
    res.neutral = { va: nva, bal, leg: nrun.heavyN, legA: nrun.nA, legB: nrun.nB, legA0: lg.A, legB0: lg.B, legAmps: [legA, legB], items: nrun.items.length,
      est: nrun.items.filter(i => i.va && i.leg !== 'A' && i.leg !== 'B').length, set: nrun.items.filter(i => i.va && (i.leg === 'A' || i.leg === 'B')).length,
      mode: nrun !== g && nrun.m ? nrun.m.label : '', amps: amps(nadj * V), over200: na > 200, rawAmps: amps(nva),
      parts: [...nb, ...(nrun.items.length ? [{ label: `Heavier leg's 120 V loads (${fmt(nrun.heavyN)} VA ÷ 120 V, shown as ${fmt(2 * nrun.heavyN)} VA at 240 V)`, va: 2 * nrun.heavyN }] : [])] };
    res.heavyAmps = g.heavy;
    return res;
  }

  function optional(s0) {
    const s = prep(s0);
    const lines = [], warn = [];
    const sqft = num(s.sqft), sa = Math.max(2, parseInt(s.sa) || 0), ld = Math.max(1, parseInt(s.laundry) || 0);
    commonWarn(s0, warn);
    const gl = sqft * 2, sav = (sa + ld) * 1500;
    lines.push({ ref: '120.82(B)(1)', label: 'General lighting and receptacles', detail: `${fmt(sqft)} ft² × 2 VA`, va: gl, sub: true, x: { qty: sqft, qu: 'ft²', rate: 2, ru: 'VA per ft²', conn: gl, basis: 'Dwelling unit load' } });
    lines.push({ ref: '120.82(B)(2)', label: 'Small-appliance and laundry circuits', detail: `${sa + ld} × 1,500 VA`, va: sav, sub: true, x: { qty: sa + ld, qu: 'circuits', rate: 1500, ru: 'VA per circuit', conn: sav, basis: '' } });
    const ckSum = (s.cooking || []).reduce((t, c) => t + num(c.kw) * 1000, 0);
    if (ckSum) lines.push({ ref: '120.82(B)(3)', label: 'Cooking equipment (nameplate)', detail: (s.cooking || []).filter(c => num(c.kw)).map(c => `${c.name || 'Cooking'} ${num(c.kw)} kW`).join(', '), va: ckSum, sub: true, x: { qty: (s.cooking || []).filter(c => num(c.kw)).length, qu: 'appliances', conn: ckSum, basis: 'Nameplate' }, parts: (s.cooking || []).filter(c => num(c.kw)).map(c => ({ label: c.name || 'Cooking', qty: num(c.kw), qu: 'kW', conn: num(c.kw) * 1000 })) });
    const drSum = (s.dryers || []).reduce((t, d) => t + dryVA(d), 0);
    if (drSum) lines.push({ ref: '120.82(B)(3)', label: 'Clothes dryer (nameplate)', detail: (s.dryers || []).filter(dryOn).map(d => num(d.va) ? `${fmt(num(d.va))} VA` : 'nameplate not entered → 5,000 VA').join(', '), va: drSum, sub: true, x: { qty: (s.dryers || []).filter(dryOn).length, qu: 'dryers', conn: drSum, basis: 'Nameplate' } });
    const apps = (s.appliances || []).filter(x => num(x.va));
    const appSum = apps.reduce((t, x) => t + num(x.va), 0);
    if (appSum) lines.push({ ref: '120.82(B)(3)–(4)', label: 'Fastened-in-place appliances and motors', detail: `${apps.length} item(s) at nameplate`, va: appSum, sub: true, x: { qty: apps.length, qu: 'items', conn: appSum, basis: 'Nameplate' }, parts: apps.map(a => ({ label: a.name || 'Appliance', conn: num(a.va) })) });
    const oth = (s.other || []).filter(x => num(x.va)); const othSum = oth.reduce((t, x) => t + num(x.va), 0);
    if (othSum) lines.push({ ref: '120.82(B)(3)', label: 'Other loads (nameplate)', detail: oth.map(x => x.name || 'Other').join(', '), va: othSum, sub: true, x: { qty: oth.length, qu: 'items', conn: othSum, basis: 'Nameplate' }, parts: oth.map(o => ({ label: o.name || 'Other load', conn: num(o.va) })) });
    const G = gl + sav + ckSum + drSum + appSum + othSum;
    const gDem = Math.min(G, 8000) + Math.max(0, G - 8000) * 0.4;
    lines.push({ ref: '120.82(B)', label: 'General load demand', detail: `${fmt(G)} VA: first 8,000 at 100%, remainder at 40%`, va: gDem, x: { conn: G, basis: 'First 8 kVA at 100%, remainder at 40%' } });
    // (C) heating and cooling — largest of
    const h = hvacParts(s);
    assumeWarn(s, h, warn);
    const opts = [];
    if (h.cool) opts.push({ d: `A/C or heat pump cooling at 100%: ${h.d('cool')} VA`, va: h.cool, label: 'Cooling at 100%', conn: h.cool, cooling: true });
    // Heating: 120.82(C) takes the largest of its alternatives, each written for one kind of heat: heat pump (with or
    // without supplemental heat), electric space heat (furnace / strips and space heaters together, 65% for fewer than
    // four separately controlled units, 40% for four or more), thermal storage at 100% (not combinable). When heat
    // from different alternatives can run together, no single alternative covers it: the sum is used and the
    // result is provisional (use the Standard method or get AHJ agreement).
    const hparts = [];
    if (h.comp || h.supp) {
      if (!h.supp) hparts.push({ d: `Heat pump, no supplemental heat, at 100%: ${h.d('comp')} VA`, va: h.comp, label: 'Heat pump, no supplemental heat, at 100%', conn: h.comp });
      else if (h.interlock) hparts.push({ d: `Heat pump interlocked: larger of compressor ${h.d('comp')} or 65% of supplemental ${h.d('supp')} VA`, va: Math.max(h.comp, 0.65 * h.supp), label: 'Heat pump interlocked: larger of compressor or 65% of supplemental', conn: h.comp + h.supp });
      else hparts.push({ d: `Heat pump compressor ${h.d('comp')} at 100% + 65% of supplemental ${h.d('supp')} VA`, va: h.comp + 0.65 * h.supp, label: 'Heat pump compressor at 100% plus 65% of supplemental', conn: h.comp + h.supp });
    }
    // 120.82(C)(4)-(5) count separately controlled units (thermostats), not pieces of equipment. 40% only when the
    // user enters four or more; otherwise 65%, the larger.
    const spaceVA = h.heat + h.xheat, eqUnits = h.heatUnits + h.xUnits, cc = ctrlCount(s), ctrl = cc.n, sf = ctrl >= 4 ? 0.4 : 0.65;
    if (spaceVA && cc.bad) warn.push(`Separately controlled units: ${cc.bad}. Electric space heat is taken at 65% until it is corrected (120.82(C)(4)-(5)).`);
    if (spaceVA && cc.legacy) warn.push(`${cc.legacy} separately controlled units were carried over from an older file. Confirm the count under Heating and cooling; until then electric space heat is taken at 65%.`);
    if (spaceVA && cc.stale) warn.push('The furnace or space-heater rows changed after the separately controlled units were entered. Confirm the count again; until then electric space heat is taken at 65%.');
    if (spaceVA && !ctrl && !cc.bad && !cc.legacy && !cc.stale && eqUnits >= 4) warn.push(`Electric space heat is taken at 65%. 40% applies only with four or more separately controlled units (120.82(C)(5)). Enter the number of separately controlled units (thermostats) under Heating and cooling if there are four or more.`);
    if (spaceVA) hparts.push({ d: `Electric space heat, ${ctrl ? ctrl + ' separately controlled unit(s)' : 'separately controlled units not entered'} at ${sf * 100}%: ${[h.heat ? 'furnace / strips ' + h.d('heat') : '', h.xheat ? 'space heaters ' + h.d('xheat') : ''].filter(Boolean).join(' + ')} VA`, va: sf * spaceVA,
      label: ctrl >= 4 ? 'Electric space heat, four or more separately controlled units, at 40%' : ctrl ? 'Electric space heat, fewer than four separately controlled units, at 65%' : 'Electric space heat at 65% (separately controlled units not entered)', conn: spaceVA });
    if (h.stor) hparts.push({ d: `Thermal storage at 100%: ${h.d('stor')} VA`, va: h.stor, label: 'Thermal storage at 100%', conn: h.stor });
    var mixedHeat = hparts.length > 1;
    if (hparts.length) opts.push(hparts.reduce((o, p) => ({ d: o.d + ' + ' + p.d, va: o.va + p.va, label: o.label + ' + ' + p.label, conn: o.conn + p.conn })));
    // Heating and cooling that can run together (120.6): the heating option carries the cooling as well.
    const single = [...(h.cool ? [h.cool] : []), ...hparts.map(p => p.va)].map(v => v + h.blower); // each 120.82(C) option on its own, with the air handler
    if (h.together && opts.length > 1) { const c = opts.shift(), ht = opts[0]; ht.d += ` + cooling ${h.d('cool')} VA (can run together)`; ht.va += c.va; ht.conn += c.conn; ht.label += ' + cooling (can run together)'; }
    if (!opts.length && h.blower) opts.push({ d: 'No electric heat or cooling; air handler / furnace at 100%', va: 0, label: 'Air handler / furnace only', conn: 0 });
    opts.forEach(o => { o.va += h.blower; o.conn += h.blower; });
    opts.sort((a, b) => b.va - a.va);
    const estimate = (h.together && h.cool && hparts.length) || mixedHeat;
    if (opts.length) lines.push({ ref: '120.82(C)', label: estimate ? 'Heating / A/C (planning estimate, not one 120.82(C) option)' : 'Heating / A/C (largest option)', detail: opts[0].d + (h.blower ? ` + air handler / furnace ${h.d('blower')} VA` : '') + (opts.length > 1 ? ` (next: ${fmt(opts[1].va)} VA)` : ''), va: opts[0].va,
      x: { conn: opts[0].conn, basis: (estimate ? 'Planning estimate: sources added together, not one 120.82(C) option' : 'Largest of the 120.82(C) options') + (h.blower ? '; air handler / furnace included at 100%' : '') },
      parts: opts.map((o, i) => ({ label: o.label, conn: o.conn, pct: o.conn ? Math.round(o.va / o.conn * 1000) / 10 : '', va: o.va, basis: i === 0 ? 'Used (largest)' : 'Not used' })) });
    (s.evse || []).filter(evOn).forEach(e => { const r = evseVA(e); lines.push({ ref: '120.82(D) / 120.57', label: e.name || 'EV charger', detail: r.how + ' at 100%', va: r.va, x: { qty: r.np, qu: 'VA nameplate', conn: r.va, pct: 100, basis: r.basis } }); });
    overWarn(s, warn);
    const total = lines.filter(l => !l.sub).reduce((t, l) => t + l.va, 0);
    const ev120 = (s.evse || []).filter(row => evOn(row) && !is240(row, true)).map(row => ({ va: evseVA(row).va, leg: row.leg }));
    const general120 = [...apps, ...oth].filter(row => !is240(row)).map(row => ({
      va: num(row.va) * gDem / G, leg: row.leg
    }));
    const fixed120 = [...general120, ...ev120];
    const nonHvac = total - (opts[0]?.va || 0);
    const rate = key => {
      if(key==='supp') return 0.65;
      if(key==='xheat'||key==='heat') return sf;
      return 1;
    };
    const modeVA = (h.modes.length ? h.modes : [{ keys: [] }]).map(mode => {
      const loads = [...fixed120, ...mode.keys.flatMap(key =>
        h.rows120([key]).map(row => ({ ...row, va: row.va * rate(key) })))];
      const split = legSplit(loads);
      return nonHvac + mode.keys.reduce((sum, key) => sum + h.tot(key) * rate(key), 0) + Math.abs(split.A-split.B);
    });
    const highest = Math.max(total, ...modeVA);
    const needsLegReview = serviceFor(amps(highest)) !== serviceFor(amps(total));
    if(needsLegReview) warn.push(`Heavier-leg estimate: ${amps(highest)} A. Verify the actual leg loads before using this service size.`);
    // 120.82(A) needs a service or feeder of 100 A or more; a one-family service is never smaller (230.79(C)).
    const coin = h.together && h.cool && hparts.length;
    if (coin || mixedHeat) { const big = Math.max(...single), alt = total - opts[0].va - h.blower + big;
      warn.push((coin ? `Heating and cooling are added together because they can run at the same time${h.answer === 'yes' ? '' : ' (or the 120.6 question is unanswered)'}. ` : '') + `120.82(C) has no option for ${coin && mixedHeat ? 'that or for heat from more than one option' : coin ? 'that' : 'heat from more than one option'}, so this is a planning estimate: use the Standard method or get the AHJ's agreement. For comparison only, the largest single 120.82(C) option is ${fmt(big)} VA, giving ${fmt(alt)} VA (${amps(alt)} A).`); }
    return finish(lines, total, warn, s, [...(needsLegReview ? ['Heavier-leg estimate changes the Optional service size'] : []), ...(mixedHeat ? ['Mixed heat sources are not covered by one 120.82(C) alternative'] : []), ...(coin ? ['Heating and cooling together are not one 120.82(C) option (planning estimate)'] : []), ...(spaceVA && cc.bad ? ['Separately controlled units entry is not valid'] : [])]);
  }

  // Existing dwelling unit (120.83): adding load to a dwelling with an existing service. NEC 2026 uses one table:
  // first 8 kVA of existing plus new load at 100%, remainder of existing load at 40%, new EVSE and new central
  // electric resistance heat at 80%, all other new load at 50%. These percentages come from secondary summaries
  // of NFPA 70-2026 and are flagged for checking. The 8 kVA is filled with existing load first, then new load at
  // 50%, then new load at 80%: that order gives the largest result.
  // 120.83(3)(e) takes EV chargers at nameplate: load-management settings don't change the 120.83 result or the
  // existing-service check. With credited settings (evState), the 120.7 figure is shown separately, for information.
  function existing(s0, pcsAlt) {
    const s = prep(pcsAlt ? s0 : { ...s0, evse: (s0.evse || []).map(e => ({ ...e, setpoint: '' })) });
    const lines = [], warn = [];
    commonWarn(s0, warn);
    const sqft = num(s.sqft), nsq = Math.min(num(s.newSqft), sqft), sa = Math.max(2, parseInt(s.sa) || 0), ld = Math.max(1, parseInt(s.laundry) || 0);
    const E = [], N50 = [], N80 = [];
    const add = (arr, label, va, ref) => { if (va) arr.push({ label, va, ref }); };
    add(E, `Existing floor area ${fmt(sqft - nsq)} ft² × 2 VA`, (sqft - nsq) * 2, '120.83 / 120.41');
    add(N50, `New floor area ${fmt(nsq)} ft² × 2 VA`, nsq * 2, '120.83 / 120.41');
    const nsa = Math.min(Math.max(0, parseInt(s.newSa) || 0), sa + ld);
    add(E, `Existing small-appliance and laundry circuits ${sa + ld - nsa} × 1,500 VA`, (sa + ld - nsa) * 1500, '120.52');
    add(N50, `New small-appliance and laundry circuits ${nsa} × 1,500 VA`, nsa * 1500, '120.52');
    const sumBy = (list, f, nw) => (list || []).filter(x => !!x.isNew === nw).reduce((t, x) => t + f(x), 0);
    const kwVA = c => num(c.kw) * 1000, vaOf = x => num(x.va);
    [[false, E], [true, N50]].forEach(([nw, arr]) => {
      const tag = nw ? 'New' : 'Existing';
      add(arr, `${tag} cooking equipment (nameplate)`, sumBy(s.cooking, kwVA, nw), '120.83');
      add(arr, `${tag} clothes dryers (nameplate)`, sumBy(s.dryers, dryVA, nw), '120.83');
      add(arr, `${tag} fastened-in-place appliances and motors (nameplate)`, sumBy(s.appliances, vaOf, nw), '120.83');
      add(arr, `${tag} other loads (nameplate)`, sumBy(s.other, vaOf, nw), '120.83');
    });
    const ev = (s.evse || []).filter(evOn);
    add(E, `Existing EV chargers (${ev.filter(e => !e.isNew).length})`, ev.filter(e => !e.isNew).reduce((t, e) => t + evseVA(e).va, 0), '120.57');
    add(N80, `New EV chargers (${ev.filter(e => e.isNew).length})`, ev.filter(e => e.isNew).reduce((t, e) => t + evseVA(e).va, 0), '120.57');
    // Heating and cooling: every operating mode (interlocked compressor and strips separately) is run through the
    // whole Table 120.83 calculation with the rest of the load; the mode with the largest result governs.
    const h = hvacParts(s), T = h.tot, sum = a => a.reduce((t, x) => t + x.va, 0);
    assumeWarn({ ...s, method: 'existing' }, h, warn);
    const is80 = k => k === 'supp' || k === 'heat'; // new central electric resistance heat (heat pump strips, furnace)
    const demand = (e, n5, n8) => { let room = 8000; const e100 = Math.min(e, room); room -= e100; const n5in = Math.min(n5, room); room -= n5in; const n8in = Math.min(n8, room);
      return [e100 + (e - e100) * 0.4, n5in + (n5 - n5in) * 0.5, n8in + (n8 - n8in) * 0.8]; };
    const eB = sum(E), n5B = sum(N50), n8B = sum(N80);
    const fixedLegLoads = [
      ...[...(s.appliances || []), ...(s.other || [])].filter(row => !is240(row)).map(row => ({
        va: num(row.va), leg: row.leg, group: row.isNew ? 1 : 0
      })),
      ...ev.filter(row => !is240(row, true)).map(row => ({
        va: evseVA(row).va, leg: row.leg, group: row.isNew ? 2 : 0
      }))
    ];
    const modes = h.modes.length ? h.modes : [{ keys: [], label: 'Non-HVAC loads' }];
    modes.forEach(m => {
      m.e = 0; m.n5 = 0; m.n8 = 0;
      m.keys.forEach(k => { m.e += T(k, false); if (is80(k)) m.n8 += T(k, true); else m.n5 += T(k, true); });
      const connected = [eB + m.e, n5B + m.n5, n8B + m.n8];
      const calculated = demand(...connected);
      m.total = calculated.reduce((sum, va) => sum + va, 0);
      m.conn = m.e + m.n5 + m.n8;
      const equipment = m.keys.flatMap(k => h.rows120([k]).map(row => ({
        ...row, group: row.isNew ? (is80(k) ? 2 : 1) : 0
      })));
      const split = legSplit([...fixedLegLoads, ...equipment].map(row => ({
        ...row, va: connected[row.group] ? row.va * calculated[row.group] / connected[row.group] : 0
      })));
      m.heavyVA = m.total + Math.abs(split.A - split.B);
    });
    // 120.83 takes the larger connected load of air conditioning or space heating; the mode with the larger
    // connected VA is used. If another mode gives a larger result after the table, that is shown for review.
    const gov = h.modes.reduce((b, m) => !b || m.conn > b.conn || (m.conn === b.conn && m.total > b.total) ? m : b, null);
    const hname = gov ? gov.label : '';
    const hiMode = h.modes.find(m => gov && m !== gov && m.total > gov.total + 0.5);
    if (hiMode) warn.push(`${gov.label} has the larger connected heating or cooling load (${fmt(gov.conn)} VA) and is used (120.83). ${hiMode.label} gives a larger result after the Table 120.83 percentages (${fmt(hiMode.total)} VA against ${fmt(gov.total)} VA). Check which the AHJ wants.`);
    if (gov) { add(E, `Existing ${gov.label.toLowerCase()}`, gov.e, '120.83'); add(N50, `New heating or cooling other than central resistance heat (${gov.label.toLowerCase()})`, gov.n5, '120.83'); add(N80, 'New central electric resistance heat', gov.n8, '120.83'); }
    const e = sum(E), n5 = sum(N50), n8 = sum(N80);
    [[E, 'Existing load'], [N50, 'New load at 50%'], [N80, 'New load at 80%']].forEach(([arr, head]) => arr.forEach(x => lines.push({ ref: x.ref, label: x.label, detail: head, va: x.va, sub: true, x: { conn: x.va, basis: head } })));
    let room = 8000; const e100 = Math.min(e, room); room -= e100; const n5in = Math.min(n5, room); room -= n5in; const n8in = Math.min(n8, room);
    lines.push({ ref: 'Table 120.83', label: 'First 8 kVA of existing and new load at 100%', detail: `${fmt(e100 + n5in + n8in)} VA` + (h.together ? ` (heating and cooling counted together: a planning estimate, not the 120.83 larger-connected-load comparison)` : h.modes.length > 1 ? ` (${hname} has the larger connected load; by mode, connected / result: ${h.modes.map(m => `${m.label} ${fmt(m.conn)} / ${fmt(m.total)} VA`).join(', ')})` : ''), va: e100 + n5in + n8in, x: { conn: e100 + n5in + n8in, pct: 100, basis: 'Filled with existing load first' } });
    if (e > e100) lines.push({ ref: 'Table 120.83', label: 'Remainder of existing load at 40%', detail: `${fmt(e - e100)} VA × 40%`, va: (e - e100) * 0.4, x: { conn: e - e100, pct: 40, basis: 'Existing load' } });
    if (n5 > n5in) lines.push({ ref: 'Table 120.83', label: 'Other new load at 50%', detail: `${fmt(n5 - n5in)} VA × 50%`, va: (n5 - n5in) * 0.5, x: { conn: n5 - n5in, pct: 50, basis: 'New load other than EVSE and central resistance heat' } });
    if (n8 > n8in) lines.push({ ref: 'Table 120.83', label: 'New EV chargers and central electric resistance heat at 80%', detail: `${fmt(n8 - n8in)} VA × 80%`, va: (n8 - n8in) * 0.8, x: { conn: n8 - n8in, pct: 80, basis: 'New EVSE and new central electric resistance space heating' } });
    const hasNew = nsq || nsa || s.hvac?.heatNew ||
      ['cooking', 'dryers', 'appliances', 'other', 'evse', 'hvCool', 'hvComp', 'hvSupp', 'hvHeat', 'hvStore', 'hvAir', 'hvSpace']
        .some(key => (s[key] || []).some(row => row.isNew && (num(row.va) || num(row.kw) || num(row.setpoint))));
    if (!hasNew) warn.push('No loads are marked New. Tick New on each load being added so Table 120.83 applies the right percentage.');
    warn.push('The order in which existing and new load fill the first 8 kVA at 100% is not set by Table 120.83; existing load is placed first, which is the conservative allocation.');
    overWarn(s, warn);
    const total = lines.filter(l => !l.sub).reduce((t, l) => t + l.va, 0);
    const heavyMode = modes.reduce((largest, mode) => mode.heavyVA > largest.heavyVA ? mode : largest);
    const legA = amps(heavyMode.heavyVA);
    if (legA > amps(total)) warn.push(`Heavier leg: about ${legA} A with ${heavyMode.label.toLowerCase()} running. Each demand group's reduction is allocated proportionally to its loads. Verify the panel assignments.`);
    const svc = parseInt(s.existSvc) || 0, prov = [];
    if (h.together) { const alt = existing({ ...s0, hvac: { ...(s0.hvac || {}), together: 'interlock', togetherKey: undefined } });
      prov.push('Heating and cooling together are not the 120.83 comparison (planning estimate)');
      warn.push(`Heating and cooling are counted together because they can run at the same time${h.answer === 'yes' ? '' : ' (or the 120.6 question is unanswered)'}. 120.83 takes the larger connected heating or cooling load, so this is a planning estimate for manual review. The 120.83 comparison alone gives ${fmt(alt.total)} VA (${alt.amps} A).`); }
    if (heavyMode.heavyVA / V > 600) prov.push('Heavier leg is over 600 A');
    // 120.83(3)(e) takes EVSE at nameplate: a charger with no rating is estimated at 7,200 VA and the result is provisional.
    if (ev.some(e => !num(e.setpoint) && evseVA(e).unknown)) { prov.push('EV charger nameplate not entered'); warn.push('An EV charger has no nameplate rating, so 7,200 VA is used as an estimate. 120.83 uses the nameplate: enter it before relying on the result.'); }
    // Checking an existing service: 120 V loads have to be on their actual panel legs, not placed by the calculator.
    const noLeg = fixedLegLoads.filter(x => x.va && x.leg !== 'A' && x.leg !== 'B').length + modes.some(m => m.keys.some(k => h.rows120([k]).some(r => r.va && r.leg !== 'A' && r.leg !== 'B')));
    if (svc && noLeg) { prov.push('120 V loads without a set panel leg'); warn.push('Set the actual panel leg (A or B) on each 120 V load. The existing-service check needs the real panel layout, not the calculator\'s placement.'); }
    if (!pcsAlt && evState(normHeat(s0)).credit) { const a = existing(s0, true);
      warn.push(`120.7 alternative, for information only: with the documented load-management settings the load would be ${fmt(a.total)} VA (${a.amps} A). The 120.83 calculation and the existing-service check above use the EV nameplate ratings (120.83(3)(e)); have the AHJ confirm before relying on the settings.`); }
    const res = finish(lines, total, warn, s, prov);
    // The existing service has to carry the heavier leg too: when that leg is over the rating, the service is
    // reported as too small on the heavier leg rather than adequate.
    res.service = serviceFor(Math.max(res.amps, legA));
    res.conductors = CONDUCTORS[res.service] || null;
    if (svc) res.existing = res.provisional.length ? { rating: svc, ok: null } : { rating: svc, ok: res.amps <= svc && legA <= svc, legAmps: legA && legA > svc && res.amps <= svc ? legA : null };
    return res;
  }

  // Place 120 V items on legs A and B: rows with a set leg go there; the rest largest first on the lighter leg.
  function legSplit(items) {
    const onA = [], onB = []; let A = 0, B = 0;
    const put = (i, a) => { if (a) { onA.push(i); A += i.va; } else { onB.push(i); B += i.va; } };
    items.filter(i => i.leg === 'A' || i.leg === 'B').forEach(i => put(i, i.leg === 'A'));   // legs set by the user (actual panel)
    items.filter(i => i.leg !== 'A' && i.leg !== 'B').sort((x, y) => y.va - x.va).forEach(i => put(i, A <= B));
    return { A, B, onA, onB };
  }
  // A result is provisional when an input is missing or outside what the calculator handles; the UI and the
  // exports mark it so it is not taken as final.
  function inputProblems(s) {
    const LIST_KEYS = ['cooking', 'dryers', 'appliances', 'other', 'evse', 'hvCool', 'hvComp', 'hvSupp', 'hvHeat', 'hvStore', 'hvAir', 'hvSpace'];
    // Spreadsheet warnings stay until the entry they came from is corrected in the form (the UI then removes them).
    const reasons = [...(s.importProblems || []), ...Object.values(s.importIssues || {}),
      ...LIST_KEYS.flatMap(k => (s[k] || []).filter(r => r && r.importIssue).map(r => r.importIssue)), ...(s._inputProblems || [])];
    const entered = value => value != null && value !== '';
    const invalid = value => entered(value) && (!Number.isFinite(Number(value)) || Number(value) < 0);
    const badCount = value => invalid(value) || (entered(value) && !Number.isInteger(Number(value)));
    if ([s.sqft, s.newSqft].some(invalid)) reasons.push('Enter valid nonnegative floor areas');
    // Equipment the user named but gave no rating would drop out of the load silently. An unnamed blank row is an
    // untouched placeholder. (Dryers and EV chargers with no rating are already counted at 5,000 / 7,200 VA.)
    { const on = (s.hvac || {}).heatSrc || {}, RS = { hvComp: 'heatpump', hvSupp: 'heatpump', hvHeat: 'furnace', hvStore: 'storage', hvSpace: 'space' };
      const names = [['cooking', 'kw'], ['appliances', 'va'], ['other', 'va'], ['hvCool', 'va'], ['hvComp', 'va'], ['hvSupp', 'va'], ['hvHeat', 'va'], ['hvStore', 'va'], ['hvAir', 'va'], ['hvSpace', 'va']]
        .filter(([k]) => !RS[k] || on[RS[k]]).flatMap(([k, f]) => (s[k] || []).filter(r => r && String(r.name || '').trim() && !(num(r[f]) > 0)).map(r => String(r.name).trim()));
      if (names.length) reasons.push(`Equipment with no rating: ${[...new Set(names)].join(', ')}. Enter each rating, or remove the row if it isn't part of this job`); }
    // This worksheet is NEC 2026. Where the AHJ enforces another edition it isn't a permit calculation.
    { const nec = String((s.job || {}).nec || '').trim(); if (nec && !/2026/.test(nec)) reasons.push(`The AHJ enforces ${nec}; this worksheet follows NEC 2026 Article 120, so it is not a permit calculation for that edition`); }
    if ([s.sa, s.laundry, s.newSa, s.existSvc].some(badCount)) reasons.push('Use whole numbers for circuit counts and existing service rating');
    if (num(s.newSqft) > num(s.sqft)) reasons.push('New floor area exceeds total floor area');
    if (num(s.newSa) > Math.max(2, num(s.sa)) + Math.max(1, num(s.laundry))) reasons.push('New circuit count exceeds total circuit count');
    for (const key of LIST_KEYS) {
      for (const row of s[key] || []) {
        if ([row.va, row.kw, row.setpoint].some(invalid) || badCount(row.qty) || (entered(row.qty) && Number(row.qty) === 0)) {
          reasons.push(`Check the rating and quantity for ${row.name || key}`);
        }
      }
    }
    if ((s.dryers || []).some(d => dryOn(d) && !num(d.va))) reasons.push('A dryer has no nameplate rating, so 5,000 VA is used. Enter the nameplate, or remove the row if there is no electric dryer');
    if (s._missingEvRating) reasons.push('An EV charger needs a nameplate rating or a confirmed listed-system limit');
    { const hp = hvacParts(s);
      if (hp.both && ['interlock', 'unlikely'].includes(hp.answer) && !hp.basis) reasons.push('Record the basis for "No" under Heating and cooling (the interlock or control, or the finding) for this equipment (120.6)');
      if (hp.hpTwice) reasons.push('Confirm the cooling equipment is separate from the heat pump, or answer No: a heat pump can\'t heat and cool at once (120.6)'); }
    { const hp = hvacParts(s); if (hp.both && !hp.asked) reasons.push(hp.stale ? 'Heating or cooling equipment changed after the 120.6 answer: answer it again' : 'Answer whether heating and cooling can run at the same time (120.6)'); }
    { const es = evState(s); if (es.credit && es.multi > 1 && s.evShare === 'group') reasons.push('More than one charger row with Qty over 1 has a setpoint; one shared-limit answer can\'t cover them (120.7)'); }
    if (evState(s).credit && (s.evse || []).some(e => evOn(e) && num(e.setpoint) && (parseInt(e.qty) || 1) > 1) && !s.evShare) reasons.push('Say whether each charger has its own load-management limit or the chargers on a row share one (120.7)');
    { const c = evPcsCheck(s);
      if (c.need && !c.ans) reasons.push('Say whether the EV load-management system provides overload protection (120.7)');
      if (c.need && c.ans === 'yes' && !c.oc) reasons.push(c.bad ? 'The monitored overcurrent device rating is not a whole number of amps (120.7)' : 'Enter the overcurrent device the EV load-management system monitors (120.7)');
      if (c.over) reasons.push('The EV settings add up to more than 80% of the monitored overcurrent device (120.7)');
      if (c.need && c.ans === 'multi') reasons.push('Load-managed EV chargers on more than one monitored device need manual review (120.7)'); }
    if ((s.evse || []).some(e => evOn(e) && num(e.setpoint)) && s.evPcs === 'mixed') reasons.push('EV load management that also monitors other loads needs manual review (120.7); chargers are counted at nameplate');
    if (ambiguousInterlock(s)) reasons.push('Multi-unit heat-pump interlocks need a system-by-system review. The estimate includes all compressor and supplemental heat loads');
    return [...new Set(reasons)];
  }

  function finish(lines, total, warn, s, extra) {
    const a = amps(total), svc = serviceFor(a);
    if (!svc) warn.push('Calculated load exceeds 600 A single-phase. Review the design.');
    const provisional = [...inputProblems(s), ...(num(s.sqft) ? [] : ['Living area is blank']), ...(s._over.length ? [`A Qty is over ${QMAX} and was counted as ${QMAX}`] : []), ...(extra || []), ...(svc ? [] : ['Load is over 600 A'])];
    return { lines, total, amps: a, exactAmps: total / V, service: svc, conductors: CONDUCTORS[svc] || null, warn, provisional };
  }

  function circuits(sqft) { // 120.13 minimum general-purpose circuits at 3 VA/ft²
    const a = num(sqft) * 3 / 120; return { va: num(sqft) * 3, c15: Math.ceil(a / 15), c20: Math.ceil(a / 20) };
  }

  // Planned (set) legs versus the calculator's placement, for the screen and exports.
  // The calculator describes the leg assumptions; it doesn't verify field wiring.
  const legBasis = (n, ex) => !n.items ? '' : n.est ? `legs estimated for ${n.est} of ${n.est + n.set} 120 V load(s) (Auto)` + (ex ? '; not the actual panel legs' : '; not a planned panel layout') : ex ? 'actual panel legs as entered' : 'legs as entered (planned panel layout)';
  return { standard, optional, existing, circuits, cooking, amps, fmt, is240, normHeat, HEAT_SRC, legBasis, hvKey, heatKey, noteKey, legacyKeys, evKey };
})();
```

### UI-side migration of old heating and cooling fields (`HVL`, `migrateHV`)

```js
// HVAC lists. Older saves held hvac.cool, hpComp, hpSupp, heat (furnace or storage) and blower as single
// VA fields with an optional <field>Qty; move each into a one-row list.
const HVL=[['hvCool','cool','Cooling (A/C or heat pump)','A/C condenser','Add cooling unit'],['hvComp','hpComp','Heat pump compressor','Heat pump','Add heat pump'],
  ['hvSupp','hpSupp','Supplemental heat','Heat strips','Add supplemental heat'],['hvHeat','heat','Central electric furnace / strips','Electric furnace','Add furnace'],
  ['hvStore','','Electric thermal storage','Thermal storage','Add storage heater'],
  ['hvSpace','','Space heaters (baseboard, wall, bath or other separately controlled heaters)','Baseboard heater','Add heater'],['hvAir','blower','Air handler / furnace','Air handler','Add air handler / furnace']];
// Electric heat sources, each ticked on its own (hvac.heatSrc). A house can have several.
const HEATSRC=[['heatpump','Heat pump'],['furnace','Central electric furnace / strips'],['storage','Electric thermal storage'],['space','Space heaters (baseboard, wall, bath)']];
const airDefault=(h=S.hvac)=>{const x=h.heatSrc||{}; return !!(x.heatpump||x.furnace||x.storage);};
const SHEET_KEY='!sheet'; // an answer read from a sheet with no valid record of its equipment: never matches
const OLD_KEY='!old'; // a saved answer that can't be shown to match its equipment: never matches
function migrateHV(o){
  // 120.53: older saves had one confirmation for all appliances (with a VA filter); move it onto each row.
  // The ratings must be confirmed again per appliance: nothing is ticked automatically.
  if('rated53' in o){ if(o.rated53===true&&(o.appliances||[]).length) o.r53Legacy=true; delete o.rated53; }
  // EV load management: the old single tick doesn't say what the system monitors, so setpoints wait for that answer.
  if('evEms' in o){ delete o.evEms; }
  const h=o.hvac=o.hvac||{};
  HVL.forEach(([key,f,,name])=>{
    if(!Array.isArray(o[key])) o[key]=[];
    const v=h[f], q=Math.max(1,parseInt(h[f+'Qty'])||1);
    if(!o[key].some(r=>+r.va)&&v!==''&&v!=null&&+v&&!(f==='heat'&&h.heatType==='space')) o[key]=[]; // only blank rows: replace them
    if(!o[key].length&&v!==''&&v!=null&&+v&&!(f==='heat'&&h.heatType==='space')) o[key].push({name:f==='heat'&&h.heatType==='storage'?'Thermal storage':name,qty:q,va:v});
    // A spreadsheet warning on an old single HVAC field moves to the row made from it, or to the HVAC section.
    const iss=o.importIssues&&o.importIssues['hvac.'+f];
    if(f&&iss&&!(f==='heat'&&h.heatType==='space')){ delete o.importIssues['hvac.'+f]; const r=o[key].find(r=>+r.va); if(r) r.importIssue=iss; else (o.importProblems=o.importProblems||[]).push(iss); }
    if(f!=='heat'||h.heatType!=='space') delete h[f];
    delete h[f+'Qty'];
  });
  // One heat type → heat-source tick boxes; space heaters total → a space-heater row; storage → its own list.
  Object.assign(o,LC.normHeat(o));
  ['heat','units','spaceV240','spaceLeg','heatNew'].forEach(k=>{ const iss=o.importIssues&&o.importIssues['hvac.'+k]; if(iss){ delete o.importIssues['hvac.'+k]; (o.importProblems=o.importProblems||[]).push(iss); } });
  ['heatType','heat','units','spaceV240','spaceLeg','heatNew','heatQty'].forEach(k=>delete o.hvac[k]);
  o.hvac.heatSrc={heatpump:false,furnace:false,storage:false,space:false,...o.hvac.heatSrc};
  // Round 9 saved 'no' with no basis: ask again. An answer or count with no fingerprint is taken as given for the
  // equipment it was loaded with (a saved job or a spreadsheet), so later equipment changes ask again.
  if(o.hvac.together==='no') o.hvac.together='';
  // Confirmations are carried over only when they can be shown to match the equipment now loaded:
  //  - current keys ('v2:') are kept and compared by the engine;
  //  - a spreadsheet answer with a missing or unrecognized record reads as unconfirmed (set by the parser);
  //  - a key saved before round 10 is restamped only when the old algorithm rebuilds it exactly;
  //  - anything else (no key, a stale or unknown key) keeps the answer on screen as a suggestion, unconfirmed.
  { const h=o.hvac, L=LC.legacyKeys(o), keyed=v=>v===SHEET_KEY||v===OLD_KEY||(typeof v==='string'&&v.startsWith('v2:'));
    let proven=false;
    if(h.together&&!keyed(h.togetherKey)){ proven=h.togetherKey!=null&&h.togetherKey===L.hv; h.togetherKey=proven?LC.hvKey(o):OLD_KEY; }
    if(String(h.togetherNote||'').trim()&&!keyed(h.noteKey)) h.noteKey=proven&&h.noteKey==null?LC.noteKey(o):OLD_KEY;
    if(h.ctrlUnits!=null&&h.ctrlUnits!==''&&h.ctrlFrom!=='legacy'&&!keyed(h.ctrlKey)) h.ctrlKey=h.ctrlKey!=null&&h.ctrlKey===L.heat?LC.heatKey(o):OLD_KEY;
    if(h.hpCoolSeparate&&!keyed(h.sepKey)) h.sepKey=OLD_KEY; }
  HVL.forEach(([key])=>{ if(!Array.isArray(o[key])) o[key]=[]; });
  // Saves and spreadsheets from before the Note 6 confirmation: a ticked Note 6 box counts as confirmed.
  if(o.cookCombine===true&&o.cookVerified===undefined) o.cookVerified=true;
  // Saves from before round 11 filled new rows with example names ("Water heater", "A/C condenser"). Left blank,
  // those were placeholders: they lose the name so they stay placeholders instead of reading as unrated equipment.
  if(o.v==null){ const PH={cooking:['Range'],appliances:['Water heater'],...Object.fromEntries(HVL.map(([k,,,n])=>[k,[n]]))};
    Object.entries(PH).forEach(([k,ns])=>(Array.isArray(o[k])?o[k]:[]).forEach(r=>{ const f=k==='cooking'?'kw':'va';
      if(r&&ns.includes(String(r.name||'').trim())&&!(parseFloat(String(r[f]??'').replace(/,/g,''))>0)) r.name=''; })); }
  o.v=11;
  return o;
}
```
