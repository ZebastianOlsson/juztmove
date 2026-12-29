// Tester för löpmål och växande plan, testpass och passvalet utan mål. All data är påhittad.
// Kör: python src/build.py && node tests/lopmal.test.js   (SKARM=mapp sparar skärmbilder, LOGG=1 skriver ut planerna)
const { chromium } = require('playwright');
const { serve, makeOpen } = require('./ai-harness.js');
const BASE = { onb: { preset: true }, strength: 0, cardio: 2, stepGoal: 8000, moveGoal: 6, theme: 'auto', sound: false, mode: 'gen', level: 2, equip: 'gym', minutes: 60, aiOffer: 'nej', goals: ['kondition'], goal: 'kondition', vardag: 'lite', runLevel: '10k', runPref: 'band', v10: 12, issues: [], runStyle: 'intervaller' };
const out = [], ok = (c, m) => out.push([!!c, m]);

(async () => {
  const srv = await serve(), browser = await chromium.launch(), open = makeOpen(browser, `http://localhost:${srv.address().port}/`);
  const bild = async (page, n) => { if (process.env.SKARM) await page.screenshot({ path: `${process.env.SKARM}/${n}.png` }) };
  /* Kör n veckor med appens egna funktioner och en flyttad klocka. */
  const sim = (page, o) => page.evaluate(o => {
    const RD = Date, t0 = new RD(2027, 0, 4, 10).getTime(); let now = t0;
    window.Date = class extends RD { constructor(...a) { a.length ? super(...a) : super(now) } static now() { return now } };
    const ut = [];
    try {
      S.log = o.log || []; Object.assign(S.settings, { runGoal: '', runPlan: null, runSkips: [], runEase: 0, runLastInc: 0, comebackUntil: null }, o.st);
      if (o.goal) setRunGoal(o.goal);
      for (let w = 0; w < o.veckor; w++) { if ((o.hoppa || []).includes(w)) continue;
        for (const d of o.dagar || [0, 3]) { now = t0 + (w * 7 + d) * 864e5;
          const r = rankRuns()[0], L = runLongest().km, km = Math.round(planDistance(r) * 100) / 100, rpe = o.rpe && o.rpe[r.id] || rpeTarget(r), test = r.test;
          ut.push({ w, id: r.id, min: r.min, km, kvot: L ? km / L : 0, long: !!r.long, hard: r.cat === 1, t: r.t });
          S.log.push({ type: 'löpning', date: today(), ts: now, rid: r.id, title: r.t, min: r.min, km, rpe: test ? 7 : rpe });
          if (!test) adaptRun(r, rpe, []); needEasy().twoHard && (S.settings.runEase = 0) } }
      return ut } finally { window.Date = RD }
  }, o);
  const visa = (n, L) => { if (process.env.LOGG) console.log('\n' + n + '\n' + L.map(x => `v${x.w + 1} ${x.t} (${x.min} min, ${x.km} km)`).join('\n')) };
  const { page, errs } = await open({ settings: BASE });

  // Utan mål: de tre rättade felen
  let L = await sim(page, { veckor: 9, st: { runPref: 'ute' } }); visa('ute utan mål', L);
  ok(new Set(L.map(x => x.id)).size >= 2 && L.some(x => x.id === 'r-tempo') && L.some(x => x.id === 'r-lugn'), 'ute: passen varierar');
  ok(L.filter(x => x.id === 'r-lang').every(x => x.kvot <= 1.103), 'ute: långpasset kommer bara när det inte är ett för stort hopp');
  L = await sim(page, { veckor: 9, st: { runPref: 'band' } }); visa('band utan mål', L);
  ok(L.every((x, i) => i % 2 === 0 || !x.hard), 'band: pass 2 blir aldrig ett intervallpass');
  let v = await page.evaluate(() => { const st = S.settings, ut = {}; const kor = (id, rpe) => { st.v10 = 12; st.runLastInc = 0; adaptRun(runById(id), rpe, []); return st.v10 };
    ut.latt = kor('r-fartlek', 4); ut.lugn = kor('m-e-30', 2); ut.hard = kor('r-6x3', 5); ut.tung = kor('r-6x3', 9); ut.lang = kor('m-l-60', 8); return ut });
  ok(v.latt === 12 && v.lugn === 12 && v.lang === 12, 'lugna pass höjer eller sänker inte farten på allt'); ok(v.hard === 12.5 && v.tung === 11.5, 'hårda pass styr farten som förut');

  // Planerna
  for (const lvl of ['10k', '5k']) for (const g of ['fart', 'langre']) for (const dagar of [[0, 3], [0, 2, 4], [1]]) {
    const n = `${lvl} ${g} ${dagar.length} pass`, st = { runLevel: lvl, v10: lvl === '5k' ? 10.5 : 12, cardio: dagar.length };
    L = await sim(page, { goal: g, veckor: 13, dagar, st }); if (dagar.length === 2) visa(n, L);
    ok(L.every(x => !x.long || !x.kvot || x.kvot <= 1.103), n + ': långpasset ökar högst 10 %');
    ok(L.every(x => x.min <= (x.long ? 120 : 60)), n + ': rimlig längd');
    for (let w = 0; w < 13; w++) ok(L.filter(x => x.w === w && (x.hard || /^m-t/.test(x.id))).length <= 1, `${n}: högst ett hårt pass vecka ${w + 1}`);
    const lp = L.filter(x => x.long); if (lp.length > 8) { ok(lp[lp.length - 1].min > lp[0].min, n + ': långpasset växer'); ok(lp[3].min < lp[2].min, n + ': fjärde veckan är lättare') }
    if (!(g === 'langre' && dagar.length === 1)) ok(L.filter(x => x.id === 'm-test').length === 1 && L.find(x => x.id === 'm-test').w === 8, n + ': testpass i vecka 9');
  }
  L = await sim(page, { goal: 'behall', veckor: 9 }); visa('behålla', L);
  ok(Math.max(...L.map(x => x.min)) <= 45 && !L.some(x => x.id === 'm-test') && new Set(L.map(x => x.id)).size >= 4, 'behålla: varierar utan att växa');
  L = await sim(page, { goal: 'langre', veckor: 8, hoppa: [3, 4] }); visa('uppehåll två veckor', L);
  ok(L.filter(x => x.long).every(x => !x.kvot || x.kvot <= 1.103), 'uppehåll: planen hoppar inte fram');
  L = await sim(page, { goal: 'fart', veckor: 2, st: { runLevel: 'nyb', runStep: 0 } }); ok(L.every(x => /^r-n/.test(x.id)), 'nybörjare: gång och jogg som förut');
  await sim(page, { goal: '', veckor: 0, st: { runLevel: '10k' } });

  // Pass som byggs av sitt id
  v = await page.evaluate(() => { const V = 12; S.settings.v10 = V; const r = runById('m-i-6x3'); return { same: runById('m-i-6x3') === r, bad: ['m-i-0x3', 'm-l-9', 'm-x', 'm-i-99x3', '', null].map(runById).every(x => x === null),
    sk: runById('m-i-6x3~sk').gentle, sum: r.seg.reduce((a, x) => a + x[0], 0), kmh: segPlan(r, r.seg[1], 1).kmh, tv: runTestV(3 * V * 0 + runTestF(V) * V / 3) } });
  ok(v.same && v.bad && v.sk && v.sum === 40.5 && v.kmh === 12, 'passen byggs av sitt id'); ok(Math.abs(v.tv - 12) < 0.01, 'testfarten och testresultatet är varandras omvändning');
  ok(!errs.length, 'inga JS-fel: ' + errs.join('|'));

  // Gränssnitt: befintlig användare utan nya fält, val på Idag, start av pass, testpass
  for (const scheme of ['light', 'dark']) {
    const wp = Array(7).fill('r'), { page: p, errs: e } = await open({ settings: { ...BASE, cardio: 4, weekPlan: wp }, scheme });
    await p.evaluate(() => { S.log = []; render() }); await p.waitForTimeout(200);
    ok(await p.locator('[data-rungoal]').count() === 4, scheme + ': frågan om löpmål visas'); await p.locator('[data-rungoal="fart"]').scrollIntoViewIfNeeded(); await bild(p, scheme + '-fraga');
    ok(await p.evaluate(() => S.settings.runGoal === undefined), scheme + ': inget sätts utan val');
    await p.click('[data-rungoal="fart"]'); await p.waitForTimeout(200);
    ok(await p.evaluate(() => S.settings.runGoal === 'fart' && !!S.settings.runPlan.start && S.settings.runStyle === 'intervaller'), scheme + ': målet sparas i nya fält');
    ok(/6 × 3 min/.test(await p.textContent('#h-run')), scheme + ': dagens pass kommer ur planen');
    await p.locator('details:has-text("vecka 1 av 4") summary').first().click(); await p.locator('#h-run').scrollIntoViewIfNeeded(); await bild(p, scheme + '-plan');
    const t = await p.textContent('.card.hero'); ok(/Vecka 4 · lättare/.test(t) && !/undefined|NaN|null/.test(t), scheme + ': översikten är hel');
    await p.click('[data-dayedit]'); await p.click('.flerval summary'); await p.click('[data-nextrun]'); await p.waitForTimeout(100); ok(!/6 × 3 min/.test(await p.textContent('#h-run')), scheme + ': annat förslag fungerar');
    await p.evaluate(() => { go('jag') }); await p.waitForTimeout(150); await p.click('details[data-sec="g"] summary'); await p.waitForTimeout(150);
    ok(await p.locator('[data-set="runGoal"][aria-pressed="true"]').textContent() === 'Bli snabbare på 5 eller 10 km' && await p.locator('[data-set="runStyle"]').count() === 0, scheme + ': målet syns under Jag'); await p.locator('[data-set="runGoal"]').first().scrollIntoViewIfNeeded(); await bild(p, scheme + '-jag');
    if (scheme === 'light') {
      await p.click('[data-set="runGoal"][data-val=""]'); await p.waitForTimeout(100); ok(await p.locator('[data-set="runStyle"]').count() === 2, 'inget mål: valet Helst kommer tillbaka');
      await p.click('[data-set="runGoal"][data-val="langre"]'); await p.waitForTimeout(100); ok(await p.evaluate(() => rankRuns()[0].long === true), 'orka längre börjar med långpasset');
      await p.evaluate(() => { startRun('m-i-6x3'); }); await p.click('[data-runplay]'); await p.evaluate(() => { runState.startedAt -= 700e3; runSave(); runSync(true) }); await bild(p, 'timer');
      await p.reload(); await p.waitForTimeout(700); ok(await p.evaluate(() => runState && runState.rid === 'm-i-6x3'), 'ett pågående pass ur planen överlever omladdning');
      await p.evaluate(() => { runState = null; runSave(); closeSheet(); S.settings.v10 = 12; showRunLog('m-test', 35) }); await p.waitForTimeout(150); await p.click('[data-rpe="9"]'); await p.fill('#runTest', '4,4'); await bild(p, 'testpass');
      await p.click('[data-saverun]'); await p.waitForTimeout(200);
      const q = await p.evaluate(() => ({ v: S.settings.v10, l: S.log[S.log.length - 1], t: document.querySelector('#sheet').innerText })); await bild(p, 'testresultat');
      ok(Math.abs(q.v - 12.57) < 0.02 && q.l.test.km === 4.4 && /Beräknad 10 km-tid: 47:4/.test(q.t), 'testpasset räknar om löpfarten ' + q.v);
      await p.evaluate(() => { closeSheet(); go('framsteg') }); await p.waitForTimeout(200); ok(/Löpning/.test(await p.textContent('#view')) , 'Framsteg går att visa');
      await p.evaluate(() => { go('vecka') }); await p.waitForTimeout(200);
    }
    ok(!e.length, scheme + ': inga JS-fel ' + e.join('|'));
  }
  // Kom igång
  { const { page: p, errs: e } = await open({ settings: BASE }); await p.evaluate(() => { OB = { i: OB_STEPS.indexOf('run'), a: { ...obDefaults(), delar: ['s', 'r'], cardio: 2 } }; renderOB() }); await p.waitForTimeout(150);
    ok(await p.locator('[data-ob="runGoal"]').count() === 3, 'Kom igång: löpmål går att välja'); await p.click('[data-obmer="run"] summary'); await p.click('[data-ob="runGoal"][data-val="langre"]'); await p.locator('[data-ob="runGoal"]').first().scrollIntoViewIfNeeded(); await bild(p, 'komigang');
    await p.evaluate(() => { OB.a.plan = weekTemplate(1, 2, true); obSave() }); ok(await p.evaluate(() => S.settings.runGoal === 'langre' && !!S.settings.runPlan), 'Kom igång: målet sparas'); ok(!e.length, 'Kom igång: inga JS-fel ' + e.join('|')) }

  await browser.close(); srv.close();
  const fel = out.filter(x => !x[0]); fel.forEach(x => console.log('FEL  ' + x[1])); console.log(`${out.length - fel.length} av ${out.length} godkända`); process.exit(fel.length ? 1 : 0);
})();
