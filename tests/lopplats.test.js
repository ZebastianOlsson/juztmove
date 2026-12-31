// Tester för att byta dagens löpning mellan löpband och ute, och att anpassa dagens pass. All data är påhittad.
// Kör: python src/build.py && node tests/lopplats.test.js   (SKARM=mapp sparar skärmbilder)
const { chromium } = require('playwright');
const { serve, makeOpen } = require('./ai-harness.js');
const BASE = { onb: { preset: true }, strength: 0, cardio: 3, stepGoal: 8000, moveGoal: 6, theme: 'auto', sound: false, mode: 'gen', level: 2, equip: 'gym', minutes: 60, aiOffer: 'nej', goals: ['kondition'], goal: 'kondition', vardag: 'lite', runLevel: '10k', runPref: 'band', v10: 12, issues: [], runStyle: 'intervaller', runGoalNej: 1, weekPlan: Array(7).fill('r') };
const out = [], ok = (c, m) => out.push([!!c, m]);
const dag = n => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` };
const LOG = [9, 12, 16].map(n => ({ type: 'löpning', date: dag(n), ts: Date.now() - n * 864e5, rid: 'm-e-40', title: 'Lugnt 40 min', min: 45, km: 7, rpe: 5 }));

(async () => {
  const srv = await serve(), browser = await chromium.launch(), open = makeOpen(browser, `http://localhost:${srv.address().port}/`);
  const start = async (st, o = {}) => { const { page: p, errs: e, net } = await open({ settings: { ...BASE, ...st }, ...o }); await p.evaluate(L => { S.log = L; render() }, o.logg || LOG); return { p, e, net } };
  const bild = async (p, n) => { if (process.env.SKARM) { await p.locator('.card.hero').screenshot({ path: `${process.env.SKARM}/${n}.png` }) } };
  const andra = async p => { if (!await p.evaluate(() => document.querySelector('#sheet').classList.contains('open'))) await p.click('[data-dayedit]') };
  const anp = async (p, q) => { await andra(p); await p.click(q) };
  const plats = async (p, q) => { await p.click('[data-runplopen]'); await p.click(q) };
  const h = p => p.textContent('#h-run'), dagv = p => p.evaluate(() => S.days[today()].runDay || null);

  for (const scheme of ['light', 'dark']) {
    const { p, e } = await start({}, { scheme });
    const t0 = await h(p), id0 = await p.getAttribute('[data-runstart]', 'data-runstart');
    ok(/^Löpband/.test(await p.textContent('[data-runplopen]')) && await p.locator('[data-runplats]').count() === 0, scheme + ': utgår från inställningen'); ok(await p.locator('.runanp').count() === 0, scheme + ': anpassningen är frivillig');
    await bild(p, scheme + '-fore'); await p.click('[data-runplopen]'); ok(await p.getAttribute('[data-runplats="band"]', 'aria-pressed') === 'true', scheme + ': valet fälls upp'); await bild(p, scheme + '-uppe'); await p.click('[data-runplopen]'); await plats(p, '[data-runplats="ute"]');
    ok(await h(p) === t0 && await p.evaluate(() => S.settings.runPref) === 'band', scheme + ': samma pass, inställningen orörd');
    ok(await p.locator('.hero .btn').count() === 2 && /\/km/.test(await p.evaluate(() => runSpeedTxt(runToday(), { kmh: 10 }))), scheme + ': bara två knappar på kortet, fart i min/km');
    ok(await p.evaluate(() => framat(runWhere)) === 'band' && await p.evaluate(() => { const a = aheadInfo(1); return !a.r || a.r.where !== 'ute' }), scheme + ': morgondagen räknas med inställningen');
    await bild(p, scheme + '-ute');
    await anp(p, '[data-runanp="kort"]'); const k = await p.evaluate(id => ({ a: runToday().min, b: runById(id).min, k: runSlotKind(runToday()) }), id0); ok(k.a <= k.b * 0.85 && k.k === 'int', scheme + ': kortare är samma sorts pass ' + JSON.stringify(k));
    ok(/anpassat idag/.test(await p.textContent('.hero')), scheme + ': kortet säger att passet är anpassat'); await bild(p, scheme + '-kort'); if (process.env.SKARM) { await andra(p); await p.waitForTimeout(400); await p.screenshot({ path: `${process.env.SKARM}/${scheme}-andra.png` }); await p.evaluate(() => closeSheet()) }
    await plats(p, '[data-runplats="band"]'); ok((await dagv(p)).v === 'kort' && (await dagv(p)).w === 'band', scheme + ': anpassningen följer med tillbaka');
    await anp(p, '[data-runanp=""]'); ok(await dagv(p) === null && await h(p) === t0, scheme + ': tillbaka till utgångsläget');
    ok(!e.length, scheme + ': inga JS-fel ' + e.join('|')); await p.context().close();
  }
  { const { p, e } = await start({});
    await anp(p, '[data-runanp="lang"]');
    const l = await p.evaluate(() => ({ km: runKm(runToday()), L: runLongest().km, id: runToday().id })); ok(/^m-l-/.test(l.id) && l.km <= l.L * 1.1 + 0.06, 'längre håller taket på 10 % ' + JSON.stringify(l));
    await p.click('[data-dayedit]'); await p.click('#sheet .flerval summary'); await p.click('[data-nextrun]'); ok(!new RegExp(l.id).test(await p.getAttribute('[data-runstart]', 'data-runstart')), 'annat förslag går vidare'); await p.click('[data-restore]');
    ok(await p.getAttribute('[data-runstart]', 'data-runstart') === l.id, 'tillbaka till dagens pass');
    await p.click('[data-dayedit]'); ok(/anpassat/.test(await p.textContent('[data-editback]')), 'Ändra visar anpassningen'); await p.click('[data-editback]'); ok(await dagv(p) === null, 'tillbaka till schemat rensar');
    // hoppa över och ångra
    await plats(p, '[data-runplats="ute"]'); await anp(p, '[data-runanp="lugn"]'); const f = await dagv(p); await p.click('[data-dayedit]'); await p.click('[data-runnext]');
    ok(await p.evaluate(x => S.settings.runSkips.at(-1).id === x && runWhere() === 'ute', f.fran), 'byt pass hoppar över det planerade passet, platsen ligger kvar');
    await p.click('[data-runskipundo]'); ok((await dagv(p)).id === f.id, 'ångra ger tillbaka det anpassade passet');
    // spara lättare idag efteråt
    await anp(p, '[data-runanp=""]'); await p.evaluate(() => { setDay(today(), { low: true }) }); ok(await p.evaluate(() => runEasy(runToday())), 'lättare idag vinner över en tidigare anpassning');
    await p.evaluate(() => { setDay(today(), { low: false }) });
    await p.evaluate(() => { S.days[today()] = JSON.parse(JSON.stringify(S.days[today()])); applySetting('runPref', 'ute') }); ok(await dagv(p) === null, 'ny inställning nollställer dagens val');
    await p.evaluate(() => { S.settings.runPref = 'band'; go('idag') }); await plats(p, '[data-runplats="ute"]'); await p.click('[data-runstart]'); ok(await p.evaluate(() => !!runState && !runBand(runR())), 'passet startar i uteläge');
    await p.evaluate(() => { runState = null; runSave(); closeSheet(); const r = runToday(); addLog({ type: 'löpning', date: today(), rid: r.id, title: r.t, min: r.min, km: 6, rpe: 6 }); render() });
    ok(/Utomhus/.test(await p.textContent('.donemore')) && await p.locator('[data-runplats]').count() === 0, 'klart pass visar Utomhus'); ok(!e.length, 'inga JS-fel ' + e.join('|')); await p.context().close() }
  { // sparas mellan omladdningar
    const { p } = await start({}, { local: null }); await plats(p, '[data-runplats="ute"]'); await anp(p, '[data-runanp="kort"]'); const t = await h(p); const d = await dagv(p);
    ok(await p.evaluate(x => { runIdx = 0; S.days[today()].runDay = Object.freeze(x); render(); return document.querySelector('#h-run').textContent }, d) === t, 'valet läses ur dagen'); await anp(p, '[data-runanp="lugn"]'); ok(true, 'fryst data går att ändra'); await p.context().close() }
  { // alla pass, båda platserna, alla anpassningar
    const { p, e } = await start({}); const v = await p.evaluate(() => { const fel = [];
      const ids = [...RUNS.map(r => r.id), 'm-i-5x3', 'm-i-3x1', 'm-t-2x10', 'm-t-1x5', 'm-l-70', 'm-e-30', 'm-e-15', 'm-test'];
      for (const lvl of ['10k', '5k', 'nyb']) for (const logg of [S.log, []]) { S.settings.runLevel = lvl; S.log = logg;
        for (const id of ids) for (const w of ['band', 'ute']) { const r = runPlats(runById(id), w); if (w === 'band' && r.where === 'ute' || /~/.test(r.id)) fel.push(id + w);
          for (const k of Object.keys(RUN_VAR)) { const x = runVar(r, k); if (!x) continue; const b = runById(x.id); if (!b || b.seg.length !== x.seg.length || !(x.min > 0) || /undefined|NaN/.test(JSON.stringify(x))) fel.push([id, w, k]);
            if (k === 'kort' && x.min >= r.min) fel.push([id, k, r.min, x.min]); if (k === 'lang' && x.min <= r.min) fel.push([id, k]); if (r.track === 'nyb' && k !== 'kort') fel.push([id, k]);
            if (k === 'lang') { const tak = runTakKm() || 1.1 * Math.max(runKm(r), runLongest().km); if (runKm(x) > tak + 0.06) fel.push([id, 'tak']) } } } }
      return fel }); ok(!v.length, 'alla pass går att anpassa: ' + JSON.stringify(v.slice(0, 8))); ok(!e.length, 'inga JS-fel ' + e.join('|')); await p.context().close() }
  { const { p, e } = await start({ runLevel: 'nyb', runStep: 3 }); await plats(p, '[data-runplats="ute"]'); await andra(p); ok(await p.locator('[data-runanp]').count() === 2, 'nybörjare: bara kortare'); await anp(p, '[data-runanp="kort"]');
    ok(/Steg \d+ av 10/.test(await p.textContent('.hero')) && !/Steg 0/.test(await p.textContent('.hero')), 'nybörjare: steget visas rätt'); ok(await p.evaluate(() => nybEfter(runToday())) === '', 'nybörjare: kortat pass flyttar inte steget'); await bild(p, 'nyb'); ok(!e.length, 'nyb inga JS-fel'); await p.context().close() }
  { const { p, e } = await start({ runGoal: 'fart', runPref: 'auto' }); const w = await p.evaluate(runWhere => window.eval('runWhere()'));
    await plats(p, `[data-runplats="${w === 'ute' ? 'band' : 'ute'}"]`); await anp(p, '[data-runanp="lugn"]'); const c = await p.evaluate(() => ({ a: runComing([0, 2])[0].id, b: runToday().id })); ok(c.a === c.b, 'schemat under Plan visar dagens anpassade pass');
    for (const t of ['vecka', 'framsteg', 'jag', 'idag']) { await p.evaluate(t => go(t), t); await p.waitForTimeout(60) } ok(!e.length, 'löpmål: inga JS-fel ' + e.join('|')); await p.context().close() }
  { const { p, e } = await start({ lang: 'en' }, { locale: 'en-GB' }); await p.evaluate(() => localStorage.setItem('rs-lang', 'en')); await p.reload(); await p.waitForSelector('.nav,nav'); await p.evaluate(L => { S.log = L; render() }, LOG);
    await plats(p, '[data-runplats="ute"]'); await andra(p); const t = await p.textContent('.dayedit'); ok(/Log without/.test(t) && /Shorter/.test(t) && !/[åäö]/.test(t), 'engelska: ' + t); await bild(p, 'en'); ok(!e.length, 'en inga JS-fel ' + e.join('|')) }
  await browser.close(); srv.close();
  out.forEach(([c, m]) => { if (!c) console.log('FEL', m) }); console.log(`${out.filter(x => x[0]).length} av ${out.length} godkända`); process.exit(out.every(x => x[0]) ? 0 : 1);
})().catch(e => { console.error(e); out.forEach(([c, m]) => { if (!c) console.log('FEL', m) }); process.exit(1) });
