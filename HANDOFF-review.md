# Handoff: independent review of the Dwelling Load Calc

**For:** another AI reviewer (GPT or similar) checking work done by Claude.
**Date:** 2026-12-10
**Repo:** `leeatvision/load-calc`. All work is merged to `main` and deployed to GitHub Pages.
**App file:** `index.html`, a single page holding both the calculation engine and the UI. `scripts/build.mjs` fills in brand placeholders and writes `_site/`.

---

## 1. What you are being asked to do

Please check two things independently. Don't take Claude's conclusions on trust.

1. **Code compliance.** Does the calculator apply the **2026 NEC, Article 120** (the load calculations formerly in Article 220) correctly for a **one-family dwelling on a 120/240 V single-phase service**? Check both the **Standard method** (Part III) and the **Optional method** (120.82).
2. **Code correctness.** Are the recent changes (Section 3) implemented without bugs? That covers math, edge cases, migration of old saved data, and Excel import and export.

The user is an electrical contractor in **Colorado**. The app's PDF footer says the calculation follows "the 2026 NEC as adopted in Colorado (effective Aug 1, 2026)."

Please report findings as follows:
- **Code issues:** cite the NEC section, say what the app does, say what it should do, and give a worked example.
- **Bugs:** give the input that triggers it, the expected result and the actual result.
- Label each finding **must fix** (wrong result or non-compliant), **should fix** (overly conservative or confusing) or **note** (judgment call).

Section 8 has the full calculation engine source. The UI and Excel code that changed is described in Section 3, and the full file is in the repo.

---

## 2. Background: what the app does

- The user enters a dwelling, and the app computes the calculated load in VA, the amps at 240 V, the minimum standard service size, and typical service conductor sizes.
- Both methods run on every change. A tab picks which one is shown, and the other is shown for comparison.
- Exports: a PDF worksheet and an Excel workbook. The workbook's "Inputs" sheet can be edited and uploaded again.
- Inputs: living area in ft², small-appliance circuits (minimum 2), laundry circuits, cooking appliances (kW), dryers (VA), fastened-in-place appliances (VA, with a Motor checkbox), heating and cooling, EV chargers (nameplate VA and an optional load-management setpoint), and other loads.
- Every list row has a **Qty**. The engine expands a row with Qty > 1 into that many separate units (`expandQty`), so count-based rules still work: 120.53 "four or more", the Table 120.55 columns, the per-charger EV minimum, and the largest motor.
- A shared item catalogue (Supabase) feeds the name pickers on the non-HVAC lists. It isn't part of this review.

### 2026 NEC values the app uses

Claude confirmed these against several secondary sources that agreed with each other. Claude had no access to the official NFPA text, so please verify them against the code.

| Item | 2026 value used | 2023 value |
|---|---|---|
| Dwelling general lighting load (120.41, 120.82(B)(1)) | **2 VA/ft²** | 3 VA/ft² |
| Minimum branch-circuit count (120.13) | still 3 VA/ft² | 3 VA/ft² |
| Optional method general load (120.82(B)) | **first 8 kVA at 100%**, remainder at 40% | first 10 kVA |
| EVSE in the Optional method | **120.82(D): at 100%, outside the 40% pool** | in the general load |

---

## 3. Changes made in this session (all merged)

Commits on `main`, oldest first:

| Commit | Change |
|---|---|
| `60471bd` | Renamed "Air handler / blower" to **"Air handler / furnace"** everywhere. Added a Qty to each heating and cooling field. |
| `0e89f09` | Added "VA each" and "Qty" column labels. Moved "Electric heat" to the top of the heating and cooling section. |
| `7bf7729` | Replaced the single heating and cooling fields with **lists you can add rows to**, like the other sections. |
| `660f59b` | Compliance fixes from Claude's review (Section 5). |

### 3.1 The heating and cooling data model (commit `7bf7729`)

**Old state** (still readable):
```js
hvac: { cool, coolQty, heatType, heat, heatQty, hpComp, hpCompQty, hpSupp, hpSuppQty, interlock, units, blower, blowerQty }
```

**New state:** each category is a top-level list of `{name, qty, va}` rows, where `va` is per unit.
```js
hvac:   { heatType: 'none'|'heatpump'|'furnace'|'space'|'storage', heat, interlock, units }
hvCool: [...]  // Cooling (A/C or heat pump)
hvComp: [...]  // Heat pump compressor      (shown only when heatType = heatpump)
hvSupp: [...]  // Supplemental heat         (shown only when heatType = heatpump)
hvHeat: [...]  // Electric furnace / strips or thermal storage (heatType = furnace or storage)
hvAir:  [...]  // Air handler / furnace (the blower)
```
- **Space heaters** deliberately stay as one field, `hvac.heat` (the **total** VA of all heaters), plus `hvac.units` (the count). The count decides 65% versus 40% in the Optional method, and mixed heater sizes are common.
- `hvacParts(s)` in the engine reads the lists. Each category gives a **total** (the sum of qty × va) and, for motors, the **largest single unit** (`blowerEach`, `coolEach`, `compEach`). If a list is missing, it falls back to the old scalar fields.
- `migrateHV(o)` in the UI runs on page load (localStorage) and after a file upload. When a list is empty and the old scalar has a value, it converts that scalar into a one-row list, then deletes the old scalars. For `heat`, it only does this when `heatType` is furnace or storage. For space heaters, `hvac.heat` stays.
- In the UI, `renderHVAC()` shows only the lists that fit the heat type. When a heat-type-specific list (compressor, supplemental or furnace) is shown and empty, it adds one blank row. These lists have no catalogue picker.
- **Excel export** (`inputsWS`): writes one row per HVAC unit with IDs `hvcool`, `hvcomp`, `hvsupp`, `hvheat` and `hvair`, with Qty, Value and Unit. An empty but relevant category gets one blank placeholder row. The fixed rows are `hv.heatType`, `hv.heat` (now labeled "Space heaters total"), `hv.units` and `hv.interlock`.
- **Excel import** (`parseInputsV2`): the list IDs are mapped in `LIST_ID`. Old files that still have the fixed `hv.cool`, `hv.hpComp`, `hv.hpSupp`, `hv.heat` and `hv.blower` rows load into the old scalars, and `migrateHV` then converts them. The older legacy parser (`parseInputs`) works the same way.

### 3.2 Largest motor and quantities

In the Standard method, the 25% largest-motor rule uses the **largest single unit**, not the total. For example, two 5,760 VA compressors count as a 5,760 VA largest motor.

---

## 4. How each method is calculated today

### 4.1 Standard method (`standard()`)

1. **General lighting (120.41):** 2 VA/ft². Plus **small-appliance circuits** (120.52(A)) at 1,500 VA each, minimum 2, and **laundry circuits** (120.52(B)) at 1,500 VA each.
   Demand per **Table 120.42**: first 3,000 VA at 100%, 3,001 to 120,000 VA at 35%, remainder at 25%.
2. **Fastened-in-place appliances (120.53):** at nameplate. Of the appliances rated **500 VA or more**, if there are **four or more**, those are taken at **75%**. Appliances under 500 VA aren't counted toward the four and stay at 100%. HVAC, ranges and dryers are excluded (the UI tells the user to leave HVAC out of this list).
3. **Dryers (120.54):** each at the larger of 5,000 VA or nameplate, at 100%. A warning appears at five or more dryers, because Table 120.54 factors start at five. The app does not apply those factors.
4. **Cooking (Table 120.55):** units of 1¾ kW or less at nameplate. Over 1¾ kW to under 3½ kW uses **Column A** and 3½ to 8¾ kW uses **Column B**, each using the percentage for that column's count (Note 3). Over 8¾ kW uses **Column C**, with **Notes 1 and 2**: average the ratings, counting any under 12 kW as 12 kW, and add 5% for each kW or major fraction over 12. Units over 27 kW get a warning. **Note 4** (a counter-mounted unit plus up to two wall ovens on one circuit in the same room, treated as one range) is an opt-in checkbox that adds the kW together and treats them as one range.
   Tables in the code: `COL_A=[80,75,70,66,62,59,56,53,51,49,47,45]`, `COL_B=[80,65,55,50,45,43,40,36,35,34,32,32]`, `COL_C=[8,11,14,17,20,21,22,23,24,25,26,27]` kW.
5. **Heating versus cooling (120.51 and 120.60, noncoincident loads):**
   - Heating: furnace or strips = the total of `hvHeat`. Heat pump = compressor + supplemental; **if interlocked, the larger of the two**. Space heaters = the total. Thermal storage = the total.
   - Cooling = the total of `hvCool`.
   - The **air handler / furnace total is added to both sides**. Only the larger side counts.
6. **25% of the largest motor (120.50):** the candidates are appliances with Motor ticked, the air handler / furnace (largest unit), the A/C compressor (largest unit, only if cooling governs) and the heat pump compressor (largest unit, only if heating governs; when interlocked, only if compressor ≥ supplemental).
7. **EV chargers (120.57):** the larger of nameplate or 7,200 VA, at 100%. If a load-management setpoint is entered (120.7), the setpoint is used instead.
8. **Other loads:** at 100%.

### 4.2 Optional method (`optional()`)

1. **General load (120.82(B)):** 2 VA/ft². Plus 1,500 VA per small-appliance **and** laundry circuit. Plus the nameplate of cooking appliances, dryers (no 5,000 VA minimum), fastened-in-place appliances and motors, and other loads.
   Demand: **first 8,000 VA at 100%, remainder at 40%**.
2. **Heating and cooling (120.82(C)), the largest of the options that apply:**
   - A/C or heat pump cooling at 100%.
   - Heat pump with no supplemental heat: compressor at 100%.
   - Heat pump, not interlocked: compressor at 100% + 65% of supplemental.
   - Heat pump, interlocked: **the larger of the compressor or 65% of the supplemental** (see judgment call J1).
   - Central electric furnace: 65%.
   - Fewer than four separately controlled space heaters: 65%. Four or more: 40%.
   - Thermal storage: 100%.
   - The **air handler / furnace total is added at 100% to every option** (judgment call J3).
3. **EV chargers (120.82(D) and 120.57):** at 100%, using the same larger-of-nameplate-or-7,200-VA value or the setpoint (judgment call J2).
4. A warning appears if the result is under 100 A, because the Optional method requires 100 A or more (120.82(A)).
5. The Optional method has **no** 25% largest-motor adder, which Claude considers correct.

### 4.3 Shared

- Amps = VA ÷ 240. **120.5 rounding:** a fraction of 0.5 or more rounds up, less than 0.5 is dropped.
- Service = the next standard size, at least **100 A** (230.79(C)). Sizes used: 100, 110, 125, 150, 175, 200, 225, 250, 300, 350, 400, 450, 500, 600.
- Conductors per **Table 310.12** (83%, 75 °C) for Cu and Al: 100→4/2 AWG, 110→3/1, 125→2/1/0, 150→1/2/0, 175→1/0 / 3/0, 200→2/0 / 4/0, 225→3/0 / 250 kcmil, 250→4/0 / 300, 300→250/350, 350→350/500, 400→400/600.

---

## 5. Claude's compliance review and the fixes made (commit `660f59b`)

Claude found and fixed these three issues:

1. **120.53:** the 75% applies to four or more appliances **rated ¼ hp or 500 W or more**. The app had been counting every appliance. It now counts only those of 500 VA or more toward the four, and smaller ones stay at 100%. VA is used in place of watts and ¼ hp, because a real ¼ hp motor draws more than 500 VA.
2. **Dryer warning:** it used to appear at three dryers. Table 120.54 is 100% for one to four dryers, so it now appears at five.
3. **Laundry circuit:** the app accepted 0 without any warning. It now warns that a one-family dwelling needs at least one (210.11(C)(2)) and that it's counted at 1,500 VA (120.52(B)). The 0 is still accepted.

### Judgment calls Claude left alone (please weigh in)

- **J1. Interlocked heat pump, Optional method:** Claude reads 120.82(C) as letting the compressor be left out when it can't run with the supplemental heat, so the heating option would be 65% of supplemental alone. The app uses `max(compressor, 0.65 × supplemental)`, which is never lower. The cooling option usually covers the compressor anyway. Is this acceptable, or should it be exactly what the code says?
- **J2. EVSE in the Optional method:** the app applies the 120.57 rule (larger of nameplate or 7,200 VA). The sources disagree on whether 120.82(D) uses nameplate only.
- **J3. Air handler / furnace blower in the Optional method:** it's added at 100% to every 120.82(C) option. 120.82(C) doesn't name the blower specifically. Is that correct, or double counting when the A/C nameplate already includes it?
- **J4. Units of 1¾ kW or less in cooking:** these are counted at nameplate (100%) in the cooking line, not moved to the 120.53 appliance group.
- **J5. Five or more dryers:** a warning only. The Table 120.54 factors aren't applied, which is conservative.

### Not implemented (possible gaps)

- **120.83**, the Optional method for **existing** dwellings when adding load.
- **120.61** neutral load calculation.
- Any other 2026 changes Claude may have missed, such as energy management systems beyond the EVSE setpoint, or changes to 120.82(B)(3) item lists. **Please check for categories that are missing.**

---

## 6. Test cases with expected results

These were run in a headless browser against the built page. All matched hand calculations.

### 6.1 Built-in example house (cleared storage)
Inputs: 3,200 ft², 3 small-appliance circuits, 1 laundry circuit. Cooktop 7.4 kW and wall oven 4.8 kW (Note 4 off). Dryer 5,600 VA. Appliances: water heater 4,500, dishwasher 1,200, disposal 900 (motor), microwave 1,500. Heat pump: cooling 5,760, compressor 5,760, supplemental 10,000, not interlocked. Air handler 1,200. EV charger 11,520.

**Optional:**
| Line | VA |
|---|---|
| (B)(1) 3,200 × 2 | 6,400 |
| (B)(2) 4 × 1,500 | 6,000 |
| Cooking nameplate | 12,200 |
| Dryer | 5,600 |
| Appliances | 8,100 |
| General demand: 38,300 → 8,000 + 40% × 30,300 | **20,120** |
| (C) 5,760 + 0.65 × 10,000 + 1,200 (next option: cooling 5,760 + 1,200 = 6,960) | **13,460** |
| (D) EV | **11,520** |
| **Total** | **45,100 VA → 188 A → 200 A service** |

**Standard:**
| Line | VA |
|---|---|
| Lighting group 6,400 + 4,500 + 1,500 = 12,400 → 3,000 + 35% × 9,400 | **6,290** |
| 120.53: 4 appliances ≥ 500 VA, 8,100 × 75% | **6,075** |
| 120.54 dryer | **5,600** |
| 120.55: Col B, 2 units, 12.2 kW × 65% | **7,930** |
| 120.60: heat 5,760 + 10,000 + 1,200 = 16,960 versus cool 6,960 | **16,960** |
| 120.50: 25% × 5,760 (heat pump compressor) | **1,440** |
| 120.57 EV | **11,520** |
| **Total** | **55,815 VA → 233 A → 250 A service** |

### 6.2 HVAC lists (Optional, example house)
- Add a cooling row of 2 × 3,000: cooling = 5,760 + 6,000 = 11,760. Add an air handler row of 800: air handler total = 2,000. Result: (C) = 5,760 + 6,500 + 2,000 = **14,260**. The next option, cooling, = 13,760.
- Standard, same inputs: heating side = 15,760 + 2,000 = **17,760**. The largest motor is still a single 5,760 VA compressor.

### 6.3 Migration of an old saved job
Old state: `{cool:4000, coolQty:2, heatType:'furnace', heat:15000, blower:900, blowerQty:2}` with no list arrays.
→ Converts to `hvCool:[{qty:2, va:4000}]`, `hvHeat:[{qty:1, va:15000}]`, `hvAir:[{qty:2, va:900}]`, and the scalars are removed.
→ Optional (C) = 0.65 × 15,000 + 1,800 = **11,550**. The next option, cooling, = 8,000 + 1,800 = 9,800.

### 6.4 Excel import
- New-format rows (`hvcool` ×2 rows, `hvcomp`, `hvsupp` "2 × 5 kW", `hvair` 2 × 600, heat pump) → loaded into lists, with 5 kW converted to 5,000 VA. Optional (C) = 3,000 + 0.65 × 10,000 + 1,200 = **10,700**.
- Old-format rows (`hv.cool` Qty 2 × 3,000, furnace `hv.heat` 15,000, `hv.blower` 900) → migrated. Optional (C) = 9,750 + 900 = **10,650**.
- **Not tested:** actually generating an .xlsx file with ExcelJS, because its CDN was blocked in the test sandbox. Please review `inputsWS` by reading the code.

### 6.5 Fixes from Section 5 (Standard, example house)
- Add a 300 VA appliance: 120.53 = 8,100 × 75% + 300 = **6,375**.
- Then remove the water heater (leaving 3 appliances ≥ 500 VA plus the 300 VA one): **3,900 at 100%**.
- Laundry circuits = 0: the warning appears.

---

## 7. Specific questions for the reviewer

1. Are the 2026 values in Section 2 correct: **2 VA/ft²**, **8 kVA**, and **EVSE at 100% under 120.82(D)**? Does 120.82(D) use nameplate only, or the larger of nameplate or 7,200 VA?
2. Is anything in Article 120 Part III or 120.82 for a one-family dwelling **missing**?
3. Is the 120.53 threshold (500 VA, used in place of "¼ hp or 500 W") applied correctly?
4. Rule on judgment calls **J1 to J5**.
5. Is applying the 25% largest-motor rule to the **largest single unit** (not the total of a Qty row) correct?
6. Standard method: should the heat pump compressor be a 25% candidate when heating governs and the system is **not** interlocked? The app says yes.
7. Any bugs in `hvacParts`, `migrateHV`, the Excel export and import of HVAC rows, or the Qty handling (rows are capped at 50 units)?
8. Is the conductor table correct for the 2026 edition of Table 310.12?

---

## 8. Appendix: calculation engine source (from `index.html`, `main` at `660f59b`)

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
      r.notes.unshift(`Note 4: ${kws.length} unit(s) treated as one ${total.toFixed(2)} kW range`);
      r.parts.forEach(p => { p.label = 'Combined as one range (Note 4)'; p.qty = kws.length; p.qu = 'appliances'; });
      return r;
    }
    const small = kws.filter(k => k <= 1.75), a = kws.filter(k => k > 1.75 && k < 3.5),
      b = kws.filter(k => k >= 3.5 && k <= 8.75), c = kws.filter(k => k > 8.75);
    let kw = 0; const notes = [], parts = [];
    if (small.length) { const s = small.reduce((x, y) => x + y, 0); kw += s; notes.push(`${small.length} unit(s) ≤1¾ kW at nameplate: ${s.toFixed(2)} kW`); parts.push({ label: 'Units 1¾ kW or less', qty: small.length, qu: 'appliances', conn: s * 1000, pct: 100, va: s * 1000, basis: 'Counted at nameplate' }); }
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

  function evseVA(e) {
    const sp = num(e.setpoint);
    if (sp) return { va: sp, how: `Load-managed setpoint (120.7)`, np: num(e.va), basis: 'Load-management setpoint (120.7)' };
    const np = num(e.va);
    return np >= 7200 ? { va: np, how: 'Nameplate', np, basis: 'Nameplate (larger than the 7,200 VA minimum)' } : { va: 7200, how: `7,200 VA minimum (nameplate ${fmt(np)} VA)`, np, basis: '7,200 VA minimum applies' };
  }

  // Heating side details shared by both methods
  function hvacParts(s) {
    const h = s.hvac || {};
    // Each HVAC category is a list of rows {name, qty, va each}; older saves held one VA field plus <field>Qty.
    const rowsOf = (key, f) => (Array.isArray(s[key]) ? s[key] : [{ va: h[f], qty: h[f + 'Qty'] }])
      .map(r => ({ q: Math.max(1, Math.min(50, parseInt(r.qty) || 1)), va: num(r.va) })).filter(r => r.va);
    const space = h.heatType === 'space';
    const L = { cool: rowsOf('hvCool', 'cool'), comp: rowsOf('hvComp', 'hpComp'), supp: rowsOf('hvSupp', 'hpSupp'), blower: rowsOf('hvAir', 'blower'),
      heat: space ? (num(h.heat) ? [{ q: 1, va: num(h.heat) }] : []) : rowsOf('hvHeat', 'heat') };
    const tot = k => L[k].reduce((t, r) => t + r.q * r.va, 0);
    const big = k => L[k].reduce((m, r) => Math.max(m, r.va), 0);
    // "3,000", "2 × 3,000 = 6,000" or "2 × 3,000 + 2,400 = 8,400"
    const d = k => { const rs = L[k]; if (!rs.length) return '0'; if (rs.length === 1 && rs[0].q === 1) return fmt(rs[0].va);
      return rs.map(r => r.q > 1 ? `${r.q} × ${fmt(r.va)}` : fmt(r.va)).join(' + ') + ` = ${fmt(tot(k))}`; };
    return { blower: tot('blower'), cool: tot('cool'), type: h.heatType, heat: tot('heat'), comp: tot('comp'), supp: tot('supp'),
      blowerEach: big('blower'), coolEach: big('cool'), compEach: big('comp'), d,
      interlock: !!h.interlock, units: Math.max(1, parseInt(h.units) || 1) };
  }

  // A row with Qty > 1 is counted as that many separate units, so count-based rules
  // (75% for four or more appliances, Table 120.55 columns, the 7,200 VA EV minimum, largest motor) still apply.
  function expandQty(arr) {
    const out = [];
    (arr || []).forEach(it => { const q = Math.max(1, Math.min(50, parseInt(it.qty) || 1));
      for (let i = 0; i < q; i++) out.push(q > 1 ? { ...it, qty: 1, name: (it.name || '') + ` (${i + 1} of ${q})` } : it); });
    return out;
  }
  const prep = s => ({ ...s, cooking: expandQty(s.cooking), dryers: expandQty(s.dryers), appliances: expandQty(s.appliances), evse: expandQty(s.evse), other: expandQty(s.other) });

  function standard(s0) {
    const s = prep(s0);
    const lines = [], warn = [];
    const sqft = num(s.sqft), sa = Math.max(2, parseInt(s.sa) || 0), ld = Math.max(0, parseInt(s.laundry) || 0);
    if (ld < 1) warn.push('No laundry circuit entered. A one-family dwelling needs at least one 20 A laundry circuit (210.11(C)(2)), counted at 1,500 VA (120.52(B)).');
    // 1. General lighting group
    const gl = sqft * 2, sav = sa * 1500, lav = ld * 1500, grp = gl + sav + lav;
    const glDem = Math.min(grp, 3000) + Math.max(0, Math.min(grp, 120000) - 3000) * 0.35 + Math.max(0, grp - 120000) * 0.25;
    lines.push({ ref: '120.41', label: 'General lighting and receptacles', detail: `${fmt(sqft)} ft² × 2 VA`, va: gl, sub: true, x: { qty: sqft, qu: 'ft²', rate: 2, ru: 'VA per ft²', conn: gl, basis: 'Dwelling unit load' } });
    lines.push({ ref: '120.52(A)', label: 'Small-appliance circuits', detail: `${sa} × 1,500 VA`, va: sav, sub: true, x: { qty: sa, qu: 'circuits', rate: 1500, ru: 'VA per circuit', conn: sav, basis: 'Minimum of two circuits' } });
    lines.push({ ref: '120.52(B)', label: 'Laundry circuit', detail: `${ld} × 1,500 VA`, va: lav, sub: true, x: { qty: ld, qu: 'circuits', rate: 1500, ru: 'VA per circuit', conn: lav, basis: '' } });
    lines.push({ ref: 'Table 120.42', label: 'General lighting demand', detail: `${fmt(grp)} VA: first 3,000 at 100%, next at 35%`, va: glDem, x: { conn: grp, basis: 'First 3,000 VA at 100%, 3,001 to 120,000 VA at 35%, remainder at 25%' } });
    // 2. Fastened-in-place appliances
    const apps = (s.appliances || []).filter(x => num(x.va));
    const appSum = apps.reduce((t, x) => t + num(x.va), 0);
    // 120.53: the 75% factor applies to four or more appliances rated 500 W (¼ hp) or more. Smaller ones neither
    // count toward the four nor get the 75%; they stay at 100%.
    const big = apps.filter(x => num(x.va) >= 500), bigSum = big.reduce((t, x) => t + num(x.va), 0);
    const four = big.length >= 4, appDem = four ? bigSum * 0.75 + (appSum - bigSum) : appSum;
    const smallN = apps.length - big.length;
    if (apps.length) lines.push({ ref: '120.53', label: 'Fastened-in-place appliances',
      detail: four ? `${big.length} appliance(s) of 500 VA or more, ${fmt(bigSum)} VA × 75%` + (smallN ? `; ${smallN} under 500 VA, ${fmt(appSum - bigSum)} VA at 100%` : '')
        : `${apps.length} appliance(s), ${fmt(appSum)} VA at 100% (fewer than four of 500 VA or more)`,
      va: appDem, x: { qty: apps.length, qu: 'appliances', conn: appSum, pct: appSum ? Math.round(appDem / appSum * 1000) / 10 : 100, basis: four ? '75% of the four or more rated 500 VA (¼ hp) or more' + (smallN ? '; smaller ones at 100%' : '') : '100% when fewer than four rated 500 VA (¼ hp) or more' },
      parts: apps.map(a => ({ label: a.name || 'Appliance', conn: num(a.va), pct: four && num(a.va) >= 500 ? 75 : 100, basis: (a.motor ? 'Motor' : '') + (num(a.va) < 500 ? (a.motor ? '; ' : '') + 'Under 500 VA: not counted toward the four, at 100%' : '') })) });
    // 3. Dryers
    const dr = (s.dryers || []).filter(x => num(x.va));
    if (dr.length) {
      const dv = dr.reduce((t, x) => t + Math.max(5000, num(x.va)), 0);
      lines.push({ ref: '120.54', label: 'Clothes dryer' + (dr.length > 1 ? 's' : ''), detail: dr.map(x => num(x.va) < 5000 ? `${fmt(num(x.va))} → 5,000 VA min` : `${fmt(num(x.va))} VA`).join(', '), va: dv, x: { qty: dr.length, qu: 'dryers', conn: dv, pct: 100, basis: 'Larger of 5,000 VA or nameplate, each' }, parts: dr.map(d => ({ label: d.name || 'Dryer', qty: num(d.va), qu: 'VA nameplate', conn: Math.max(5000, num(d.va)), basis: num(d.va) < 5000 ? '5,000 VA minimum applies' : 'Nameplate' })) });
      if (dr.length > 4) warn.push('Five or more dryers: Table 120.54 demand factors may reduce this. Counted at 100% here.');
    }
    // 4. Cooking
    const ck = cooking(s.cooking || [], s.cookCombine);
    const ckList = (s.cooking || []).filter(c => num(c.kw));
    if (ck.va) lines.push({ ref: 'Table 120.55', label: 'Cooking equipment', detail: ck.notes.join('; '), va: ck.va, x: { qty: ckList.length, qu: 'appliances', conn: ckList.reduce((t, c) => t + num(c.kw) * 1000, 0), basis: s.cookCombine ? 'Table 120.55, Note 4 (treated as one range)' : 'Table 120.55, by column' }, parts: ck.parts });
    ck.notes.filter(n => n.includes('27 kW')).forEach(n => warn.push(n));
    // 5. Heating vs cooling (120.60)
    const h = hvacParts(s);
    let heatVA = 0, heatDesc = 'No electric heat', heatMotor = 0;
    if (h.type === 'furnace') { heatVA = h.heat; heatDesc = `Electric furnace / strip heat ${h.d('heat')} VA`; }
    else if (h.type === 'heatpump') {
      if (h.interlock && h.supp) { heatVA = Math.max(h.comp, h.supp); heatDesc = `Heat pump, interlocked: larger of compressor ${h.d('comp')} or supplemental ${h.d('supp')} VA`; heatMotor = h.comp >= h.supp ? h.compEach : 0; }
      else { heatVA = h.comp + h.supp; heatDesc = `Heat pump compressor ${h.d('comp')} + supplemental ${h.d('supp')} VA`; heatMotor = h.compEach; }
    } else if (h.type === 'space') { heatVA = h.heat; heatDesc = `${h.units} space heater(s), ${h.d('heat')} VA total`; }
    else if (h.type === 'storage') { heatVA = h.heat; heatDesc = `Thermal storage ${h.d('heat')} VA`; }
    const heatTot = heatVA ? heatVA + h.blower : 0, coolTot = h.cool ? h.cool + h.blower : 0;
    const useHeat = heatTot >= coolTot;
    const hv = Math.max(heatTot, coolTot);
    if (hv) lines.push({ ref: '120.51 / 120.60', label: useHeat ? 'Heating (governs over cooling)' : 'Cooling (governs over heating)',
      detail: (useHeat ? heatDesc : `A/C or heat pump cooling ${h.d('cool')} VA`) + (h.blower ? ` + air handler / furnace ${h.d('blower')} VA` : '') + ` (other side: ${fmt(useHeat ? coolTot : heatTot)} VA, omitted)`, va: hv,
      x: { conn: hv, pct: 100, basis: 'Larger of heating or cooling; the smaller is omitted (120.60)' },
      parts: [{ label: 'Heating' + (h.blower && heatTot ? ', with air handler / furnace' : ''), conn: heatTot, basis: useHeat ? 'Used' : 'Omitted' }, { label: 'Cooling' + (h.blower && coolTot ? ', with air handler / furnace' : ''), conn: coolTot, basis: useHeat ? 'Omitted' : 'Used' }] });
    // 6. Largest motor 25%
    const motors = [];
    apps.filter(x => x.motor).forEach(x => motors.push({ n: x.name || 'Appliance motor', va: num(x.va) }));
    if (hv) {
      if (h.blower) motors.push({ n: 'Air handler / furnace blower', va: h.blowerEach });
      if (!useHeat && h.cool) motors.push({ n: 'A/C compressor', va: h.coolEach });
      if (useHeat && heatMotor) motors.push({ n: 'Heat pump compressor', va: heatMotor });
    }
    motors.sort((a, b) => b.va - a.va);
    if (motors.length) lines.push({ ref: '120.50', label: '25% of largest motor', detail: `${motors[0].n}: ${fmt(motors[0].va)} VA × 25%`, va: motors[0].va * 0.25, x: { conn: motors[0].va, pct: 25, basis: 'Largest motor: ' + motors[0].n } });
    // 7. EVSE
    (s.evse || []).filter(e => num(e.va) || num(e.setpoint)).forEach(e => { const r = evseVA(e); lines.push({ ref: '120.57', label: e.name || 'EV charger', detail: r.how + ' at 100%', va: r.va, x: { qty: r.np, qu: 'VA nameplate', conn: r.va, pct: 100, basis: r.basis } }); });
    // 8. Other loads at 100%
    (s.other || []).filter(x => num(x.va)).forEach(x => lines.push({ ref: '—', label: x.name || 'Other load', detail: 'At 100%', va: num(x.va), x: { conn: num(x.va), pct: 100, basis: 'At 100%' } }));
    const total = lines.filter(l => !l.sub).reduce((t, l) => t + l.va, 0);
    return finish(lines, total, warn);
  }

  function optional(s0) {
    const s = prep(s0);
    const lines = [], warn = [];
    const sqft = num(s.sqft), sa = Math.max(2, parseInt(s.sa) || 0), ld = Math.max(0, parseInt(s.laundry) || 0);
    if (ld < 1) warn.push('No laundry circuit entered. A one-family dwelling needs at least one 20 A laundry circuit (210.11(C)(2)), counted at 1,500 VA (120.52(B)).');
    const gl = sqft * 2, sav = (sa + ld) * 1500;
    lines.push({ ref: '120.82(B)(1)', label: 'General lighting and receptacles', detail: `${fmt(sqft)} ft² × 2 VA`, va: gl, sub: true, x: { qty: sqft, qu: 'ft²', rate: 2, ru: 'VA per ft²', conn: gl, basis: 'Dwelling unit load' } });
    lines.push({ ref: '120.82(B)(2)', label: 'Small-appliance and laundry circuits', detail: `${sa + ld} × 1,500 VA`, va: sav, sub: true, x: { qty: sa + ld, qu: 'circuits', rate: 1500, ru: 'VA per circuit', conn: sav, basis: '' } });
    const ckSum = (s.cooking || []).reduce((t, c) => t + num(c.kw) * 1000, 0);
    if (ckSum) lines.push({ ref: '120.82(B)(3)', label: 'Cooking equipment (nameplate)', detail: (s.cooking || []).filter(c => num(c.kw)).map(c => `${c.name || 'Cooking'} ${num(c.kw)} kW`).join(', '), va: ckSum, sub: true, x: { qty: (s.cooking || []).filter(c => num(c.kw)).length, qu: 'appliances', conn: ckSum, basis: 'Nameplate' }, parts: (s.cooking || []).filter(c => num(c.kw)).map(c => ({ label: c.name || 'Cooking', qty: num(c.kw), qu: 'kW', conn: num(c.kw) * 1000 })) });
    const drSum = (s.dryers || []).reduce((t, d) => t + num(d.va), 0);
    if (drSum) lines.push({ ref: '120.82(B)(3)', label: 'Clothes dryer (nameplate)', detail: (s.dryers || []).filter(d => num(d.va)).map(d => `${fmt(num(d.va))} VA`).join(', '), va: drSum, sub: true, x: { qty: (s.dryers || []).filter(d => num(d.va)).length, qu: 'dryers', conn: drSum, basis: 'Nameplate' } });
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
    const opts = [];
    if (h.cool) opts.push({ d: `A/C or heat pump cooling at 100%: ${h.d('cool')} VA`, va: h.cool, label: 'Cooling at 100%', conn: h.cool });
    if (h.type === 'heatpump') {
      if (!h.supp) opts.push({ d: `Heat pump, no supplemental heat, at 100%: ${h.d('comp')} VA`, va: h.comp, label: 'Heat pump, no supplemental heat, at 100%', conn: h.comp });
      else if (h.interlock) opts.push({ d: `Heat pump interlocked: larger of compressor ${h.d('comp')} or 65% of supplemental ${h.d('supp')} VA`, va: Math.max(h.comp, 0.65 * h.supp), label: 'Heat pump interlocked: larger of compressor or 65% of supplemental', conn: h.comp + h.supp });
      else opts.push({ d: `Heat pump compressor ${h.d('comp')} at 100% + 65% of supplemental ${h.d('supp')} VA`, va: h.comp + 0.65 * h.supp, label: 'Heat pump compressor at 100% plus 65% of supplemental', conn: h.comp + h.supp });
    }
    if (h.type === 'furnace' && h.heat) opts.push({ d: `Central electric heat at 65%: ${h.d('heat')} VA`, va: 0.65 * h.heat, label: 'Central electric heat at 65%', conn: h.heat });
    if (h.type === 'space' && h.heat) opts.push(h.units >= 4 ? { d: `${h.units} separately controlled heaters at 40%: ${fmt(h.heat)} VA`, va: 0.4 * h.heat, label: 'Four or more separately controlled heaters at 40%', conn: h.heat }
      : { d: `${h.units} separately controlled heater(s) at 65%: ${fmt(h.heat)} VA`, va: 0.65 * h.heat, label: 'Fewer than four separately controlled heaters at 65%', conn: h.heat });
    if (h.type === 'storage' && h.heat) opts.push({ d: `Thermal storage at 100%: ${h.d('heat')} VA`, va: h.heat, label: 'Thermal storage at 100%', conn: h.heat });
    opts.forEach(o => { o.va += h.blower; o.conn += h.blower; });
    opts.sort((a, b) => b.va - a.va);
    if (opts.length) lines.push({ ref: '120.82(C)', label: 'Heating / A/C (largest option)', detail: opts[0].d + (h.blower ? ` + air handler / furnace ${h.d('blower')} VA` : '') + (opts.length > 1 ? ` (next: ${fmt(opts[1].va)} VA)` : ''), va: opts[0].va,
      x: { conn: opts[0].conn, basis: 'Largest of the 120.82(C) options' + (h.blower ? '; air handler / furnace included at 100%' : '') },
      parts: opts.map((o, i) => ({ label: o.label, conn: o.conn, pct: o.conn ? Math.round(o.va / o.conn * 1000) / 10 : '', va: o.va, basis: i === 0 ? 'Used (largest)' : 'Not used' })) });
    (s.evse || []).filter(e => num(e.va) || num(e.setpoint)).forEach(e => { const r = evseVA(e); lines.push({ ref: '120.82(D) / 120.57', label: e.name || 'EV charger', detail: r.how + ' at 100%', va: r.va, x: { qty: r.np, qu: 'VA nameplate', conn: r.va, pct: 100, basis: r.basis } }); });
    const total = lines.filter(l => !l.sub).reduce((t, l) => t + l.va, 0);
    const res = finish(lines, total, warn);
    if (res.amps < 100) res.warn.push('Optional method applies only where the service or feeder ampacity is 100 A or more (120.82(A)). Minimum one-family service is 100 A (230.79(C)).');
    return res;
  }

  function finish(lines, total, warn) {
    const a = amps(total), svc = serviceFor(a);
    if (!svc) warn.push('Calculated load exceeds 600 A single-phase. Review the design.');
    return { lines, total, amps: a, exactAmps: total / V, service: svc, conductors: CONDUCTORS[svc] || null, warn };
  }

  function circuits(sqft) { // 120.13 minimum general-purpose circuits at 3 VA/ft²
    const a = num(sqft) * 3 / 120; return { va: num(sqft) * 3, c15: Math.ceil(a / 15), c20: Math.ceil(a / 20) };
  }

  return { standard, optional, circuits, cooking, amps, fmt };
```

### UI-side HVAC migration (`HVL` and `migrateHV`)

```js
// HVAC lists. Older saves held hvac.cool, hpComp, hpSupp, heat (furnace or storage) and blower as single
// VA fields with an optional <field>Qty; move each into a one-row list.
const HVL=[['hvCool','cool','Cooling (A/C or heat pump)','A/C condenser','Add cooling unit'],['hvComp','hpComp','Heat pump compressor','Heat pump','Add heat pump'],
  ['hvSupp','hpSupp','Supplemental heat','Heat strips','Add supplemental heat'],['hvHeat','heat','Electric heat','Electric furnace','Add heater'],['hvAir','blower','Air handler / furnace','Air handler','Add air handler / furnace']];
function migrateHV(o){
  const h=o.hvac=o.hvac||{};
  HVL.forEach(([key,f,,name])=>{
    if(!Array.isArray(o[key])) o[key]=[];
    const v=h[f], q=Math.max(1,parseInt(h[f+'Qty'])||1);
    if(!o[key].length&&v!==''&&v!=null&&+v&&!(f==='heat'&&h.heatType==='space')) o[key].push({name:f==='heat'&&h.heatType==='storage'?'Thermal storage':name,qty:q,va:v});
    if(f!=='heat'||h.heatType!=='space') delete h[f];
    delete h[f+'Qty'];
  });
  return o;
}
```
