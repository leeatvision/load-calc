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

## Code-book verification pending

Verify the published NFPA 70-2026 provisions for §120.83 demand factors and allocation, §120.61 neutral treatment, and §120.57 EVSE nameplate treatment. The regression suite verifies the stated calculation rules and assumptions. Whole-service power control and system-by-system interlocks require separate review.
