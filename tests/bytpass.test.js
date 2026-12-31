// Byta dagens pass och byta tillbaka: veckan ska bli exakt som före bytet, hur man än bytte. All data är påhittad.
// Kör: python src/build.py && node tests/bytpass.test.js   (SKARM=mapp sparar skärmbilder)
const { chromium } = require('playwright');
const { serve, makeOpen } = require('./ai-harness.js');
const BASE = { onb: { preset: true }, strength: 3, cardio: 2, stepGoal: 8000, moveGoal: 6, theme: 'dark', sound: false, mode: 'gen', level: 2, equip: 'gym', minutes: 60, aiOffer: 'nej', goals: ['kondition'], goal: 'kondition', vardag: 'lite', runLevel: '10k', runPref: 'band', v10: 12, issues: [], runStyle: 'intervaller', runGoalNej: 1 };
const out = [], ok = (c, m) => out.push([!!c, m]);
(async () => {
  const srv = await serve(), browser = await chromium.launch(), open = makeOpen(browser, `http://localhost:${srv.address().port}/`);
  const start = async (P, st = {}) => { const { page: p, errs } = await open({ settings: { ...BASE, weekPlan: P.bas, ...st } });
    await p.evaluate(P => { const q = seqInit(); q.pos = 0; q.res = null; P.app.forEach((v, i) => { if (v) setPlan(dkey(addDays(new Date(), i)), v) }); render() }, P); return { p, errs } };
  const vecka = p => p.evaluate(() => [...Array(14)].map((_, i) => plannedFor(addDays(new Date(), i))).join(''));
  const planer = p => p.evaluate(() => JSON.stringify([...Array(14)].map((_, i) => (S.days[dkey(addDays(new Date(), i))] || {}).plan || null)));
  const stang = p => p.evaluate(() => closeSheet());
  const andra = async (p, q) => { await p.click('.hero [data-dayedit]'); const l = p.locator('#sheet ' + q); if (!await l.count()) { await stang(p); return false } if (!await l.isVisible()) await p.click('#sheet .flerval summary'); await l.click(); return true };
  const valj = T => p => andra(p, `[data-choose="${T}"]`);
  const schema = (off, v) => async p => { await p.evaluate(o => showDayPlan(dkey(addDays(new Date(), o))), off); const l = p.locator(`#sheet [data-dayset$="|${v}"]`); if (await l.isDisabled()) { await stang(p); return false } await l.click(); return true };
  const forvag = off => async p => { await p.evaluate(o => { dayOff = o; render() }, off); const l = p.locator('[data-takeahead]'); if (!await l.count()) { await p.evaluate(() => { dayOff = 0; render() }); return false } await l.first().click(); return true };
  const pt = T => async p => p.evaluate(T => { const y = ptRad('idag', T); if (!y || y.s || y.nej) return false; y.gor(); render(); return true }, T);
  const flytta = p => andra(p, '[data-editrest]');
  /* bas = grundschemat från idag, app = dagar som appen själv har flyttat tidigare i veckan (så såg felet 2026-12-31 ut) */
  const LAGEN = { 'vanlig rörlighetsdag': { bas: [...'msrsrsm'], app: [] }, 'rörlighet som appen flyttat hit': { bas: [...'rmsrsms'], app: ['m'] }, 'två dagar som appen bytt': { bas: [...'rmsrsms'], app: ['m', 'r'] }, 'styrkedag': { bas: [...'smrsmrs'], app: [] }, 'löpdag': { bas: [...'rsmrsms'], app: [] }, 'styrka som appen flyttat hit': { bas: [...'rsmrsms'], app: ['s', 'r'] } };
  const SATT = { 'Kör löpning': [valj('r')], 'Kör styrka': [valj('s')], 'Rörlighet/vila': [valj('m')], 'styrka och sedan löpning': [valj('s'), valj('r')], 'löpning, styrka, rörlighet': [valj('r'), valj('s'), valj('m')], 'Schema: löpning': [schema(0, 'r')], 'Schema: styrka': [schema(0, 's')], 'Schema: rörlighet': [schema(0, 'm')], 'dagen efter i förväg': [forvag(1)], 'i övermorgon i förväg': [forvag(2)], 'PT: löpning': [pt('r')], 'PT: styrka': [pt('s')], 'Flytta till i morgon': [flytta], 'byta och sedan flytta': [valj('r'), flytta] };
  let bytta = {};
  for (const [ln, L] of Object.entries(LAGEN)) {
    const { p, errs } = await start(L);
    for (const [sn, S0] of Object.entries(SATT)) for (const via of ['kortet', 'Ändra']) {
      const v0 = await vecka(p), p0 = await planer(p); let gjort = false; for (const f of S0) gjort = await f(p) || gjort;
      const v1 = await vecka(p); if (v1 === v0) { await p.evaluate(() => { S.settings.dagFore = null; S.settings.chooseUndo = null; render() }); continue }
      bytta[sn] = 1; let l = p.locator('.hero [data-editback], .hero [data-undoplan]').first();
      if (via === 'Ändra' && await p.locator('.hero [data-dayedit]').count()) { await p.click('.hero [data-dayedit]'); l = p.locator('#sheet [data-editback]') }
      const finns = await l.count(); if (finns) await l.click(); else await stang(p);
      const v2 = await vecka(p), p2 = await planer(p); ok(gjort && finns && v2 === v0 && p2 === p0, `${ln} · ${sn} · via ${via}: ${v0.slice(0, 7)} > ${v1.slice(0, 7)} > ${v2.slice(0, 7)}${finns ? '' : ' KNAPPEN SAKNAS'}`);
      ok(!await p.locator('.hero [data-editback]').count(), `${ln} · ${sn} · via ${via}: raden försvinner`);
      if (v2 !== v0 || p2 !== p0) { await p.evaluate(P => { Object.values(S.days).forEach(d => delete d.plan); P.app.forEach((v, i) => { if (v) setPlan(dkey(addDays(new Date(), i)), v) }); S.settings.dagFore = null; S.settings.chooseUndo = null; render() }, L) }
    }
    ok(!errs.length, ln + ': inga JS-fel ' + errs.join('|')); await p.context().close() }
  ok(Object.keys(SATT).every(s => bytta[s]), 'alla sätt har provats: ' + Object.keys(SATT).filter(s => !bytta[s]).join(', '));
  { const { p, errs } = await start(LAGEN['rörlighet som appen flyttat hit']);
    await p.click('.hero [data-dayedit]'); ok(!await p.locator('#sheet [data-editback]').count(), 'en dag som appen flyttat räknas inte som ditt byte'); await stang(p);
    const v0 = await vecka(p); await valj('r')(p); ok(/Bytt från rörlighet/.test(await p.textContent('.hero')), 'kortet säger vad det byttes från');
    if (process.env.SKARM) { await p.waitForTimeout(400); await p.screenshot({ path: process.env.SKARM + '/idag.png' }); await p.click('.hero [data-dayedit]'); await p.waitForTimeout(400); await p.screenshot({ path: process.env.SKARM + '/andra.png' }); await stang(p) }
    await p.click('.toastbtn'); ok(await vecka(p) === v0, 'Ångra i rutan ger samma vecka');
    await valj('r')(p); const f = await planer(p); await schema(2, 'r')(p); await p.click('.hero [data-editback]'); ok(await p.evaluate(() => plannedFor(addDays(new Date(), 2))) === 'r', 'en annan dag man själv ändrat rörs inte');
    /* Byte gjort i versionen före rättningen: bara chooseUndo finns */
    await p.evaluate(() => { Object.values(S.days).forEach(d => delete d.plan); setPlan(today(), 'm'); S.settings.dagFore = null; S.settings.chooseUndo = null; render() }); const v1 = await vecka(p);
    await valj('r')(p); await p.evaluate(() => { S.settings.dagFore = null; render() }); await p.click('.hero [data-editback]'); ok(await vecka(p) === v1, 'ett byte från förra versionen går att ta tillbaka');
    /* Klart pass: inget att byta tillbaka */
    await valj('r')(p); await p.evaluate(() => { const r = runToday(); addLog({ type: 'löpning', date: today(), rid: r.id, title: r.t, min: 30, km: 5, rpe: 5 }); render() }); const v3 = await planer(p);
    ok(!await p.locator('.hero [data-editback]').count(), 'när passet är klart visas inte Byt tillbaka'); await p.evaluate(() => undoDayEdits()); ok(await planer(p) === v3, 'och planen rörs inte');
    ok(!errs.length, 'inga JS-fel ' + errs.join('|')); await p.context().close() }
  { /* Hela vägen som i verkligheten: ett löppass loggas på en rörlighetsdag, appen flyttar dagens löpning, dagen efter byter man och ångrar */
    const { p, errs } = await start({ bas: [...'mrmsrsm'], app: [] });
    await p.evaluate(() => { const r = rankRuns()[0]; addLog({ type: 'löpning', date: today(), rid: r.id, title: r.t, min: 30, km: 5, rpe: 5 }) });
    const flyttad = await p.evaluate(() => (S.days[dkey(addDays(new Date(), 1))] || {}).plan); ok(flyttad === 'm', 'appen flyttar själv rörligheten till löpdagen');
    await p.evaluate(() => { const a = dkey(addDays(new Date(), -1)), t = today(), m = dkey(addDays(new Date(), 1)); S.days[a] = { ...S.days[t] }; S.days[t] = { ...S.days[m] }; delete S.days[m]; S.settings.seq.res = a; S.log.forEach(l => l.date = a); render() });
    const v0 = await vecka(p); ok(v0[0] === 'm', 'dagen efter visar rörlighet'); await valj('r')(p); await p.click('.hero [data-editback]'); ok(await vecka(p) === v0, `loggat pass, byte och tillbaka: ${v0.slice(0, 7)}`); ok(!errs.length, 'inga JS-fel ' + errs.join('|')); await p.context().close() }
  await browser.close(); srv.close();
  const bad = out.filter(x => !x[0]); (process.env.ALLA ? out : bad).forEach(([c, m]) => console.log((c ? 'OK  ' : 'FEL ') + m)); console.log(`${out.length - bad.length}/${out.length}`); process.exit(bad.length ? 1 : 0);
})().catch(e => { out.filter(x => !x[0]).forEach(x => console.log('FEL ' + x[1])); console.error(e); process.exit(1) });
