// Tester för Plan → Schema: veckan dag för dag, nästa vecka och ett kort per vald träningsform. All data är påhittad.
// Kör: python src/build.py && node tests/oversikt.test.js   (SKARM=mapp sparar skärmbilder)
const { chromium } = require('playwright');
const { serve, makeOpen } = require('./ai-harness.js');
const BASE = { onb: { preset: true }, strength: 3, cardio: 2, stepGoal: 8000, moveGoal: 6, theme: 'auto', sound: false, mode: 'gen', level: 2, equip: 'gym', minutes: 45, aiOffer: 'nej', goals: ['styrka'], goal: 'styrka', vardag: 'av', runLevel: '10k', runPref: 'band', v10: 12, issues: [] };
const out = [], ok = (c, m) => out.push([!!c, m]);
const p2 = n => String(n).padStart(2, '0'), dk = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const dag = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return d };
const x = n => [n, '', '3 × 10', 'straight', '', '90 s', '', 0, 3, ['10', '10', '10']];
const sty = (d, kg) => ({ type: 'styrka', date: dk(dag(d)), ts: +dag(d), wid: 'gen-' + d, title: 'Ben', g: ['Ben'], min: 50, vol: kg * 30, ex: [{ n: 'Knäböj', sets: [[kg, 10], [kg, 10], [kg, 10]].map(s => s.map(String)), t: ['10', '10', '10'] }], wobj: { i: 'gen-' + d, p: 'GEN', t: 'Ben', focus: 'Ben', g: ['Ben'], theme: 'raka', x: [x('Knäböj')] } });
const lop = (d, km) => ({ type: 'löpning', date: dk(dag(d)), ts: +dag(d), rid: 'm-l-40', title: 'Långpass 40 min', min: 40, km, avg: 9, rpe: 5 });
const mob = d => ({ type: 'rörlighet', date: dk(dag(d)), ts: +dag(d), title: 'Höfter', min: 8 });
const LOG = [sty(45, 50), lop(40, 6), sty(20, 60), lop(18, 6.5), mob(17), sty(13, 65), lop(10, 7), mob(9), sty(6, 70), lop(4, 7), mob(3)];
const LIB = { v: 1, programs: [{ k: 'DP', n: 'Testprogram' }], workouts: [1, 2].flatMap(s => [1, 2].flatMap(wk => [1, 2, 3].map(d => ({ i: `d${s}${wk}${d}`, p: 'DP', s, wk, d, t: ['Ben', 'Bröst', 'Rygg'][d - 1], g: [['Ben', 'Bröst', 'Rygg'][d - 1]], x: [x('Knäböj'), x('Benpress'), x('Marklyft')] })))) };

(async () => {
  const srv = await serve(), browser = await chromium.launch(), open = makeOpen(browser, `http://localhost:${srv.address().port}/`);
  const start = async (settings, log = LOG, o = {}) => { const r = await open({ settings: { ...BASE, ...settings }, ...o });
    await r.page.evaluate(L => { S.log = L; go('bibliotek') }, log.slice().sort((a, b) => a.ts - b.ts)); await r.page.waitForTimeout(150); return r };
  const bild = async (p, n) => { if (!process.env.SKARM) return; const h = await p.evaluate(() => document.querySelector('#view').scrollHeight + 120); await p.setViewportSize({ width: 390, height: h }); await p.waitForTimeout(150);
    await p.screenshot({ path: `${process.env.SKARM}/${n}.png` }); await p.setViewportSize({ width: 390, height: 844 }) };
  const kort = p => p.$$eval('[data-form]', A => A.map(a => a.dataset.form).join(''));
  const hel = async (p, n) => { const t = await p.textContent('#view'); ok(!/undefined|NaN|null|Sidan kunde inte visas|Infinity/.test(t), n + ': inga trasiga texter'); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), n + ': ryms på bredden'); return t };

  await Promise.all([
    (async () => { for (const scheme of ['light', 'dark']) { // Eget program, löpmål och rörlighet
      const n = 'program ' + scheme, { page: p, errs } = await start({ mode: 'program', runGoal: 'fart', runPlan: { start: dk(dag(28)), l0: 35 } }, LOG, { lib: LIB, scheme });
      const t = await hel(p, n); ok(await kort(p) === 'srm', n + ': styrka, löpning och rörlighet');
      ok(await p.locator('.wrow').count() === 7 && await p.locator('.pg').count() === 7, n + ': två veckor'); ok(/Split 1 av 2/.test(t) && /vecka \d av 4/.test(t), n + ': båda planerna syns'); ok(/Programmen/.test(t), n + ': programmet finns kvar'); ok(await p.locator('[data-form="s"] [data-av]').count() === 0 && await p.locator('[data-av]').count() === 2, n + ': namnet står vid löpning och rörlighet, inte vid inläst program'); ok(await p.locator('[data-inlast]').count() === 1, n + ': inläst program är utmärkt'); await bild(p, n.replace(' ', '-'));
      const C = await p.evaluate(() => comingPass().map(c => ({ o: c.o, t: c.t, namn: c.namn }))); ok(C.filter(c => c.t === 'r').every(c => c.namn !== 'Löppass'), n + ': löppassen kommer ur planen');
      ok(await p.evaluate(() => { const c = comingPass(); return c.every(y => y.t === plannedFor(addDays(new Date(), y.o))) && c.filter(y => y.t === 's').every((y, i) => y.p.i === progQueue(i + 1)[i].i) }), n + ': samma pass som i schemat');
      ok(await p.evaluate(() => { const H = {}; comingPass().filter(c => c.t === 'r').forEach(c => { const k = dkey(monday(addDays(new Date(), c.o))); if (c.p.cat === 1 || c.p.tempo) H[k] = (H[k] || 0) + 1 }); return Object.values(H).every(v => v <= 1) }), n + ': högst ett hårt löppass i veckan');
      ok(!errs.length, n + ': inga JS-fel ' + errs.join('|')) } })(),
    (async () => { // Knapparna leder rätt
      const { page: p, errs } = await start({ runGoal: 'langre' }); await hel(p, 'gen'); await bild(p, 'gen'); ok(await p.locator('[data-av]').count() === 3 && await p.locator('[data-inlast]').count() === 0, 'appens pass: namnet står på alla tre korten');
      ok(await p.evaluate(() => { const w = genCurrent(); return egetPass(w) && !egetPass({ ...w, ai: { kalla: 'schema' } }) }), 'AI-byggda pass får inte namnet');
      await p.click('[data-form="s"] [data-open]'); await p.waitForTimeout(150); ok(await p.locator('#sheet.open').count(), 'Visa passet öppnar styrkepasset'); await p.evaluate(() => closeSheet());
      await p.click('[data-form="r"] [data-peek]'); await p.waitForTimeout(150); ok(await p.evaluate(() => tab === 'idag' && plannedFor(addDays(new Date(), dayOff)) === 'r'), 'Visa löppasset öppnar rätt dag');
      await p.evaluate(() => { dayOff = 0; go('bibliotek') }); await p.click('.wrow:last-child'); await p.waitForTimeout(150); ok(await p.locator('#sheet.open [data-dayset]').count() === 4, 'en dag i Schema går att ändra'); if (await p.locator('#sheet [data-peek]').count()) { const o = await p.getAttribute('#sheet [data-peek]', 'data-peek'); await p.click('#sheet [data-peek]'); await p.waitForTimeout(150); ok(await p.evaluate(o => tab === 'idag' && dayOff === +o && !document.querySelector('#sheet.open'), o), 'dagens innehåll går att öppna från Schema') } await p.evaluate(() => { dayOff = 0; go('vecka') }); await p.click('[aria-labelledby="h-nasta"] [data-weekoff]'); ok(/Nästa vecka/.test(await p.textContent('.weekhead')), 'Nästa vecka öppnas'); await p.click('.tab[data-tab="vecka"]'); ok(await p.evaluate(() => weekOff === 0 && passTab === 'plan'), 'Plan i menyn går tillbaka till den här veckan'); await p.click('[data-ptab="find"]'); ok(/Bygg ett eget pass/.test(await p.textContent('#view')), 'Hitta pass ligger under Plan'); await p.click('.tab[data-tab="vecka"]');
      await p.evaluate(() => go('bibliotek')); await p.click('[data-gojagsec="r"]'); await p.waitForTimeout(200); ok(await p.evaluate(() => tab === 'jag' && jagSida === 'r' && !!document.querySelector('[data-sec="r"]')), 'Ändra upplägg öppnar löpningen under Inställningar');
      await p.evaluate(() => go('bibliotek')); await p.click('[data-form="r"] [data-runstart]'); await p.waitForTimeout(200); ok(await p.evaluate(() => !!runState), 'Starta löppass'); ok(!errs.length, 'knappar: inga JS-fel ' + errs.join('|')) })(),
    (async () => { // Bara det man valt syns
      for (const [n, st, v] of [['bara styrka', { cardio: 0 }, 'sm'], ['bara löpning', { strength: 0 }, 'rm'], ['ingen rörlighet', { strength: 5, cardio: 2 }, 'sr'], ['nybörjare', { strength: 0, runLevel: 'nyb' }, 'rm'], ['samma pass', { upplagg: 'fast' }, 'srm'], ['bara vardag', { strength: 0, cardio: 0, vardag: 'full' }, 'm']]) {
        const { page: p, errs } = await start(st, n === 'nybörjare' || n === 'samma pass' ? [] : LOG); await hel(p, n); ok(await kort(p) === v, `${n}: rätt kort (${await kort(p)})`); if (n === 'nybörjare') await bild(p, 'nyb'); ok(!errs.length, n + ': inga JS-fel ' + errs.join('|')); await p.context().close() } })(),
    (async () => { // Gjord dag: rutan fylls och nästa pass flyttas fram
      const { page: p } = await start({}); await p.evaluate(() => { /* en dag med pass, oavsett veckodag */ if (!['s', 'r'].includes(plannedFor(new Date()))) setPlan(today(), 's'); const t = plannedFor(new Date()); addLog({ type: { s: 'styrka', r: 'löpning', m: 'rörlighet' }[t], date: today(), title: 'Test', min: 30, km: 5, ex: [] }); go('bibliotek') });
      ok(/Klar/.test(await p.textContent('.wrow.today')), 'dagens rad blir klar'); ok(await p.evaluate(() => comingPass()[0].o >= 1), 'listan börjar imorgon'); await hel(p, 'gjord dag') })(),
    (async () => { // Mitt i veckan (torsdag): gjorda dagar bakåt, två pass samma dag, tom dag utan påpekande
      const { page: p, errs } = await start({ runGoal: 'fart' }, []); const tors = dag(0); tors.setDate(tors.getDate() - (tors.getDay() + 6) % 7 + 10); await p.clock.setFixedTime(tors);
      const pa = (l, n) => { const d = new Date(tors); d.setDate(d.getDate() - n); return { ...l, date: dk(d), ts: +d + (l.type === 'styrka' ? 1 : 0) } };
      await p.evaluate(L => { S.log = L; S.settings.seq = { pos: 3, res: L[L.length - 1].date, doneType: 'r', at: L[0].date }; S.settings.runPlan = { start: L[0].date, l0: 35 }; go('bibliotek') }, [pa(sty(0, 60), 10), pa(lop(0, 6), 8), pa(sty(0, 65), 3), pa(lop(0, 7), 3), pa(mob(0), 1)]);
      await p.waitForTimeout(150); await hel(p, 'torsdag'); await bild(p, 'torsdag');
      const R = await p.$$eval('.wrow', A => A.map(a => a.innerText.replace(/\s+/g, ' ')));
      ok(/Styrka Löpning .* \+ .*Klar/.test(R[0]) && /Inget loggat/.test(R[1]) && /Rörlighet Rörlighet/.test(R[2]) && /Idag/.test(R[3]), 'torsdag: rutorna visar det som gjorts ' + R.join(' ; '));
      const C = await p.evaluate(() => comingPass().filter(c => c.t === 'r').map(c => c.namn)); ok(new Set(C.slice(0, 2)).size === 2, 'torsdag: löppassen upprepas inte ' + C); ok(!errs.length, 'torsdag: inga JS-fel ' + errs.join('|')) })(),
  ]);
  await browser.close(); srv.close();
  const fel = out.filter(r => !r[0]); fel.forEach(r => console.log('FEL ' + r[1])); console.log(`${out.length - fel.length} av ${out.length} godkända`); process.exit(fel.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
