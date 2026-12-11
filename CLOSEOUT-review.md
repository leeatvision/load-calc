# Calculation audit closeout

This change follows the Round 5 handoff at `6f89623`.

- Standard retains all HVAC motor candidates until the motor allowance is evaluated on each leg.
- Existing checks the heavier leg across every modeled HVAC mode. The leg check allocates each demand group's reduction proportionally across that group's loads. Optional evaluates its own heavier-leg estimate across modes and marks results provisional when that estimate changes the service size.
- Multiple heat pumps under a shared interlock without individual system assignments use the simultaneous-load estimate and require manual review.
- Input validation marks an impossible floor-area or circuit subset, invalid ratings and quantities, and spreadsheet interpretation warnings provisional. Confirm Note 4 equipment and re-confirm appliance eligibility when the inputs change.
- Primary space heat supports voltage and leg selection. Multiple 120 V space heaters entered as one combined value require manual review.
- Mobile tabs wrap within the viewport.

## Verification

- `node load-calc-audit.mjs index.html` passed all 172 checks.
- `node scripts/build.mjs` passed using the repository's default branding.
- In Chromium at 390 px, actual PDF and Excel exports both reimported with matching results, floor area, and 120 V space-heater leg assignment. The page fit the viewport.

## Follow-up fixes after review

- Spreadsheet warnings are now tied to the row or field they came from (`importIssue` on a list row, `importIssues[field]` for fixed fields). Correcting that entry in the form clears the warning and the provisional mark. Before, a warning stayed until Clear all or a new import. Warnings about skipped heating and cooling rows clear on any heating or cooling edit.
- Saves and spreadsheets from before the Note 4 confirmation, where Note 4 was ticked, count as confirmed (`cookVerified` set on load). A spreadsheet with the new confirmation row set to No stays unconfirmed. Editing cooking after confirming still asks for confirmation again.
- Checked in the browser: a bad value, a bad living area, an unrecognized unit and a skipped heating and cooling row are each provisional until corrected. Editing a different row does not clear a warning. A clean import is final. Annex D, 120.83 and PowerEstimator cross-checks and the Excel and PDF round trips are unchanged. The audit suite passes 172 of 172.

## Code-book verification pending

Verify the published NFPA 70-2026 provisions for §120.83 demand factors and allocation, §120.61 neutral treatment, and §120.57 EVSE nameplate treatment. The regression suite verifies the stated calculation rules and assumptions. Whole-service power control and system-by-system interlocks require separate review.
