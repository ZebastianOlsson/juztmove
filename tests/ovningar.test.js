// Tester för övningsbanken: förstaval vid byte, borttagna övningar och animationer.
// Kör: python src/build.py && node tests/ovningar.test.js
const path = require('path');
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + path.join(__dirname, '..', 'index.html')); await p.waitForTimeout(300);
  const R = await p.evaluate(() => {
    const out = [], ok = (c, m) => out.push([!!c, m]), N = new Set(EXDB.map(e => e.n));
    const pass = (id, namn) => (WBYID[id] = { i: id, p: 'GEN', t: 'Test', g: [], x: namn.map(n => [n, '', '3 × 8', 'straight', '', '60 s', '', 0, 3, ['8', '8', '8']]) });
    const forst = (id, n) => { sheetCtx = { t: 'w', id }; swapS = { shown: n, back: { t: 'w', id }, q: '', grp: null, show: 12 }; const L = [...swapListHTML().matchAll(/data-swpick="([^"]*)"/g)].map(m => m[1]); return L };
    S.settings.equip = 'gym'; S.settings.avoid = [];
    Object.entries(SWAP_FIRST).forEach(([a, c], i) => {
      ok(N.has(a) && N.has(c) && a !== c, `förstaval finns i banken: ${a} → ${c}`);
      pass('s' + i, [a]); const L = forst('s' + i, a); ok(L[0] === c && L.filter(n => n === c).length === 1, `${c} visas först och bara en gång för ${a}`) });
    pass('u1', ['Bänkpress', 'Hantelpress på bänk']); ok(!forst('u1', 'Bänkpress').includes('Hantelpress på bänk'), 'förstavalet visas inte om det redan är i passet');
    pass('u2', ['Bänkpress']); S.settings.avoid = ['Hantelpress på bänk']; ok(!forst('u2', 'Bänkpress').includes('Hantelpress på bänk'), 'förstavalet visas inte om det är bortvalt'); S.settings.avoid = [];
    const B = Object.keys(BORTTAGNA); ok(!EXDB.some(e => B.includes(e.n.toLowerCase())), 'borttagna övningar finns inte i banken');
    ['gym', 'hantlar', 'kropp'].forEach(q => { S.settings.equip = q; const w = pass('b' + q, ['Rodd med handduk i dörr', 'Y-T-W-lyft liggande', 'Jefferson curl, lätt vikt', 'Planka']), x = AW(w).x.map(e => e[0]);
      ok(x.length === 4 && x[3] === 'Planka' && x.every(n => N.has(n)), `borttagna byts ut i sparade pass (${q})`); ok(w.x[0][0] === 'Rodd med handduk i dörr', `sparad data är orörd (${q})`) });
    S.settings.equip = 'kropp'; S.settings.minutes = 45;
    /* Armar har för få övningar utan redskap sedan tidigare och räknas inte här. */
    Object.keys(TEMPLATES).filter(f => f !== 'Armar').forEach(f => ok(genWorkout(f).x.length >= 3, `pass utan redskap har minst tre övningar: ${f}`));
    const alla = [...EXDB.map(e => exAnimKey(e.n)), ...MOVES.map(mvAnim), ...MOBILITY.flatMap(m => m.items.map(i => exAnimKey(i[0])))].filter(Boolean);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    [...new Set(alla)].forEach(k => { let fel = !ANIMS[k]; if (!fel) [0, .25, .5, .75, 1].forEach(t => { drawFigure(svg, k, t); if (!svg.innerHTML || /NaN|undefined/.test(svg.innerHTML)) fel = true }); ok(!fel, `animationen ${k} ritas`) });
    [...EXDB.map(e => e.n), ...MOBILITY.flatMap(m => m.items.map(i => i[0]))].forEach(n => { if (!exAnimKey(n)) ok(false, `figur saknas: ${n}`) });
    ['T Bar Row', 'T-Bar Row', 'TBar Row'].forEach(n => ok(exAnimKey(n) === 'tbar' && howTo(n) === HOWTO['T-bar-rodd'], `${n} får T-bar-figur och T-bar-text`));
    ['Straight Bar Row', 'Flat Bar Row'].forEach(n => ok(exAnimKey(n) !== 'tbar', `${n} räknas inte som T-bar`));
    /* Vanliga engelska namnvarianter i egna program ska få rätt figur, eller ingen alls hellre än fel. */
    Object.entries({ 'Seated Hammer Curl': 'seatcurl', 'Seated Dumbbell Curl': 'seatcurl', 'Seated Cable Curl': 'cablecurl', 'Seated Barbell Curl': 'curlbar', 'Seated Concentration Curl': 'conccurl', 'Standing Hammer Curl': 'curl', 'Seated Leg Curl': 'seatedcurl', 'Seated Hamstring Curl': 'seatedcurl', 'Sittande lårcurl': 'seatedcurl', 'Lying Leg Curl': 'legcurl',
      'Seated Dumbbell Press': 'dbohp', 'Seated DB Press': 'dbohp', 'Flat Dumbbell Press': 'dbbench', 'Push Press': 'ohp', 'Smith Machine Shoulder Press': 'ohp', 'Smith Machine Bench Press': 'bench', 'Incline Smith Machine Press': 'inclbench', 'Hammer Strength Chest Press': 'chestpress', 'Hammer Strength Row': 'machrow', 'Smith Machine Row': 'barrow', 'Landmine Row': 'tbar', 'Seal Row': 'chestrow',
      'Dumbbell Romanian Deadlift': 'hinge', 'BB Romanian Deadlift': 'rdlbar', 'Split Squat': 'lunge', 'Bent Over Lateral Raise': 'revfly', 'Dumbbell Tricep Extension': 'overhead', 'Seated Leg Extension': 'legext', 'Hip Abduction Machine': 'abductor', 'Hanging Leg Raise': 'legraise', 'Lying Leg Raise': null, 'Side Bend': null, 'Renegade Row': null })
      .forEach(([n, k]) => ok(exAnimKey(n) === k, `${n} ska ge ${k}, fick ${exAnimKey(n)}`));
    ok(/Armbågarna stilla/.test(howTo('Seated Hammer Curl')), 'sittande hammercurl får curltexten');
    EXDB.forEach(e => { if (!howTo(e.n)) ok(false, `text saknas: ${e.n}`) });
    return out });
  R.push([!errs.length, 'inga JS-fel ' + errs.join(' | ')]);
  const fel = R.filter(r => !r[0]); fel.forEach(r => console.log('FEL', r[1]));
  console.log(fel.length ? `${fel.length} FEL av ${R.length}` : `ALLA OK (${R.length} kontroller)`);
  await b.close(); process.exit(fel.length ? 1 : 0);
})();
