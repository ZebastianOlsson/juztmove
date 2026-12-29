// Tester för "Det här har appen märkt": mönster ur loggen, förslag som godkänns, fasta byten och ångra. All data är påhittad.
// Kör: python src/build.py && node tests/larande.test.js   (SKARM=mapp sparar skärmbilder)
const { chromium } = require('playwright');
const { serve, makeOpen } = require('./ai-harness.js');
const BASE = { onb: { preset: true }, strength: 3, cardio: 1, stepGoal: 8000, moveGoal: 6, theme: 'auto', sound: false, mode: 'gen', level: 2, equip: 'gym', minutes: 45, aiOffer: 'nej', goals: ['styrka'], goal: 'styrka', vardag: 'lite' };
const out = [], ok = (c, m) => out.push([!!c, m]);
const p2 = n => String(n).padStart(2, '0'), dk = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const dag = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return d };
const A = 'Hantelpress', B = 'Bulgariska utfall', C = 'Benpress';
const set3 = [['50', '10'], ['50', '10'], ['50', '10']], t3 = ['10', '10', '10'];
const rad = n => [n, '', '3 × 10', 'straight', '', '90 s', '', 0, 3, ['10', '10', '10']];
const W = (i, namn) => ({ i, p: 'GEN', t: 'Ben', focus: 'Ben', g: ['Ben'], theme: 'raka', x: namn.map(rad) });
let nr = 0;
const pass = (d, ex, o = {}) => { nr++; return { type: 'styrka', date: dk(dag(d)), ts: dag(d).getTime() + nr, wid: 'gen-t' + nr, title: 'Ben', g: ['Ben'], min: 40, vol: 1000, ex: ex.map(e => typeof e === 'string' ? { n: e, sets: set3, t: t3 } : { sets: set3, t: t3, ...e }), wobj: W('gen-t' + nr, [A, 'Marklyft', C]), ...o } };
const bytt = d => pass(d, [A, 'Marklyft', { n: C, swapOf: B }]);

(async () => {
  const srv = await serve(), browser = await chromium.launch(), open = makeOpen(browser, `http://localhost:${srv.address().port}/`);
  const bild = async (page, n) => { if (process.env.SKARM) await page.screenshot({ path: `${process.env.SKARM}/${n}.png` }) };
  const start = async (log, settings = {}, o = {}) => { const r = await open({ settings: { ...BASE, ...settings }, ...o });
    await r.page.evaluate(L => { S.log = L; render() }, log.slice().sort((a, b) => a.ts - b.ts)); return r };
  const M = page => page.evaluate(() => larMonster().map(m => ({ id: m.id, rad: m.rad, grund: m.grund, f: m.f && m.f.t })));

  await Promise.all([
    (async () => { // Byten: räknas, godkänns, gäller nästa pass, ångras
      const { page, errs } = await start([bytt(20), bytt(13), pass(8, [A, 'Marklyft', B]), bytt(3)]);
      let m = (await M(page)).find(x => x.id === 'byt:' + B);
      ok(m && m.f === `Byt alltid ${B} mot ${C}` && /^3 av 4 gånger/.test(m.grund), 'byten: 3 av 4 ger förslag');
      ok(await page.evaluate(() => S.settings.fastaByten === undefined), 'byten: inget ändras utan ja');
      await page.evaluate(() => go('jag')); await page.click('details[data-sec="l"] summary'); await page.waitForTimeout(150); await bild(page, 'jag-lista');
      await page.click(`[data-larja="byt:${B}"]`); await page.waitForTimeout(150);
      const ut = await page.evaluate(([W, B, C]) => { const w = AW(W), r = w.x.find(e => e[0] === C); return { n: w.x.map(e => e[0]), sw: r && r[10].sw, orort: W.x.some(e => e[0] === B), s: r && r[8] } }, [W('gen-n', [A, B, 'Marklyft']), B, C]);
      ok(ut.n.join() === [A, C, 'Marklyft'].join() && ut.orort && ut.s === 3, 'ja: passet visar ersättaren, originalet är orört');
      ok(await page.evaluate(([W, B]) => AW(W).x.some(e => e[0] === B), [W('gen-n2', [C, B]), B]), 'ja: ingen dubblett när ersättaren redan finns i passet');
      ok(!(await M(page)).some(x => x.id === 'byt:' + B), 'ja: förslaget är borta');
      ok(/byts alltid mot/.test(await page.textContent('details[data-sec="l"]')), 'ja: bytet syns under Jag'); await bild(page, 'jag-godkant');
      // Kör passet: loggen markerar bytet som automatiskt
      await page.evaluate(w => { regW(w); startWorkout(w.i) }, W('gen-k', [A, B, 'Marklyft'])); await page.waitForTimeout(200);
      ok(await page.evaluate(([B]) => [...document.querySelectorAll('[data-unavoid]')].some(b => b.dataset.unavoid === B), [B]), 'pass: Ångra byte finns på övningen'); 
      const l = await page.evaluate(() => { active.sets.forEach(s => s.forEach(x => { x[0] = '50'; x[1] = '10'; x[2] = true })); finishWorkout(); return S.log[S.log.length - 1].ex[1] });
      ok(l.n === C && l.swapOf === B && l.swapAuto === 1, 'pass: loggen skiljer fast byte från byte för dagen');
      await page.evaluate(() => { closeSheet(); go('jag') }); await page.waitForTimeout(150);
      await page.click(`[data-larfast="${B}"]`); await page.waitForTimeout(100);
      ok(await page.evaluate(B => !(B in S.settings.fastaByten), B), 'ångra: bytet är borta');
      ok((await M(page)).every(x => !x.f || x.id !== 'byt:' + B), 'ångra: samma förslag kommer inte direkt tillbaka');
      ok(!errs.length, 'byten: inga JS-fel ' + errs.join('|'));
    })(),
    (async () => { // Under gränsen, gamla byten, lugn period, avvisat
      const { page } = await start([bytt(20), bytt(13)]);
      ok(!(await M(page)).some(x => /^byt/.test(x.id)), 'två byten räcker inte');
      await page.evaluate(L => { S.log = L }, [bytt(80), bytt(70), bytt(3)]); ok(!(await M(page)).some(x => /^byt/.test(x.id)), 'byten äldre än 8 veckor räknas inte');
      await page.evaluate(L => { S.log = L }, [bytt(20), bytt(13), bytt(3)]); ok((await M(page)).some(x => /^byt/.test(x.id)), 'tre byten räcker');
      await page.evaluate(d => { S.settings.pauseHist = [{ from: d, until: d }] }, dk(dag(13))); ok(!(await M(page)).some(x => /^byt/.test(x.id)), 'lugn period räknas inte');
      await page.evaluate(() => { S.settings.pauseHist = []; larNej('byt:Bulgariska utfall') }); let m = (await M(page)).find(x => /^byt/.test(x.id)); ok(m && !m.f, 'nej: raden står kvar utan förslag');
      await page.evaluate(d => { S.settings.lar.nej['byt:Bulgariska utfall'] = d }, dk(dag(57))); ok((await M(page)).find(x => /^byt/.test(x.id)).f, 'nej: förslaget får komma igen efter 8 veckor');
      await page.evaluate(() => larNej('byt:Bulgariska utfall', true)); ok(!(await M(page)).some(x => /^byt/.test(x.id)), 'stämmer inte: raden försvinner');
    })(),
    (async () => { // Ogjord, känsla
      const u = (d, k) => pass(d, [A, 'Marklyft'], { kand: k });
      const { page, errs } = await start([u(20, 'tungt'), u(13, 'lagom'), u(8, 'tungt'), u(3, 'tungt')]);
      const L = await M(page), o = L.find(x => x.id === 'ogjord:' + C), k = L.find(x => x.id === 'kand:tungt');
      ok(o && o.f && o.f.startsWith(`Byt alltid ${C} mot `), 'ogjord övning ger förslag om byte'); ok(k && /3 av de 4/.test(k.grund), 'tunga pass hittas');
      await page.evaluate(() => larJa('kand:tungt')); await page.waitForTimeout(100);
      const w = W('gen-j', [A, C]); w.x.push([B, '', '3 × 10, sista setet drop', 'drop', '', '60 s', '', 0, 3, ['10', '10', '10+10']]);
      const r = await page.evaluate(w => { const a = AW(w), b = AW(a), adj = genAdj('Ben'); return { a: a.x.map(e => [e[8], e[9].join()]), b: b.x[0][8], raw: w.x[0][8], adj, txt: justTxt() } }, w);
      ok(r.a[0][0] === 2 && r.a[2][1] === '10,10+10' && r.b === 2 && r.raw === 3 && r.adj === null && /Ett set mindre/.test(r.txt), 'ett set mindre: en gång, dropsetet kvar, originalet orört');
      ok(!(await M(page)).some(x => /^kand/.test(x.id)), 'känslan räknas om från ändringen');
      await page.evaluate(d => { S.settings.setJust.until = d }, dk(dag(1))); ok(await page.evaluate(w => AW(w).x[0][8] === 3, w), 'efter två veckor är passen som vanligt');
      await page.evaluate(() => { S.settings.setJust = { d: 1, until: today() } }); ok(await page.evaluate(w => AW(w).x[0][8] === 4 && AW(w).x[2][8] === 3, w), 'ett set mer: bara raka set');
      ok(!errs.length, 'känsla: inga JS-fel ' + errs.join('|'));
    })(),
    (async () => { // Färre pass än schemat
      const mon = (dag(0).getDay() + 6) % 7, v = []; for (let i = 1; i <= 4; i++) { v.push(pass(mon + 7 * i, [A, 'Marklyft', C]), pass(mon + 7 * i - 2, [A, 'Marklyft', C])) } v.push(pass(mon + 40, [A, 'Marklyft', C]));
      const { page } = await start(v); let m = (await M(page)).find(x => x.id === 'antal');
      ok(m && m.f === 'Lägg schemat på 2 styrkepass och 1 löppass i veckan', 'fyra veckor under schemat: ' + (m && m.f));
      ok(!/miss/i.test(JSON.stringify(m)), 'inga ord om missade pass');
      await page.evaluate(() => larJa('antal')); ok(await page.evaluate(() => S.settings.strength === 2 && S.settings.cardio === 1), 'schemat ändras efter ja');
      await page.evaluate(() => larAngra(S.settings.lar.ja[0].ts)); ok(await page.evaluate(() => S.settings.strength === 3), 'ångra återställer schemat');
      await page.evaluate(() => { S.settings.lar.nej = {}; applySetting('strength', 5, true); larMonster() }); ok(!(await M(page)).some(x => x.id === 'antal'), 'nyss ändrat schema ger inget förslag');
    })(),
    (async () => { // Överhoppade pass, tid, dagar
      const s = [3, 10, 17].map(d => ({ focus: 'Ben', date: dk(dag(d)), ts: 1 })), log = [...Array(9)].map((_, i) => pass(1 + 7 * i, [A, 'Marklyft', C], { min: 95 }));
      const { page } = await start(log, { progSkips: s, runSkips: [2, 9, 16].map(d => ({ id: 'r-tempo', date: dk(dag(d)), ts: 1 })) }); const L = await M(page), f = id => L.find(x => x.id === id);
      ok(f('pass:Ben') && f('pass:Ben').f === 'Ett styrkepass mindre i veckan: 3 blir 2', 'överhoppade styrkepass'); ok(f('lop:intervaller') && /lugnt/.test(f('lop:intervaller').f), 'överhoppade löppass');
      ok(f('tid') && f('tid').f === 'Kortare styrkepass: 30 minuter', 'pass som drar ut på tiden'); ok(f('nar') && !f('nar').f && /Tränar oftast/.test(f('nar').rad), 'dagar ger bara en rad');
    })(),
    (async () => { // Eget program: passet hämtas ur biblioteket (ingen wobj) och skrivs aldrig om
      const prog = d => { const l = pass(d, [A, 'Marklyft'], { wid: 'dp-t1', min: 95 }); delete l.wobj; return l };
      const { page, errs } = await start([]);
      await page.evaluate(([w, L, sk]) => { regW({ ...w, p: 'DP', g: ['Ben', 'Bröst'] }); WORKOUTS.push(WBYID['dp-t1']); S.settings.mode = 'program'; S.settings.progSkips = sk; S.log = L }, [W('dp-t1', [A, 'Marklyft', C]), [40, 30, 20, 13, 8, 3].map(prog), [2, 9, 16].map(d => ({ wid: 'dp-t1', date: dk(dag(d)), ts: 1 }))]);
      const L = await M(page), f = id => L.find(x => x.id === id);
      ok(f('ogjord:' + C) && f('ogjord:' + C).f, 'program: ogjord övning hittas'); ok(f('tid') && !f('tid').f, 'program: tiden ger bara en rad'); ok(L.some(x => /^pass:/.test(x.id) && /ben och bröst/.test(x.rad)), 'program: överhoppade pass hittas');
      await page.evaluate(id => larJa(id), 'ogjord:' + C);
      ok(await page.evaluate(C => WBYID['dp-t1'].x[2][0] === C && AW(WBYID['dp-t1']).x[2][0] !== C, C), 'program: bytet visas, programmet är orört');
      ok(!errs.length, 'program: inga JS-fel ' + errs.join('|'));
    })(),
    (async () => { // Avstämningen: ett förslag, ett om dagen; tom logg; utan konto
      const ci = { checkin: { every: 3, start: dk(dag(30)), last: dk(dag(5)) } };
      const { page, errs } = await start([bytt(20), bytt(13), bytt(3)], ci); await page.evaluate(() => { go('idag'); render() }); await page.waitForTimeout(150);
      ok((await page.$$('[data-larkort]')).length === 1, 'avstämningen visar ett förslag'); await page.locator('.checkin').scrollIntoViewIfNeeded(); await bild(page, 'avstamning');
      await page.click('[data-larkort] [data-larnej]'); await page.waitForTimeout(100); ok(!await page.$('[data-larkort]') && await page.$('[data-ciopen]'), 'nej: förslaget borta, frågorna kvar');
      ok(!errs.length, 'avstämning: inga JS-fel ' + errs.join('|'));
      const t = await start([]); await t.page.evaluate(() => go('jag')); await t.page.click('details[data-sec="l"] summary');
      ok(/Inget tydligt mönster än/.test(await t.page.textContent('details[data-sec="l"]')), 'tom logg: lugnt tomt läge');
      for (const x of ['idag', 'kost', 'vecka', 'bibliotek', 'framsteg', 'jag']) { await t.page.evaluate(x => go(x), x); ok(!/Sidan kunde inte visas/.test(await t.page.textContent('#view')), x + ' ritas') } ok(!t.errs.length, 'tomt: inga JS-fel ' + t.errs.join('|'));
      const m = await start([bytt(20), bytt(13), bytt(3)], {}, { scheme: 'dark' }); await m.page.evaluate(() => go('jag')); await m.page.click('details[data-sec="l"] summary'); await m.page.waitForTimeout(100); await bild(m.page, 'jag-morkt');
    })(),
  ]);
  const fel = out.filter(x => !x[0]); fel.forEach(x => console.log('FEL', x[1]));
  console.log(fel.length ? `${fel.length} FEL av ${out.length}` : `ALLA OK (${out.length} kontroller)`);
  await browser.close(); srv.close(); process.exit(fel.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
