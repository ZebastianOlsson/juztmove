// Vilka funktioner som används: frågan på Idag, räkningen, vad som skickas och sidan för den som utvecklar appen. Påhittad data.
// Kör: python src/build.py && node tests/anvandning.test.js   (SKARM=mapp sparar skärmbilder)
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const { serve, makeOpen, ptSkriv, USER, ROOT } = require('./ai-harness.js');
const BASE = { onb: { at: '2026-01-01' }, strength: 3, cardio: 2, stepGoal: 8000, moveGoal: 6, sound: false, mode: 'gen', level: 2, equip: 'gym', minutes: 45, goals: ['balans'], goal: 'balans', vardag: 'lite', runLevel: '10k', runPref: 'ute', issues: ['knä'], ciEvery: 0, ci: { every: 0 } };
const out = [], ok = (c, m) => out.push([!!c, m]), JA = { on: true, consentAt: 1 };
const KO = p => p.evaluate(() => evLoad('rs-ev').filter(e => e.h === 'anvant').map(e => e.f1 + ':' + e.f2));
const ANV = { enheter: 12, rader: [['styrka', 'start', 12, 9], ['styrka', 'gjort', 11, 9], ['annat', 'gjort', 9, 4], ['dagsform', 'svar', 8, 6], ['ptfraga', 'sida', 10, 7], ['ptfraga', 'fraga', 7, 5], ['ptfraga', 'ja', 4, 2], ['kostvana', 'bock', 5, 3], ['krets', 'heja', 1, 0], ['sida', 'idag', 12, 12], ['sida', 'pt', 10, 7], ['okand', '<b>x</b>', 3, 1]].map(([f, s, n, igen]) => ({ f, s, n, igen })) };
(async () => {
  const srv = await serve(), browser = await chromium.launch(), open = makeOpen(browser, `http://localhost:${srv.address().port}/`), SK = process.env.SKARM;
  const bild = async (p, n, full) => { if (SK) await p.screenshot({ path: `${SK}/${n}.png`, fullPage: !!full }) }, bredd = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('#sheet').scrollWidth <= innerWidth);
  let koder = {};
  await Promise.all([
    ...[['sv', 'light'], ['en', 'dark']].map(async ([lang, scheme]) => {
      const { page: p, ctx, net, errs } = await open({ settings: { ...BASE, lang }, scheme }), F = '[data-statsfraga]';
      ok(await p.locator(F).count() === 1 && await bredd(p), lang + ': frågan visas på Idag'); await p.locator(F).scrollIntoViewIfNeeded().catch(() => {}); await bild(p, 'fraga-' + lang);
      if (lang === 'en') ok(!/[åäö]/i.test(await p.innerText(F)), 'en: frågan är på engelska');
      await p.click('.tab[data-tab="kost"]'); ok(!(await KO(p)).length, lang + ': inget räknas före ett ja'); await p.click('.tab[data-tab="idag"]');
      await p.click('[data-statsja]'); ok(!await p.locator(F).count() && await p.evaluate(() => statsOn()), lang + ': ja sparas och frågan försvinner');
      for (const t of ['kost', 'pt', 'kost', 'jag']) await p.click(`.tab[data-tab="${t}"]`);
      await p.evaluate(() => jagTill('h')); const k = await KO(p);
      ok(['sida:idag', 'sida:kost', 'sida:pt', 'ptfraga:sida', 'sida:jag'].every(x => k.filter(y => y === x).length === 1) && k.length === 5, lang + ': varje sida räknas en gång per dag, Min hälsa aldrig ' + k);
      koder[lang] = await p.evaluate(() => JSON.stringify(Object.entries(ANV).map(([f, x]) => [f, x[1], x[2].map(s => [s[0], s[2]])])));
      ok(!errs.length, lang + ': inga JS-fel ' + errs.join('|')); await ctx.close() }),
    (async () => { // Nej
      const { page: p, ctx, net, errs } = await open({ settings: BASE }); await p.click('[data-statsnej]'); await p.click('.tab[data-tab="kost"]'); await p.click('.tab[data-tab="idag"]');
      ok(!await p.locator('[data-statsfraga]').count() && !(await KO(p)).length && await p.evaluate(() => S.settings.stats.on === false), 'nej: frågan kommer inte tillbaka och inget räknas'); ok(!errs.length, 'nej: inga JS-fel ' + errs.join('|')); await ctx.close() })(),
    (async () => { // När frågan inte ska visas
      const idag = await open({ settings: { ...BASE, onb: { at: new Date().toISOString() } } }); ok(!await idag.page.locator('[data-statsfraga]').count(), 'inte samma dag som Kom igång'); await idag.ctx.close();
      const u = await open({ login: false, settings: BASE }); await u.page.evaluate(() => { closeSheet(); S.settings.onb = { at: '2026-01-01' }; S.settings.stats = { on: true, consentAt: 1 }; go('kost'); go('idag') }); ok(!await u.page.locator('[data-statsfraga]').count() && !(await KO(u.page)).length, 'utan konto: ingen fråga och inget räknas'); await u.ctx.close();
      const a = await open({ settings: { ...BASE, vardag: undefined } }); ok(await a.page.locator('[data-statsfraga]').count() === 0 || !await a.page.evaluate(() => !!vardagAsk()), 'väntar när Idag frågar något annat'); await a.ctx.close() })(),
    (async () => { // Funktioner, dag, id och vad som skickas
      const gammalt = '11111111-2222-4333-8444-555555555555', { page: p, ctx, net, errs } = await open({ settings: { ...BASE, stats: JA, statsId: gammalt, pt: { on: true, consentAt: 1, v: 2 } } });
      net.pt = { andringar: [{ id: 'styrka', varde: '2' }] }; await ptSkriv(p, 'HEMLIGTEXT ändra till 2 styrkepass'); await p.waitForTimeout(250); if (await p.locator('[data-ptgor]').count()) await p.click('[data-ptgor]');
      await p.evaluate(() => { closeSheet(); go('kost') }); await p.locator('[data-veckansmat] [data-vana]').first().click();
      await p.evaluate(() => { go('vecka'); passTab = 'ex'; render() }); await p.locator('[data-ex]').first().click(); await p.evaluate(() => { closeSheet(); go('framsteg') });
      await p.evaluate(() => { addLog({ type: 'styrka', date: today(), title: 'Ben', ex: [{ n: 'Knäböj', sets: [[87.5, 8]] }] }); logMove('trappa', true); startPause(3, 'sjuk'); endPause() });
      const k = await KO(p); ok(['ptfraga:fraga', 'veckansmat:bock', 'ovningar:oppnat', 'styrka:gjort', 'rorelsepaus:gjort', 'lugn:gjort'].every(x => k.includes(x)), 'funktionerna räknas ' + k); ok(!k.includes('kostvana:bock'), 'Veckans mat räknas inte som kostvana');
      await p.evaluate(() => { localStorage.removeItem('rs-ev-day'); return evFlush() }); await p.waitForTimeout(150);
      const rows = net.ev.flatMap(e => e.body), t = JSON.stringify(rows), id = await p.evaluate(() => localStorage.getItem('rs-ev-id'));
      ok(rows.length && rows.every(r => r.pid === id) && id !== gammalt && await p.evaluate(() => S.settings.statsId === ''), 'nytt id bara på enheten, det gamla i kontot är tömt');
      await p.waitForTimeout(1500); ok(!net.writes.some(w => w.includes(id)), 'id:t skrivs aldrig till kontot');
      ok(!/HEMLIG|sjuk|87|Kn|gront|fisk/i.test(t.split(id).join("")) && !t.includes(USER.id) && !t.includes(USER.email), 'ingen text, orsak, vikt, mat eller användare skickas');
      ok(rows.every(r => [r.f1, r.f2, r.f3].every(f => f === null || /^[a-z0-9_]{1,20}$/.test(f))), 'bara koder som databasen tar emot');
      await p.evaluate(() => { go('kost'); go('idag') }); ok(!(await KO(p)).length, 'samma dag räknas inte igen efter sändning');
      await p.evaluate(() => { anvMinne = null; localStorage.setItem('rs-ev-anv', JSON.stringify({ d: '2020-01-01', k: ['sida:kost'] })); go('kost') }); ok((await KO(p)).includes('sida:kost'), 'en ny dag räknas på nytt');
      await p.evaluate(() => showEvents()); ok(/Använde · Sidor · Kost/.test(await p.innerText('#sheetBody')) && /Använde · Fråga PT · Skickade en fråga/.test(await p.innerText('#sheetBody')), 'Se vad som skickas visar räkningen i klartext');
      ok(!errs.length, 'räkning: inga JS-fel ' + errs.join('|')); await ctx.close() })(),
    (async () => { // Vanlig användare ser inte sidan
      const { page: p, ctx, net } = await open({ settings: { ...BASE, stats: JA } }); await p.evaluate(() => jagTill('hj')); await p.waitForTimeout(250);
      await p.evaluate(() => showAnv()); ok(!await p.locator('[data-anvsida]').count() && !await p.locator('#sheet.open').count() && !net.anvBad.length, 'en vanlig användare ser varken knappen eller sidan'); await ctx.close() })(),
    ...[['sv', 'light'], ['en', 'dark']].map(async ([lang, scheme]) => { // Utvecklaren
      const { page: p, ctx, net, errs } = await open({ settings: { ...BASE, lang, stats: JA }, scheme }); net.utv = true; net.anv = ANV; await p.evaluate(() => jagTill('hj')); await p.waitForTimeout(250); await bild(p, 'knapp-' + lang);
      await p.click('[data-anvsida]'); await p.waitForTimeout(200); const T = () => p.innerText('#sheetBody'), t = await T(); await bild(p, 'sida-' + lang); if (SK) await (await p.$('#sheetBody')).screenshot({ path: `${SK}/hel-${lang}.png` });
      ok(net.anvBad[0].p_dagar === 30 && (await p.locator('[data-anvf]').first().innerText()).includes(lang === 'en' ? '11 of 12' : '11 av 12') && await bredd(p), lang + ': mest använd först'); if (lang === 'en') ok(!/[åäö]/i.test(t), 'en: sidan är på engelska ' + (t.match(/.*[åäö].*/i) || ''));
      ok(await p.locator('[data-anvf]').count() === await p.evaluate(() => Object.keys(ANV).length) && !/okand|<b>/.test(t), lang + ': alla funktioner finns med, okända koder visas inte');
      await p.click('[data-anvf="ptfraga"]'); const d = await T(); await bild(p, 'funktion-' + lang); ok(/10/.test(d) && /5 (av|of) 7/.test(d) && /3 (av|of) 10/.test(d), lang + ': stegen, återkomst och hur många som inte gick vidare'); if (lang === 'en') ok(!/[åäö]/i.test(d), 'en: funktionen är på engelska');
      await p.click('[data-anvut]'); await p.click('[data-anvd="7"]'); await p.waitForTimeout(150); ok(net.anvBad.at(-1).p_dagar === 7, lang + ': perioden går att byta');
      net.anv = { enheter: 2, rader: [] }; await p.click('[data-anvd="90"]'); await p.waitForTimeout(150); ok(/gissa|guess/.test(await T()), lang + ': få enheter sägs'); net.anv = { enheter: 0, rader: [] }; await p.click('[data-anvd="90"]'); await p.waitForTimeout(150); ok(/Inga siffror än|No numbers yet/.test(await T()), lang + ': tomt');
      net.anv = null; await p.click('[data-anvd="90"]'); await p.waitForTimeout(150); ok(/gick inte att hämta|couldn’t be loaded/.test(await T()), lang + ': fel från servern sägs'); ok(!errs.length, lang + ': utvecklaren, inga JS-fel ' + errs.join('|')); await ctx.close() })
  ]);
  ok(koder.sv === koder.en, 'koderna är desamma på båda språken');
  const src = fs.readFileSync(path.join(ROOT, 'src/index.src.html'), 'utf8'), sel = [...koder.sv.matchAll(/data-([a-z]+)/g)].map(m => m[1]);
  ok(sel.every(a => new RegExp(`<[^\`]*data-${a}[ =">$]`).test(src)), 'varje knapp som räknas finns i appen ' + sel.filter(a => !new RegExp(`<[^\`]*data-${a}[ =">$]`).test(src)));
  ok(!/halsa|besv|mhals/i.test(koder.sv), 'Min hälsa och besvär finns inte i listan');
  await browser.close(); srv.close(); const fel = out.filter(r => !r[0]); fel.forEach(r => console.log('FEL ' + r[1])); console.log(`${out.length - fel.length} av ${out.length} godkända`); process.exit(fel.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
