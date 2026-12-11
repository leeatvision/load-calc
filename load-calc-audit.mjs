// Run with: node load-calc-audit.mjs path/to/index.html
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync(process.argv[2], 'utf8');
function between(start, end) {
  const first = html.indexOf(start);
  const last = html.indexOf(end, first);
  if (first < 0 || last < 0) throw new Error('Calculator source layout changed');
  return html.slice(first, last);
}
const source = between('const LC =', '\n(function(){')
  + between('const JOB_FIELDS', 'let S=null')
  + 'let S=null;\n'
  + between('const HEAT=', 'function readBuf')
  + '\n({LC, example, parseInputsV2, IN_HDR, migrateHV})';
const { LC, example, parseInputsV2, IN_HDR, migrateHV } = runInNewContext(source);

const dwelling = { sqft: 2000, laundry: 1 };
const applianceDemand = result => result.lines.find(row => row.ref === '120.53').va;
const hvac = result => result.lines.find(row => row.ref === '120.51 / 120.6').va;
let failed = 0, checks = 0;
function check(label, actual, expected) {
  checks++;
  if (actual === expected) return;
  failed++;
  console.log(`FAIL ${label} | got ${actual} | expected ${expected}`);
}

const demo = example();
check('example Standard service', LC.standard(demo).service, 250);
check('example Optional VA', LC.optional(demo).total, 45100);
check('example Existing VA', LC.existing(demo).total, 31512);
const cool = { va: 2400, v240: false };
check('Standard evaluates heavier leg in all modes', LC.standard({
  ...dwelling, hvac: { heatType: 'furnace', together: 'interlock', togetherNote: 'One thermostat' }, hvHeat: [{ va: 5000 }],
  hvCool: [cool], other: [{ va: 13575, v240: true }],
}).service, 110);
check('Neutral can peak in a different mode', LC.standard({
  ...dwelling, hvac: { heatType: 'furnace' }, hvHeat: [{ va: 8000 }], hvCool: [cool],
}).neutral.amps, 46);
check('Existing catches a split-leg overload in its selected mode', LC.existing({
  ...dwelling, existSvc: 100,
  other: [{ va: 36850, v240: true }, { va: 2400, v240: false, leg: 'A' }, { va: 100, v240: true, isNew: true }],
}).existing.ok, false);
const otherMode = LC.existing({
  ...dwelling, existSvc: 100, hvac: { heatType: 'none', together: 'interlock', togetherNote: 'One thermostat' },
  hvCool: [{ va: 11000, v240: true }],
  hvSpace: [{ va: 5000, v240: false, isNew: true, leg: 'A' }],
  other: [{ va: 28250, v240: true }],
});
check('Existing evaluates heavier leg in a different mode', otherMode.existing.ok, false);
check('Existing recognizes new equipment in an omitted mode',
  otherMode.warn.some(w => w.startsWith('No loads are marked New')), false);
check('Standard retains smaller 240 V motor for opposite leg', LC.standard({
  ...dwelling, hvac: { heatType: 'none' },
  hvCool: [{ va: 3000, v240: false, leg: 'A' }, { va: 2400, v240: true }],
  other: [{ va: 3600, v240: false, leg: 'B' }, { va: 11550, v240: true }],
}).service, 125);
const unresolvedInterlocks = LC.standard({
  ...dwelling, hvac: { heatType: 'heatpump', interlock: true },
  hvComp: [{ va: 6000 }, { va: 1000 }], hvSupp: [{ va: 1000 }, { va: 10000 }],
});
check('Untethered interlocks cannot silently discard coincident load', hvac(unresolvedInterlocks), 18000);
check('Untethered interlocks require review', unresolvedInterlocks.provisional.some(reason =>
  /interlocks need a system-by-system review/.test(reason)), true);
check('120 V primary space heat contributes to neutral', LC.standard({
  ...dwelling, hvac: { heatType: 'space', heat: 2400, units: 1, spaceV240: false, spaceLeg: 'A' },
}).neutral.amps, 41);
check('Invalid floor-area subset is provisional', LC.existing({
  ...dwelling, newSqft: 2500, existSvc: 100,
}).provisional.length > 0, true);
check('Invalid new-circuit count is provisional', LC.existing({
  ...dwelling, newSa: 9, existSvc: 100,
}).provisional.length > 0, true);
check('Named negative load is provisional', LC.standard({
  ...dwelling, other: [{ name: 'Shop load', va: -900 }],
}).provisional.length > 0, true);
check('Standard quantity cap is provisional', LC.standard({
  ...dwelling, other: [{ va: 100, qty: 201, v240: true }],
}).provisional.length > 0, true);
check('Standard cooking table overflow is provisional', LC.standard({
  ...dwelling, cooking: [{ kw: 12, qty: 13 }],
}).provisional.length > 0, true);
check('Unconfirmed fastened appliances stay at full load', applianceDemand(LC.standard({
  ...dwelling, appliances: [{ va: 600, qty: 4, v240: true }],
})), 2400);

const row = fields => IN_HDR.map(key => fields[key] ?? '');
const heatType = row({ ID: 'hv.heatType', Value: 'Heat pump' });
const blower = row({ ID: 'hvair', Section: 'Heating and cooling', Item: 'Fan', Qty: 1, Value: 5, Unit: 'A' });
for (const rows of [[heatType, blower], [blower, heatType]]) {
  check('Excel blower converts at heat-type voltage', parseInputsV2([IN_HDR, ...rows], null).hvAir[0].va, 1200);
}
const ev = row({ ID: 'ev', Section: 'EV charger', Item: 'Level 1', Value: 12, Unit: 'A', '240 V (Yes/No)': 'No' });
check('Excel Level 1 EV amperes convert at 120 V', parseInputsV2([IN_HDR, ev], null).evse[0].va, 1440);
const unknownUnit = row({ ID: 'other', Section: 'Other load', Item: 'Shop', Value: 4.8, Unit: 'kilovolt-amperes' });
const warnings = [];
const parsed = parseInputsV2([IN_HDR, unknownUnit], null, warnings);
check('Unsupported spreadsheet unit is rejected or provisional',
  !parsed.other.length || LC.standard({ ...parsed, ...dwelling }).provisional.length > 0, true);

const invalidCombine = LC.standard({
  ...dwelling, cookCombine: true, cooking: [{ name: 'Range', kw: 9, qty: 2 }],
});
check('Note 4 requires qualifying equipment instead of reducing two separate ranges',
  invalidCombine.provisional.length > 0 || invalidCombine.lines.find(row => row.ref === 'Table 120.55').va === 11000, true);
const setpointOnly = LC.standard({
  ...dwelling, evse: [{ name: 'Installed EVSE', setpoint: 3000 }],
});
check('EVSE with missing usable rating cannot disappear into a final result',
  setpointOnly.provisional.length > 0 || setpointOnly.lines.some(row => row.ref === '120.57'), true);
const unknownVoltage = row({
  ID: 'ev', Section: 'EV charger', Item: '240 V charger',
  Value: 48, Unit: 'A', '240 V (Yes/No)': 'Yess',
});
const voltageJob = parseInputsV2([IN_HDR, unknownVoltage], null);
check('Invalid voltage flag cannot silently turn 48 A at 240 V into 5,760 VA',
  !voltageJob.evse.length || voltageJob.evse[0].va === 11520
    || LC.standard({ ...voltageJob, ...dwelling }).provisional.length > 0, true);

// Round 7: several electric heat sources
const SRC = o => ({ heatpump: false, furnace: false, storage: false, space: false, ...o });
const heatLine = r => r.lines.find(l => /120\.51|120\.82\(C\)/.test(l.ref)).va;
const mixed = { ...dwelling, hvac: { heatSrc: SRC({ heatpump: true, furnace: true, space: true }), together: 'interlock', togetherNote: 'One thermostat' },
  hvComp: [{ va: 5760 }], hvSupp: [{ va: 10000 }], hvHeat: [{ va: 5000 }], hvSpace: [{ va: 1500, qty: 2 }],
  hvCool: [{ va: 5760 }], hvAir: [{ va: 1200 }] };
check('Mixed sources: Standard heating adds every ticked source', heatLine(LC.standard(mixed)), 24960);
check('Mixed sources: Optional adds each at its own percentage', heatLine(LC.optional(mixed)), 18660);
const lockedStore = { ...dwelling, hvac: { heatSrc: SRC({ heatpump: true, storage: true }), interlock: true },
  hvComp: [{ va: 9000 }], hvSupp: [{ va: 10000 }], hvStore: [{ va: 8000 }], hvAir: [{ va: 1200 }] };
check('Interlocked heat pump + storage: Standard compressor mode governs', heatLine(LC.standard(lockedStore)), 18200);
check('Interlocked heat pump + storage: Optional', heatLine(LC.optional(lockedStore)), 18200);
check('Existing: new furnace at 80%, new storage at 50%', LC.existing({ ...dwelling, existSvc: 200,
  hvac: { heatSrc: SRC({ furnace: true, storage: true }) }, hvHeat: [{ va: 10000, isNew: true }], hvStore: [{ va: 8000, isNew: true }] }).total, 20200);
check('Unticked heat source is not counted', LC.standard({ ...mixed, hvac: { heatSrc: SRC({}) } }).total,
  LC.standard({ ...dwelling, hvCool: [{ va: 5760 }], hvAir: [{ va: 1200 }] }).total);
// Round 7 closeout: converted 120 V heater totals stay provisional until each heater is entered
const oldSpace = units => ({ ...dwelling, hvac: { heatType: 'space', heat: 6000, units, spaceV240: false, spaceLeg: 'A' } });
check('Converted multi-heater 120 V total is provisional', LC.standard(oldSpace(4)).provisional.some(r => /converted from one/.test(r)), true);
check('Converted single 120 V heater is not flagged', LC.standard(oldSpace(1)).provisional.some(r => /converted from one/.test(r)), false);
check('Converted multi-heater 240 V total is not flagged', LC.standard({ ...oldSpace(4), hvac: { ...oldSpace(4).hvac, spaceV240: true } })
  .provisional.some(r => /converted from one/.test(r)), false);
const edited = LC.normHeat(oldSpace(4)); delete edited.hvSpace[0].importIssue;
check('Converted heaters clear once the row is confirmed', LC.standard(edited).provisional.some(r => /converted from one/.test(r)), false);
// Round 7 closeout: a typo in a heat-source Yes/No cell can't silently switch heating off
for (const bad of ['Yess', 'maybe']) {
  const job = parseInputsV2([IN_HDR, row({ ID: 'dw.sqft', Value: 2000 }), row({ ID: 'hv.src.heatpump', Value: bad }),
    row({ ID: 'hvcomp', Section: 'Heating and cooling', Item: 'Heat pump', Qty: 1, Value: 5760, Unit: 'VA' })], null);
  check(`Invalid heat-source value "${bad}" makes the job provisional`, LC.standard(job).provisional.some(r => /not Yes or No/.test(r)), true);
}
const okJob = parseInputsV2([IN_HDR, row({ ID: 'dw.sqft', Value: 2000 }), row({ ID: 'hv.src.heatpump', Value: 'Yes' }),
  row({ ID: 'hvcomp', Section: 'Heating and cooling', Item: 'Heat pump', Qty: 1, Value: 5760, Unit: 'VA' })], null);
check('Valid heat-source Yes is read', okJob.hvac.heatSrc.heatpump, true);
check('Valid heat-source Yes is not flagged', LC.standard(okJob).provisional.length, 0);

// Round 8: NFPA 70-2026 code-book rulings
const evLine = r => r.lines.filter(l => l.ref === '120.57').reduce((a, l) => a + l.va, 0);
check('Blank EV row is a placeholder, not a charger', evLine(LC.standard({ ...dwelling, evse: [{ name: '', va: '' }] })), 0);
check('EV charger with no nameplate uses 7,200 VA', evLine(LC.standard({ ...dwelling, evse: [{ name: 'Garage', va: '' }] })), 7200);
check('EV charger uses its nameplate below 7,200 VA', evLine(LC.standard({ ...dwelling, evse: [{ name: 'Garage', va: 3840 }] })), 3840);
check('Existing: EV with no nameplate is provisional', LC.existing({ ...dwelling, evse: [{ name: 'Garage', va: '', isNew: true }] }).provisional.some(r => /EV charger nameplate/.test(r)), true);
check('Existing: EV with nameplate is not provisional', LC.existing({ ...dwelling, evse: [{ name: 'Garage', va: 7680, isNew: true }] }).provisional.length, 0);
const dry = r => (r.lines.find(l => l.ref === '120.54') || { va: 0 }).va;
check('Two dryers at 100%', dry(LC.standard({ ...dwelling, dryers: [{ name: 'D', va: 5000, qty: 2 }] })), 10000);
check('Three dryers at 80% (Table 120.54)', dry(LC.standard({ ...dwelling, dryers: [{ name: 'D', va: 5000, qty: 3 }] })), 12000);
check('Six dryers at 75%', dry(LC.standard({ ...dwelling, dryers: [{ name: 'D', va: 5000, qty: 6 }] })), 22500);
check('Twelve dryers at 46%', dry(LC.standard({ ...dwelling, dryers: [{ name: 'D', va: 5000, qty: 12 }] })), 27600);
check('Named dryer with no nameplate uses 5,000 VA', dry(LC.standard({ ...dwelling, dryers: [{ name: 'Dryer', va: '' }] })), 5000);
check('Named dryer with no nameplate is provisional', LC.standard({ ...dwelling, dryers: [{ name: 'Dryer', va: '' }] }).provisional.some(r => /dryer has no nameplate/.test(r)), true);
check('Blank dryer row adds nothing', dry(LC.standard({ ...dwelling, dryers: [{ name: '', va: '' }] })), 0);
check('Optional counts a dryer with no nameplate at 5,000 VA', LC.optional({ ...dwelling, dryers: [{ name: 'Dryer', va: '' }] }).total, LC.optional({ ...dwelling, dryers: [{ name: 'Dryer', va: 5000 }] }).total);
const ck = r => (r.lines.find(l => l.ref === 'Table 120.55') || { va: 0 }).va;
check('Mixed cooking: Note 3 split when larger', ck(LC.standard({ ...dwelling, cooking: [{ name: 'R', kw: 12 }, { name: 'T', kw: 6 }, { name: 'O', kw: 3 }] })), 15200);
check('Mixed cooking: Column C for all when larger', ck(LC.standard({ ...dwelling, cooking: [{ name: 'R', kw: 12 }, { name: 'O', kw: 3, qty: 5 }] })), 21000);
check('Cooking cites Note 6 for cooktop + ovens (round 11: as the branch-circuit load, not the service)', LC.standard({ ...dwelling, cookCombine: true, cookVerified: true, cooking: [{ name: 'T', kw: 6 }, { name: 'O', kw: 4 }] }).warn.some(w => /Note 6 \(branch circuit\)/.test(w)), true);
const apps4 = r53 => [1, 2, 3, 4].map(i => ({ name: 'A' + i, va: 1000, r53 }));
check('120.53: four ticked appliances at 75%', applianceDemand(LC.standard({ ...dwelling, appliances: apps4(true) })), 3000);
check('120.53: unticked appliances at 100%', applianceDemand(LC.standard({ ...dwelling, appliances: apps4(false) })), 4000);
check('120.53: unticked appliances get a prompt', LC.standard({ ...dwelling, appliances: apps4(false) }).warn.some(w => /Tick "500 W\+"/.test(w)), true);
check('120.53: older one-time confirmation no longer qualifies rows', applianceDemand(LC.standard({ ...dwelling, rated53: true, appliances: apps4(undefined) })), 4000);
check('120.53: older confirmation asks for per-row ticks', LC.standard({ ...dwelling, r53Legacy: true, appliances: apps4(undefined) }).warn.some(w => /older version/.test(w)), true);
check('120.53: legacy note goes once four are ticked', LC.standard({ ...dwelling, r53Legacy: true, appliances: apps4(true) }).warn.some(w => /older version/.test(w)), false);
check('120.53: three ticked of four stays at 100%', applianceDemand(LC.standard({ ...dwelling, appliances: [...apps4(true).slice(0, 3), { name: 'A4', va: 1000, r53: false }] })), 4000);
const xl53 = parseInputsV2([IN_HDR, row({ ID: 'dw.sqft', Value: 2000 }), row({ ID: 'appliance', Section: 'Appliance', Item: 'Pump', Qty: 1, Value: 1000, Unit: 'VA', '500 W / ¼ hp (Yes/No)': 'Yes' }),
  row({ ID: 'appliance', Section: 'Appliance', Item: 'Fan', Qty: 1, Value: 100, Unit: 'VA', '500 W / ¼ hp (Yes/No)': 'No' })], null);
check('Excel reads the 500 W / ¼ hp column', xl53.appliances.map(a => a.r53).join(), 'true,false');
const optHeat = s => LC.optional({ ...dwelling, ...s });
check('Optional: furnace and space heaters are one electric space heat alternative (4 units at 40%)',
  optHeat({ hvac: { heatSrc: { furnace: true, space: true }, ctrlUnits: 4 }, hvHeat: [{ name: 'F', qty: 1, va: 10000 }], hvSpace: [{ name: 'S', qty: 3, va: 1000 }] }).lines.find(l => /120\.82\(C\)/.test(l.ref)).va, 5200);
check('Optional: four baseboards on one thermostat stay at 65% (units not entered)', optHeat({ hvac: { heatSrc: { space: true } }, hvSpace: [{ name: 'BB', qty: 4, va: 2500 }] }).lines.find(l => /120\.82\(C\)/.test(l.ref)).va, 6500);
check('Optional: four baseboards, one controlled unit entered: 65%', optHeat({ hvac: { heatSrc: { space: true }, ctrlUnits: 1 }, hvSpace: [{ name: 'BB', qty: 4, va: 2500 }] }).lines.find(l => /120\.82\(C\)/.test(l.ref)).va, 6500);
check('Optional: four separately controlled baseboards: 40%', optHeat({ hvac: { heatSrc: { space: true }, ctrlUnits: 4 }, hvSpace: [{ name: 'BB', qty: 4, va: 2500 }] }).lines.find(l => /120\.82\(C\)/.test(l.ref)).va, 4000);
check('Optional: 40% not used without the controlled-unit count is explained', optHeat({ hvac: { heatSrc: { space: true } }, hvSpace: [{ name: 'BB', qty: 4, va: 2500 }] }).warn.some(w => /separately controlled units \(thermostats\)/.test(w)), true);
check('Optional: furnace + space heaters is not provisional',
  optHeat({ hvac: { heatSrc: { furnace: true, space: true } }, hvHeat: [{ name: 'F', qty: 1, va: 10000 }], hvSpace: [{ name: 'S', qty: 3, va: 1000 }] }).provisional.length, 0);
check('Optional: heat pump + thermal storage is provisional (different alternatives)',
  optHeat({ hvac: { heatSrc: { heatpump: true, storage: true } }, hvComp: [{ name: 'HP', qty: 1, va: 5000 }], hvStore: [{ name: 'T', qty: 1, va: 8000 }] }).provisional.some(r => /Mixed heat/.test(r)), true);
const exSel = LC.existing({ ...dwelling, other: [{ va: 8000, v240: true }], hvac: { heatSrc: { furnace: true }, together: 'interlock', togetherNote: 'One thermostat' }, hvHeat: [{ name: 'F', qty: 1, va: 5000, isNew: true }], hvCool: [{ name: 'AC', qty: 1, va: 6000 }] });
check('Existing: larger connected load (cooling) is used', exSel.total, 8000 + (4000 + 4500 + 8000 + 6000 - 8000) * 0.4);
check('Existing: mode with a larger result is flagged', exSel.warn.some(w => /larger connected heating or cooling load/.test(w)), true);
check('Existing service check: 120 V load without a leg is provisional',
  LC.existing({ ...dwelling, existSvc: 200, other: [{ name: 'Fridge', va: 800, v240: false }] }).provisional.some(r => /panel leg/.test(r)), true);
check('Existing service check: set legs are not provisional',
  LC.existing({ ...dwelling, existSvc: 200, other: [{ name: 'Fridge', va: 800, v240: false, leg: 'B' }] }).provisional.length, 0);
check('Existing without a service rating: Auto legs allowed',
  LC.existing({ ...dwelling, other: [{ name: 'Fridge', va: 800, v240: false }] }).provisional.length, 0);
check('Standard notes the Auto-leg assumption', LC.standard({ ...dwelling, other: [{ name: 'Fridge', va: 800, v240: false }] }).warn.some(w => /^Assumption: 120 V loads/.test(w)), true);
const hc = together => ({ ...dwelling, hvac: { heatSrc: { furnace: true }, together, togetherNote: 'Basis' }, hvHeat: [{ va: 10000 }], hvCool: [{ va: 9600 }] });
check('120.6 unanswered: provisional', LC.standard(hc(undefined)).provisional.some(r => /run at the same time/.test(r)), true);
check('120.6 unanswered: Optional provisional too', LC.optional(hc(undefined)).provisional.some(r => /run at the same time/.test(r)), true);
check('120.6 unanswered: Existing provisional too', LC.existing(hc(undefined)).provisional.some(r => /run at the same time/.test(r)), true);
check('120.6 answered No: not provisional', LC.standard(hc('interlock')).provisional.length, 0);
check('120.6 No: only the larger counts (Standard; cooling + 25% motor beats heat)', hvac(LC.standard(hc('interlock'))), 9600);
check('120.6 Yes: heating and cooling both count (Standard)', hvac(LC.standard(hc('yes'))), 19600);
check('120.6 Yes: Standard service rises', LC.standard(hc('yes')).service > LC.standard(hc('interlock')).service, true);
check('120.6 Yes: Optional adds cooling to heating', LC.optional(hc('yes')).lines.find(l => l.ref === '120.82(C)').va, 0.65 * 10000 + 9600);
check('120.6 Yes: Existing counts both', LC.existing(hc('yes')).total, 8000 + (4000 + 4500 + 10000 + 9600 - 8000) * 0.4);
check('120.6 only heating: no question', LC.standard({ ...dwelling, hvac: { heatSrc: { furnace: true } }, hvHeat: [{ va: 5000 }] }).provisional.length, 0);
const pcs = evPcs => LC.standard({ ...dwelling, evPcs, evDoc: 'Listed EVEMS', evOverload: 'no', evse: [{ name: 'EV', va: 11520, setpoint: 7680 }] });
check('120.7 chargers-only system: setpoint used', evLine(pcs('ctl')), 7680);
check('120.7 chargers-only system: not provisional', pcs('ctl').provisional.length, 0);
check('120.7 system also monitoring other loads: nameplate used', evLine(pcs('mixed')), 11520);
check('120.7 system also monitoring other loads: manual review', pcs('mixed').provisional.some(r => /manual review/.test(r)), true);
check('120.7 no system chosen: setpoint ignored', evLine(pcs('')), 11520);
check('120.7 old single tick no longer applies the setpoint', evLine(LC.standard({ ...dwelling, evEms: true, evse: [{ name: 'EV', va: 11520, setpoint: 7680 }] })), 11520);
check('Auto-leg note covers a 120 V room A/C', LC.standard({ ...dwelling, hvCool: [{ name: 'Room A/C', va: 1400, v240: false }] }).warn.some(w => /^Assumption: 120 V loads/.test(w)), true);
check('Neutral says legs are estimated on Auto', LC.legBasis(LC.standard({ ...dwelling, hvCool: [{ name: 'Room A/C', va: 1400, v240: false }] }).neutral).startsWith('legs estimated'), true);
check('Neutral says legs are planned when set', LC.legBasis(LC.standard({ ...dwelling, hvCool: [{ name: 'Room A/C', va: 1400, v240: false, leg: 'A' }] }).neutral).startsWith('legs as entered'), true);

// Annex D Example D2(b), NFPA 70-2026: Optional method, cooling larger than heating
const d2b = { sqft: 1500, sa: 2, laundry: 1, cookCombine: false,
  cooking: [{ name: 'Wall oven', kw: 4 }, { name: 'Wall oven', kw: 4 }, { name: 'Cooktop', kw: 5.1 }],
  dryers: [{ name: 'Dryer', va: 5000 }],
  appliances: [{ name: 'Water heater', va: 4500, v240: true }, { name: 'Dishwasher', va: 1200 }],
  hvac: { heatSrc: { space: true }, together: 'interlock', togetherNote: 'One thermostat' }, hvSpace: [{ name: 'Bath heater', qty: 1, va: 1540 }],
  hvCool: [{ name: 'Room A/C', qty: 6, va: 1680 }], hvAir: [] };
const d2bO = LC.optional(d2b);
check('D2(b) general connected load 31,300 VA', d2bO.lines.filter(l => l.sub).reduce((t, l) => t + l.va, 0), 31300);
check('D2(b) general demand 17,320 VA', d2bO.lines.find(l => l.ref === '120.82(B)').va, 17320);
check('D2(b) cooling governs at 10,080 VA', d2bO.lines.find(l => l.ref === '120.82(C)').va, 10080);
check('D2(b) total 27,400 VA', d2bO.total, 27400);
check('D2(b) 114 A', d2bO.amps, 114);
check('D2(b) not provisional', d2bO.provisional.length, 0);
// Neutral, logged apart from the service result. Printed: 14,315 VA / 60 A. The balanced part matches the printed
// figures (4,575 + 70% x 7,205 cooking + 70% x 5,000 dryer = 13,118.5; printed rounds the cooking to 5,040). The
// printed example then adds the 1,200 VA dishwasher divided by 240 V; the calculator puts a 120 V load on one leg
// (divided by 120 V), giving 65 A. Marked 240 V, the dishwasher drops off the neutral: 55 A.
const d2bN = LC.standard(d2b).neutral;
check('D2(b) neutral balanced part 13,118.5 VA (printed 14,315 less the 1,200 VA dishwasher, 3.5 VA rounding)', d2bN.bal, 13118.5);
check('D2(b) neutral with the dishwasher on one 120 V leg (calculator method)', d2bN.amps, 65);

// Round 9 review (GPT on 6405f0d)
const stor = together => ({ ...dwelling, hvac: { heatSrc: { storage: true }, together, togetherNote: 'Basis' }, hvStore: [{ name: 'ETS', qty: 1, va: 8000 }], hvCool: [{ name: 'AC', qty: 1, va: 9600 }] });
check('Optional: storage + cooling together is provisional', LC.optional(stor('yes')).provisional.some(r => /not one 120\.82\(C\) option/.test(r)), true);
check('Optional: storage + cooling together keeps the combined estimate', LC.optional(stor('yes')).lines.find(l => l.ref === '120.82(C)').va, 17600);
check('Optional: storage + cooling together shows the 120.82(C)-only figure', LC.optional(stor('yes')).warn.some(w => w.includes('largest single 120.82(C) option is 9,600 VA, giving 17,800 VA')), true);
check('Optional: storage + cooling, interlocked, is final', LC.optional(stor('interlock')).provisional.length, 0);
check('Existing: heating and cooling together is provisional', LC.existing(stor('yes')).provisional.some(r => /not the 120\.83 comparison/.test(r)), true);
check('Existing: combined case shows the 120.83-only figure', LC.existing(stor('yes')).warn.some(w => /120\.83 comparison alone gives/.test(w)), true);
check('Existing: combined case is not labeled as the larger connected load', LC.existing(stor('yes')).lines.some(l => /has the larger connected load/.test(l.detail || '')), false);
check('120.6 unanswered counts both (preview)', hvac(LC.standard(hc(undefined))), 19600);
check('120.6 "unlikely" finding counts the larger', hvac(LC.standard(hc('unlikely'))), 9600);
check('120.6 old "no" answer is not accepted', LC.standard(hc('no')).provisional.some(r => /run at the same time/.test(r)), true);
const hcKey = { ...hc('interlock') }; hcKey.hvac = { ...hcKey.hvac, togetherKey: LC.hvKey(hcKey) };
check('120.6 answer for the same equipment holds', LC.standard(hcKey).provisional.length, 0);
check('120.6 answer goes stale when equipment changes', LC.standard({ ...hcKey, hvCool: [{ va: 12000 }] }).provisional.some(r => /changed after the 120\.6 answer/.test(r)), true);
check('120.6 stale answer counts both', hvac(LC.standard({ ...hcKey, hvCool: [{ va: 12000 }] })), 22000);
const furn = ctrlUnits => LC.optional({ ...dwelling, hvac: { heatSrc: { furnace: true }, ctrlUnits }, hvHeat: [{ name: 'F', qty: 1, va: 10000 }] });
for (const bad of [4, '4.5', '4x', '0', 'four']) check(`One furnace, count ${JSON.stringify(bad)}: 65%`, furn(bad).lines.find(l => l.ref === '120.82(C)').va, 6500);
check('One furnace, count 4: provisional (more than the equipment)', furn(4).provisional.some(r => /Separately controlled units entry/.test(r)), true);
check('Count 4.5: provisional', furn('4.5').provisional.some(r => /Separately controlled units entry/.test(r)), true);
const bb = extra => LC.optional({ ...dwelling, hvac: { heatSrc: { space: true }, ctrlUnits: 4, ...extra }, hvSpace: [{ name: 'BB', qty: 4, va: 2500 }] });
check('Migrated count is a suggestion: 65%', bb({ ctrlFrom: 'legacy' }).lines.find(l => l.ref === '120.82(C)').va, 6500);
check('Migrated count asks for confirmation', bb({ ctrlFrom: 'legacy' }).warn.some(w => /carried over from an older file/.test(w)), true);
const bbKey = { ...dwelling, hvac: { heatSrc: { space: true }, ctrlUnits: 4 }, hvSpace: [{ name: 'BB', qty: 4, va: 2500 }] }; bbKey.hvac.ctrlKey = LC.heatKey(bbKey);
check('Confirmed count for the same heaters: 40%', LC.optional(bbKey).lines.find(l => l.ref === '120.82(C)').va, 4000);
check('Confirmed count goes stale when heaters change: 65%', LC.optional({ ...bbKey, hvSpace: [{ name: 'BB', qty: 5, va: 2500 }] }).lines.find(l => l.ref === '120.82(C)').va, 0.65 * 12500);
check('Legacy space-heater count carried as a suggestion', LC.normHeat({ hvac: { heatType: 'space', heat: 9000, units: 5 } }).hvac.ctrlFrom, 'legacy');
const share = evShare => LC.standard({ ...dwelling, evPcs: 'ctl', evDoc: 'Listed EVEMS', evOverload: 'no', evShare, evse: [{ name: 'EV', qty: 2, va: 11520, setpoint: 7680 }] });
check('Shared limit, unanswered: each counted, provisional', [evLine(share('')), share('').provisional.some(r => /share one/.test(r))].join(), '15360,true');
check('Shared limit: counted once', evLine(share('group')), 7680);
check('Each charger its own limit: counted per charger', evLine(share('each')), 15360);
check('Shared or each answered: not provisional', share('group').provisional.length, 0);
const oc = evOcpd => LC.standard({ ...dwelling, evPcs: 'ctl', evDoc: 'Listed EVEMS', evOverload: 'yes', evOcpd, evse: [{ name: 'EV', va: 11520, setpoint: 9600 }] });
check('Setting 40 A on a 50 A monitored device: 80% OK', oc(50).provisional.length, 0);
check('Setting 40 A on a 40 A monitored device: over 80%, provisional', oc(40).provisional.some(r => /80% of the monitored/.test(r)), true);
check('No monitored device entered: asks for it, provisional', [oc('').warn.some(w => /enter the rating of the overcurrent device/.test(w)), oc('').provisional.some(r => /Enter the overcurrent device/.test(r))].join(), 'true,true');

// Round 10 (GPT review of 4ea7150)
const ev2 = (o = {}) => LC.standard({ ...dwelling, evPcs: 'ctl', evDoc: 'Listed EVEMS', evOverload: 'yes', evOcpd: 50, evse: [{ name: 'EV 1', va: 11520, setpoint: 7680 }, { name: 'EV 2', va: 11520, setpoint: 7680 }], ...o });
check('PCS: two 32 A settings on one 50 A device add to 64 A, over 80%, provisional', [ev2().warn.some(w => /add up to 64 A on the 50 A monitored device/.test(w)), ev2().provisional.some(r => /add up to more than 80%/.test(r))].join(), 'true,true');
check('PCS: two 32 A settings on an 80 A device: final', ev2({ evOcpd: 80 }).provisional.length, 0);
check('PCS: a row of 2 shared by the row counts the setting once', LC.standard({ ...dwelling, evPcs: 'ctl', evDoc: 'Listed EVEMS', evOverload: 'yes', evOcpd: 50, evShare: 'group', evse: [{ name: 'EV', qty: 2, va: 11520, setpoint: 7680 }] }).provisional.length, 0);
check('PCS: a row of 2, each its own limit, counts it twice (64 A on 50 A)', LC.standard({ ...dwelling, evPcs: 'ctl', evDoc: 'Listed EVEMS', evOverload: 'yes', evOcpd: 50, evShare: 'each', evse: [{ name: 'EV', qty: 2, va: 11520, setpoint: 7680 }] }).provisional.some(r => /more than 80%/.test(r)), true);
check('PCS: device rating "50abc" is not accepted', [oc('50abc').provisional.some(r => /not a whole number of amps/.test(r)), oc('50abc').warn.some(w => /"50abc" is not a whole number/.test(w))].join(), 'true,true');
check('PCS: overload protection unanswered: provisional', ev2({ evOverload: '' }).provisional.some(r => /provides overload protection/.test(r)), true);
check('PCS: no overload protection: no 80% check, final', ev2({ evOverload: 'no', evOcpd: '' }).provisional.length, 0);
check('PCS: setpoints still used with no overload protection', evLine(ev2({ evOverload: 'no' })), 15360);
const nb = (together, togetherNote) => ({ ...dwelling, hvac: { heatSrc: { furnace: true }, together, togetherNote }, hvHeat: [{ name: 'F', va: 10000 }], hvCool: [{ name: 'AC', va: 9600 }] });
check('120.6 No without a basis: provisional', LC.standard(nb('unlikely', '')).provisional.some(r => /Record the basis/.test(r)), true);
check('120.6 No without a basis: interlock too', LC.standard(nb('interlock', '  ')).provisional.some(r => /Record the basis/.test(r)), true);
check('120.6 No with a basis: final', LC.standard(nb('unlikely', 'Owner uses one or the other; AHJ finding')).provisional.length, 0);
const nbOld = nb('interlock', 'One thermostat'); nbOld.hvac.togetherKey = LC.hvKey(nbOld); nbOld.hvac.noteKey = LC.hvKey(nbOld);
const nbNew = { ...nbOld, hvCool: [{ name: 'AC', va: 12000 }] }; nbNew.hvac = { ...nbOld.hvac, togetherKey: LC.hvKey(nbNew) };
check('120.6 basis written for other equipment does not count after re-answering', LC.standard(nbNew).provisional.some(r => /Record the basis/.test(r)), true);
const kq = (o) => LC.hvKey({ ...dwelling, hvac: { heatSrc: { furnace: true } }, hvHeat: [{ name: 'F', va: 10000 }], hvCool: [{ name: 'AC', va: 9600 }], ...o });
check('Fingerprint: VA change asks again', kq({ hvCool: [{ name: 'AC', va: 9000 }] }) !== kq(), true);
check('Fingerprint: Qty change asks again', kq({ hvCool: [{ name: 'AC', qty: 2, va: 9600 }] }) !== kq(), true);
check('Fingerprint: replacement under another name asks again', kq({ hvCool: [{ name: 'New AC', va: 9600 }] }) !== kq(), true);
check('Fingerprint: interlock change asks again', kq({ hvac: { heatSrc: { furnace: true }, interlock: true } }) !== kq(), true);
check('Fingerprint: rows of an unticked source are ignored', kq({ hvSpace: [{ name: 'Old', va: 1500 }] }) === kq(), true);
const hpY = sep => LC.standard({ ...dwelling, hvac: { heatSrc: { heatpump: true }, together: 'yes', hpCoolSeparate: sep }, hvComp: [{ name: 'HP', va: 4500 }], hvCool: [{ name: 'HP cooling', va: 4000 }] });
check('Heat pump heating + cooling counted together: provisional until cooling is confirmed separate', hpY(false).provisional.some(r => /separate from the heat pump/.test(r)), true);
check('Heat pump with separate cooling confirmed: final', hpY(true).provisional.length, 0);
const mixO = LC.optional({ ...dwelling, hvac: { heatSrc: { furnace: true, storage: true }, together: 'yes' }, hvHeat: [{ name: 'F', va: 10000 }], hvStore: [{ name: 'ETS', va: 8000 }], hvCool: [{ name: 'AC', va: 9600 }] });
check('Optional mixed heat + cooling: comparison is the largest single option (9,600 A/C), not a sum', mixO.warn.some(w => w.includes('largest single 120.82(C) option is 9,600 VA')), true);
check('Optional mixed heat + cooling: line labeled a planning estimate', mixO.lines.find(l => l.ref === '120.82(C)').label, 'Heating / A/C (planning estimate, not one 120.82(C) option)');
check('Optional single option: line still says largest option', LC.optional(stor('interlock')).lines.find(l => l.ref === '120.82(C)').label, 'Heating / A/C (largest option)');
check('Also-other-loads with no setpoint: labeled nameplate only', LC.standard({ ...dwelling, evPcs: 'mixed', evse: [{ name: 'EV', va: 11520 }] }).warn.some(w => /no load-management credit/.test(w)), true);
check('Existing leg wording: actual panel legs', LC.legBasis({ items: 1, est: 0, set: 1 }, true), 'actual panel legs as entered');
const xl9 = parseInputsV2([IN_HDR, row({ ID: 'dw.sqft', Value: 2000 }), row({ ID: 'ev.pcs', Value: 'Chargers only?' }), row({ ID: 'hv.ctrlUnits', Value: '4xyz' }), row({ ID: 'hv.together', Value: 'No: interlock or controls' })], null);
check('Excel: inexact PCS choice is read as None', xl9.evPcs, '');
check('Excel: invalid unit count kept as entered (not 4)', xl9.hvac.ctrlUnits, '4xyz');
check('Excel: 120.6 answer read', xl9.hvac.together, 'interlock');
check('Excel: an answer without its equipment record is asked again', [xl9.hvac.togetherKey, xl9.hvac.ctrlKey].join(), '!sheet,!sheet');
const xk = parseInputsV2([IN_HDR, row({ ID: 'dw.sqft', Value: 2000 }), row({ ID: 'hv.together', Value: 'Yes' }), row({ ID: 'hv.togetherKey', Value: 'v2:abc' }), row({ ID: 'ev.ocpd', Value: '50abc' }), row({ ID: 'ev.overload', Value: 'Yes, one device' })], null);
check('Excel: equipment record read back', xk.hvac.togetherKey, 'v2:abc');
check('Excel: device rating kept as entered (not 50)', xk.evOcpd, '50abc');
check('Excel: overload answer read', xk.evOverload, 'yes');
check('Excel: a bare "Yes" (round-10 sheet) does not say one device: left unanswered', parseInputsV2([IN_HDR, row({ ID: 'dw.sqft', Value: 2000 }), row({ ID: 'ev.overload', Value: 'Yes' })], null).evOverload, '');


// ---- Round 11 (GPT final review of 42c785a): reproductions first, each with its safe path ----
const svc = r => [r.total, r.service, r.provisional.length ? 'prov' : 'final'].join();
const hvLine = r => r.lines.find(l => l.ref === '120.51 / 120.6').va;
// 1. Loading a file never makes an old confirmation current.
const sheetHV = key => { const rows = [IN_HDR, row({ ID: 'dw.sqft', Value: 2000 }), row({ ID: 'hv.src.furnace', Value: 'Yes' }),
  row({ ID: 'hvheat', Section: 'Heating and cooling', Item: 'F', Qty: 1, Value: 10000, Unit: 'VA' }),
  row({ ID: 'hvcool', Section: 'Heating and cooling', Item: 'AC', Qty: 1, Value: 12000, Unit: 'VA' }),
  row({ ID: 'hv.together', Value: 'No: interlock or controls' }), row({ ID: 'hv.togetherNote', Value: 'One thermostat' })];
  if (key != null) rows.push(row({ ID: 'hv.togetherKey', Value: key }), row({ ID: 'hv.noteKey', Value: key }));
  return migrateHV(parseInputsV2(rows, null)); };
check('R11 import: garbled record does not revive "No" (both counted, provisional)', [hvLine(LC.standard(sheetHV('garbage'))), LC.standard(sheetHV('garbage')).provisional.length > 0].join(), '22000,true');
check('R11 import: old-format record does not revive "No"', LC.standard(sheetHV('[{"furnace":true},false,[[[12000,1]]]]')).provisional.length > 0, true);
{ const ok = sheetHV(null); ok.hvac.togetherKey = LC.hvKey(ok); ok.hvac.noteKey = LC.noteKey(ok);
  const rows = [IN_HDR, row({ ID: 'dw.sqft', Value: 2000 }), row({ ID: 'hv.src.furnace', Value: 'Yes' }),
    row({ ID: 'hvheat', Section: 'Heating and cooling', Item: 'F', Qty: 1, Value: 10000, Unit: 'VA' }), row({ ID: 'hvcool', Section: 'Heating and cooling', Item: 'AC', Qty: 1, Value: 12000, Unit: 'VA' }),
    row({ ID: 'hv.together', Value: 'No: interlock or controls' }), row({ ID: 'hv.togetherNote', Value: 'One thermostat' }), row({ ID: 'hv.togetherKey', Value: ok.hvac.togetherKey }), row({ ID: 'hv.noteKey', Value: ok.hvac.noteKey })];
  check('R11 import safe path: intact record for the same equipment stays final', svc(LC.standard(migrateHV(parseInputsV2(rows, null)))), svc(LC.standard(ok))); }
// Old browser/PDF saves: the 4ea7150 key, rebuilt here with that algorithm.
const oldKey = o => { const s = LC.normHeat(o), h = s.hvac || {}, src = { heatpump: false, furnace: false, storage: false, space: false, ...(h.heatSrc || {}) };
  const rk = ks => ks.map(k => (Array.isArray(s[k]) ? s[k] : []).filter(r => +r.va).map(r => [+r.va, Math.max(1, parseInt(r.qty) || 1)]));
  return JSON.stringify([src, !!h.interlock, rk(['hvCool', 'hvComp', 'hvSupp', 'hvHeat', 'hvStore', 'hvSpace', 'hvAir'])]); };
const save = () => ({ ...dwelling, hvac: { heatSrc: SRC({ furnace: true }), together: 'interlock', togetherNote: 'One thermostat' }, hvHeat: [{ name: 'F', qty: 1, va: 10000 }], hvCool: [{ name: 'AC', qty: 1, va: 9600 }] });
{ const a = save(); a.hvac.togetherKey = oldKey(a); const m = migrateHV(JSON.parse(JSON.stringify(a)));
  check('R11 old save, key matches its equipment: restamped, final', [m.hvac.togetherKey === LC.hvKey(m), LC.standard(m).provisional.length].join(), 'true,0'); }
{ const a = save(); a.hvac.togetherKey = oldKey({ ...a, hvCool: [{ name: 'AC', qty: 1, va: 7000 }] }); const m = migrateHV(JSON.parse(JSON.stringify(a)));
  check('R11 old save, stale old key: answer kept as a suggestion, both counted, provisional', [m.hvac.together, hvLine(LC.standard(m)), LC.standard(m).provisional.length > 0].join(), 'interlock,19600,true'); }
{ const a = save(); const m = migrateHV(JSON.parse(JSON.stringify(a)));
  check('R11 old save with no record: not confirmed', LC.standard(m).provisional.length > 0, true); }
// The basis belongs to the answer it was written for.
{ const a = save(); a.hvac.together = 'unlikely'; a.hvac.togetherKey = LC.hvKey(a); a.hvac.noteKey = LC.noteKey(a);
  check('R11 basis for "unlikely" is final for "unlikely"', LC.standard(a).provisional.length, 0);
  const b = { ...a, hvac: { ...a.hvac, together: 'interlock' } }; b.hvac.togetherKey = LC.hvKey(b);
  check('R11 switching to "interlock" does not reuse the "unlikely" basis', LC.standard(b).provisional.some(r => /Record the basis/.test(r)), true); }
// The separate-cooling tick belongs to the cooling it was given for.
{ const a = { ...dwelling, hvac: { heatSrc: SRC({ heatpump: true }), together: 'yes', hpCoolSeparate: true }, hvComp: [{ name: 'HP', qty: 1, va: 4500 }], hvCool: [{ name: 'AC', qty: 1, va: 4000 }] };
  a.hvac.togetherKey = LC.hvKey(a); a.hvac.sepKey = LC.hvKey(a);
  check('R11 separate cooling confirmed for this A/C: final', LC.standard(a).provisional.length, 0);
  const b = { ...a, hvCool: [{ name: 'New AC', qty: 1, va: 5000 }] }; b.hvac = { ...a.hvac, togetherKey: LC.hvKey(b) };
  check('R11 A/C replaced and "Yes" re-answered: separate-cooling tick not reused', LC.standard(b).provisional.some(r => /separate from the heat pump/.test(r)), true); }
// 2. A heat pump's changeover doesn't exclude independent heat (120.6).
const hpf = (furnace, together = 'interlock') => ({ ...dwelling, hvac: { heatSrc: SRC({ heatpump: true, furnace }), together, togetherNote: 'Heat pump cannot heat and cool at once' }, hvComp: [{ name: 'HP', qty: 1, va: 4500 }], hvCool: [{ name: 'HP cooling', qty: 1, va: 9600 }], hvHeat: furnace ? [{ name: 'Furnace', qty: 1, va: 10000 }] : [] });
check('R11 heat pump + independent furnace, "No": cooling + furnace mode governs (26,925 VA, 125 A)', [LC.standard(hpf(true)).total, LC.standard(hpf(true)).service].join(), '26925,125');
check('R11 safe path: one heat pump alone, "No": larger of heating or cooling', hvLine(LC.standard(hpf(false))), 9600);
check('R11 safe path: independent A/C + furnace, "No": unchanged (cooling + 25% motor governs, 9,600)', hvLine(LC.standard(hc('interlock'))), 9600);
check('R11 Optional heat pump + furnace stays provisional', LC.optional(hpf(true)).provisional.length > 0, true);
// 3. EV credit scoped to what was confirmed; Existing stays nameplate.
const evDoc = 'Listed EVEMS, model X, set per row';
const ev2rows = share => ({ ...dwelling, evPcs: 'ctl', evShare: share, evOverload: 'yes', evOcpd: 100, evDoc, evse: [{ name: 'Shared pair', qty: 2, va: 11520, setpoint: 7680 }, { name: 'Independent pair', qty: 2, va: 11520, setpoint: 7680 }] });
const stampEv = o => { o.evKey = LC.evKey(o); return o; };
check('R11 EV: two Qty-2 rows cannot share one job-wide "shared" answer (not 15,360 final)', [evLine(LC.standard(stampEv(ev2rows('group')))) >= 23040, LC.standard(stampEv(ev2rows('group'))).provisional.length > 0].join(), 'true,true');
check('R11 EV safe path: one Qty-2 row shared once', evLine(LC.standard(stampEv({ ...dwelling, evPcs: 'ctl', evShare: 'group', evOverload: 'yes', evOcpd: 50, evDoc, evse: [{ name: 'Pair', qty: 2, va: 11520, setpoint: 7680 }] }))), 7680);
const exEv = o => ({ ...dwelling, existSvc: 110, other: [{ name: 'Existing 240 V', va: 30000, v240: true }], evse: [{ name: 'New EV', qty: 1, va: 11520, setpoint: 3840, isNew: true }], ...o });
{ const n = LC.existing(exEv({})), p = LC.existing(stampEv(exEv({ evPcs: 'ctl', evOverload: 'yes', evOcpd: 40, evDoc })));
  check('R11 Existing: nameplate 120.83 result', [n.total, n.amps].join(), '29416,123');
  check('R11 Existing: a setpoint does not change the 120.83 result or its adequacy', [p.total, p.amps, p.existing.ok].join(), [n.total, n.amps, n.existing.ok].join());
  check('R11 Existing: the 120.7 setting is shown separately for information', p.warn.some(w => /120\.7 alternative/.test(w)), true); }
check('R11 EV: setpoint credit needs the listed system documented', evLine(LC.standard({ ...dwelling, evPcs: 'ctl', evOverload: 'no', evse: [{ name: 'EV', va: 11520, setpoint: 7680 }] })), 11520);
{ const a = stampEv({ ...dwelling, evPcs: 'ctl', evOverload: 'no', evDoc, evse: [{ name: 'EV', va: 11520, setpoint: 7680 }] });
  check('R11 EV safe path: documented setting used', evLine(LC.standard(a)), 7680);
  check('R11 EV: documentation for another setting does not carry over', evLine(LC.standard({ ...a, evse: [{ name: 'EV', va: 11520, setpoint: 3840 }] })), 11520); }
// Quiet gaps: missing ratings, Note 6.
const named = LC.standard({ ...dwelling, hvCool: [{ name: 'Condenser', qty: 1, va: '' }], appliances: [{ name: 'Water heater', va: '' }], cooking: [{ name: 'Wall oven', kw: '' }] });
check('R11 named equipment with no rating: provisional', named.provisional.some(r => /no rating/.test(r)), true);
check('R11 safe path: unnamed blank rows are placeholders', LC.standard({ ...dwelling, hvCool: [{ name: '', qty: 1, va: '' }], appliances: [{ name: '', va: '' }], cooking: [{ name: '', kw: '' }] }).provisional.length, 0);
const ovens = LC.standard({ ...dwelling, cookCombine: true, cookVerified: true, cooking: [{ name: 'Oven 1', kw: 8 }, { name: 'Oven 2', kw: 8 }] });
check('R11 Note 6 does not reduce the service: two 8 kW ovens counted separately (10,400 VA)', ovens.lines.find(l => l.ref === 'Table 120.55').va, 10400);
// Permitting authority and code edition.
check('R11 AHJ enforcing another edition: provisional', LC.standard({ ...dwelling, job: { nec: '2023' } }).provisional.some(r => /NEC 2026/.test(r)), true);
check('R11 AHJ enforcing 2026: final', LC.standard({ ...dwelling, job: { nec: '2026' } }).provisional.length, 0);

for (const method of ['standard', 'optional', 'existing']) {
  for (const sqft of [500, 1499, 1500, 1501, 2000, 3250, 7000]) {
    for (const va of [1, 499, 500, 1499, 1500, 23999, 24000]) {
      const job = { sqft, laundry: 1, other: [{ va, v240: true }] };
      const more = { ...job, other: [{ va: va + 1, v240: true }] };
      check(`${method}: adding 1 VA to a coincident 240 V load never lowers demand (${sqft} ft², ${va} VA)`,
        LC[method](more).total + 1e-8 >= LC[method](job).total, true);
    }
  }
}
console.log(`${checks - failed}/${checks} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
