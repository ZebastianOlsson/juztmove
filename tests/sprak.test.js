// Svenska och engelska: hela gränssnittet på engelska, byte av språk och att sparad data alltid ligger kvar på svenska.
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const { serve, makeOpen, ROOT } = require('./ai-harness.js');
const SV = /[åäöÅÄÖ]|(^|[^\p{L}])(och|inte|dagar|dagen|passet|idag|vecka|veckan|veckor|kvar|klart|eller|vila|styrka|lugnt|rygg|ben|armar|axlar|spara|visa|byt|dina|ditt|som|alla|senaste|gånger|övningar|löpning|rörlighet|minuter|timmar)(?![\p{L}])/iu;
const ago = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('sv-SE') };
const BASE = { onb: { at: '2026-01-01' }, strength: 3, cardio: 2, stepGoal: 8000, moveGoal: 6, theme: 'auto', sound: false, mode: 'gen', level: 2, equip: 'gym', minutes: 45, aiOffer: 'nej', goals: ['balans'], goal: 'balans', vardag: 'full', runLevel: '5k', issues: ['knä', 'bäckenbotten'] };
const LOG = [9, 6, 4, 2].map((n, i) => { const ts = +new Date(ago(n) + 'T10:00:00');
  return i % 2 ? { type: 'löpning', date: ago(n), ts, rid: 'r-lugn', title: 'Lugn runda ute', min: 35, km: 5.4, avg: 9.2, kand: 'lagom' }
    : { type: 'styrka', date: ago(n), ts, title: 'Rumpa & ben', g: ['Ben'], ex: [{ n: 'Knäböj med skivstång', sets: [[62.5, 8], [62.5, 8]] }], vol: 1000, min: 44, kand: 'tungt' } });
const out = []; const ok = (c, m) => out.push([!!c, m]);
const svenskt = page => page.evaluate(() => {
  const o = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
  while (n = w.nextNode()) { const e = n.parentElement; if (e && !/SCRIPT|STYLE/.test(e.tagName) && !e.closest('[lang="sv"]')) o.push(n.data.trim()) }
  document.querySelectorAll('[aria-label],[placeholder],[title]').forEach(e => ['aria-label', 'placeholder', 'title'].forEach(a => { if (e.getAttribute(a) && !e.closest('[lang="sv"]')) o.push(e.getAttribute(a)) }));
  return o.filter(Boolean) }).then(T => T.filter(t => SV.test(t)));

(async () => {
  // 1. Ordlistan: platshållarna stämmer och inget svenskt ligger kvar
  const kat = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/en.json'), 'utf8'));
  const hal = t => [...new Set(t.match(/\{\d+\}/g) || [])].sort().join();
  const fel = Object.entries(kat.text).filter(([k, v]) => v !== null && hal(v).split(',').some(x => x && !hal(k).includes(x)));
  ok(!fel.length, 'ordlistan: inga okända platshållare ' + JSON.stringify(fel.slice(0, 3)));
  ok(!Object.entries({ ...kat.text, ...kat.data }).some(([, v]) => v && /[åäöÅÄÖ]/.test(v)), 'ordlistan: inga svenska bokstäver i det engelska');

  const srv = await serve(), br = await chromium.launch(), open = makeOpen(br, `http://localhost:${srv.address().port}/`);
  // 2. Alla flikar och de vanligaste bladen på engelska
  { const { page: p, errs, ctx } = await open({ settings: { ...BASE, lang: 'en' }, log: LOG });
    ok(await p.evaluate(() => document.documentElement.lang) === 'en', 'engelska: sidans språk är en');
    const kolla = async namn => { const s = await svenskt(p); ok(!s.length, `engelska: ${namn} utan svensk text ${JSON.stringify(s.slice(0, 4))}`) };
    for (const t of ['idag', 'kost', 'vecka', 'bibliotek', 'framsteg', 'jag']) { await p.evaluate(t => { go(t); document.querySelectorAll('details').forEach(d => d.open = true) }, t); await p.waitForTimeout(150); await kolla(t) }
    for (const f of ['showDayEdit()', 'showSwap()', 'showAnchors()', 'showWhy()', 'showEvents()', 'showKostIdeer()', 'showMinaOvn()', "showExercise('Knäböj med skivstång')", 'showRunLog(RUNS[1])', 'showOtherLog(today())'])
      { await p.evaluate(f => { closeSheet(); (0, eval)(f) }, f); await p.waitForTimeout(100); await kolla(f) }
    await p.evaluate(() => { closeSheet(); go('idag'); startWorkout(genCurrent().i) }); await p.waitForTimeout(250); await kolla('pågående pass');
    const act = await p.evaluate(() => ({ namn: genCurrent().x.map(e => e[0]), bank: genCurrent().x.every(e => String(e[0]).split(' / ').every(n => EX_EN[n] || !EN)) }));
    ok(act.namn.length > 1 && act.bank, 'data: passets övningar har svenska namn som nycklar');
    ok(!errs.length, 'engelska: inga JS-fel ' + errs.join('; ')); await ctx.close() }

  // 3. Byta språk under Jag, sparat i kontot, och tillbaka
  { const { page: p, errs, ctx, net } = await open({ settings: BASE, log: LOG });
    ok(await p.evaluate(() => lang() === 'sv' && document.documentElement.lang === 'sv'), 'förval: svenska');
    const fore = await p.evaluate(() => JSON.stringify([S.log, S.days]));
    await p.evaluate(() => { go('jag'); document.querySelectorAll('details').forEach(d => d.open = true) });
    await Promise.all([p.waitForNavigation(), p.evaluate(() => [...document.querySelectorAll('[data-lang="en"]')].pop().click())]); await p.waitForTimeout(900);
    ok(net.writes.some(w => /"lang":"en"/.test(w)), 'byte: valet sparas i kontot');
    ok(await p.evaluate(() => document.documentElement.lang) === 'en' && (await p.locator('nav.tabs').innerText()).includes('Progress'), 'byte: menyn är på engelska');
    ok(await p.evaluate(() => JSON.stringify([S.log, S.days])) === fore, 'byte: loggen och dagarna är orörda');
    ok(!errs.length, 'byte: inga JS-fel ' + errs.join('; ')); await ctx.close() }

  // 4. Nytt pass som loggas på engelska sparas med svenska nycklar, och punkt och komma fungerar båda
  { const { page: p, errs, ctx } = await open({ settings: { ...BASE, lang: 'en' }, log: LOG });
    const r = await p.evaluate(() => { const w = genCurrent(); return { t: w.t, g: w.g, x: w.x.map(e => e[0]), a: fmtNum(5.4, 1), typ: S.log.map(l => l.type) } });
    ok(r.typ.every(t => ['styrka', 'löpning'].includes(t)), 'data: passtyper ligger kvar på svenska');
    ok((r.g || []).every(g => ['Ben', 'Rumpa', 'Bröst', 'Rygg', 'Axlar', 'Armar', 'Bål', 'Vader', 'Helkropp'].includes(g)), 'data: muskelgrupper ligger kvar på svenska ' + JSON.stringify(r.g));
    ok(r.a === '5.4', 'engelska: decimalpunkt i visning (' + r.a + ')');
    for (const km of ['5,3', '5.3']) { await p.evaluate(() => { closeSheet(); showRunLog(RUNS[1]); runLog.rpe = 6 }); await p.fill('#runKm', km); await p.evaluate(() => saveRun(RUNS[1])); await p.waitForTimeout(150);
      const l = await p.evaluate(() => S.log.reduce((a, l) => l.ts > a.ts ? l : a)); ok(l.km === 5.3 && l.type === 'löpning', `sparat löppass: ${km} blir 5,3 och typen är svensk (${l.km}, ${l.type})`) }
    ok(!errs.length, 'data: inga JS-fel ' + errs.join('; ')); await ctx.close() }

  // 5. Utloggad: valet finns på välkomstsidan och följer med
  { const { page: p, errs, ctx } = await open({ login: false });
    ok(await p.locator('[data-lang="en"]').count() > 0, 'välkomstsidan: språkvalet finns');
    await Promise.all([p.waitForNavigation(), p.evaluate(() => document.querySelector('[data-lang="en"]').click())]); await p.waitForTimeout(700);
    const s = await svenskt(p); ok(!s.length, 'välkomstsidan: engelska ' + JSON.stringify(s.slice(0, 4)));
    await p.evaluate(() => showLogin()); await p.waitForTimeout(100);
    const s2 = await svenskt(p); ok(!s2.length, 'inloggningen: engelska ' + JSON.stringify(s2.slice(0, 4)));
    ok(!errs.length, 'utloggad: inga JS-fel ' + errs.join('; ')); await ctx.close() }

  // 5b. Första besöket följer enhetens språk, och ett nytt konto behåller det man ser
  for (const [locale, vantat] of [['en-GB', 'en'], ['de-DE', 'en'], ['sv-SE', 'sv']]) { const { page: p, errs, ctx } = await open({ login: false, locale });
    ok(await p.evaluate(() => document.documentElement.lang) === vantat, `första besöket: enhet på ${locale} visar ${vantat}`);
    if (vantat === 'en') { const s = await svenskt(p); ok(!s.length, `första besöket ${locale}: ingen svensk text ` + JSON.stringify(s.slice(0, 4))); ok(await p.evaluate(() => document.querySelector('link[rel=manifest]').getAttribute('href')) === 'manifest.en.webmanifest', 'första besöket: engelskt manifest') }
    ok(!errs.length, 'första besöket: inga JS-fel ' + errs.join('; ')); await ctx.close() }
  // Ett äldre konto utan språkval ligger kvar på svenska, även på en engelsk enhet
  { const { page: p, ctx } = await open({ settings: BASE, locale: 'en-GB' }); ok(await p.evaluate(() => document.documentElement.lang) === 'sv', 'befintligt konto utan språkval: svenska även på engelsk enhet'); await ctx.close() }
  // Onboarding på engelska: engelska sparas och valen har svenska nycklar
  { const { page: p, errs, ctx } = await open({ settings: { onb: null, lang: 'en' } });
    const r = await p.evaluate(() => { showOnboarding(); const text = []; OB.a.delar = ['s', 'r', 'm', 'v']; for (const x of OB_STEPS) { OB.i = OB_STEPS.indexOf(x); renderOB(); text.push(document.body.innerText) }
      OB.i = OB_STEPS.indexOf('issues'); renderOB(); const issues = [...document.querySelectorAll('[data-val]')].map(e => e.dataset.val); if (!issues.length) issues.push(OB.i);
      OB.i = OB_STEPS.indexOf('preview'); renderOB(); if (!OB.a.plan) OB.a.plan = ['s', 'r', 's', 'm', 's', 'r', 'v']; obSave(); return { text: text.join('\n'), issues, lang: S.settings.lang, onb: !!S.settings.onb } });
    const s = r.text.split('\n').filter(t => SV.test(t)); ok(!s.length, 'onboarding: engelska ' + JSON.stringify(s.slice(0, 4)));
    ok(r.lang === 'en' && r.onb, 'onboarding: engelska sparas i kontot'); ok(r.issues.includes('bäckenbotten') && r.issues.includes('knä'), 'onboarding: besvär sparas med svenska nycklar ' + r.issues);
    ok(!errs.length, 'onboarding: inga JS-fel ' + errs.join('; ')); await ctx.close() }
  // Knappar gör samma sak och sparar samma sak på engelska. Värden från den första engelska versionen lagas.
  { const { page: p, errs, ctx } = await open({ settings: { ...BASE, lang: 'en', issues: ['knä', 'pelvic floor'], mobPref: 'long' }, log: LOG });
    ok(await p.evaluate(() => S.settings.issues.join() === 'knä,bäckenbotten' && S.settings.mobPref === 'lång'), 'lagning: felsparade värden blir svenska nycklar');
    await p.evaluate(() => { go('bibliotek'); [...document.querySelectorAll('[data-peek]')].find(e => +e.dataset.peek > 0).click() }); await p.waitForTimeout(150); ok(await p.evaluate(() => tab === 'idag'), 'planen: att trycka på en dag fungerar på engelska');
    await p.evaluate(() => { closeSheet(); go('idag'); showRunLog(RUNS[1]); }); const omr = await p.evaluate(() => [...document.querySelectorAll('[data-parea]')].map(e => [e.dataset.parea, e.textContent]));
    ok(omr.some(x => x[0] === 'Annat' && x[1] !== 'Annat') && omr.some(x => x[0] === 'Knä' && x[1] === 'Knee'), 'smärta: området sparas på svenska och visas på engelska');
    ok(await p.evaluate(() => RUNS.every(r => /^(Skonsamt pass|Gång\/jogg|Testpass|Tempo|Lätt pass|Progressivt|Backe|Intervaller)$/.test(passTypeLabel(r)))), 'löpning: passtypen sparas på svenska');
    ok(await p.evaluate(() => { const e = { ...S.log.find(l => l.type === 'löpning'), hard: 11 }; S.log.push({ ...e, date: S.log[0].date, pass_type: 'Intervals' }, { ...e, pass_type: 'Intervaller' }); return /Intervals/.test(runSpeedBlock()) }), 'framsteg: fart per passtyp visas på engelska');
    ok(!errs.length, 'knappar: inga JS-fel ' + errs.join('; ')); await ctx.close() }
  // 6. AI-hjälpen: språket skickas bara på engelska, och en äldre serverfunktion fungerar ändå
  { const PA = { ai: { on: true, consentAt: 1 } }, svar = { status: 200, body: { resultat: { tolkbart: true, prioritet: ['rygg'], mal_datum: null, mening: 'You want a stronger back.' }, kvot: { anvant: 1, max: 40 } } };
    const a = await open({ settings: { ...BASE, ...PA, lang: 'en' }, ai: svar });
    await a.page.evaluate(() => aiCall('tolka_mal', { text: 'stronger back', datum: today() }));
    ok(a.net.aiCalls.filter(c => c.body.uppgift === 'tolka_mal').every(c => c.body.sprak === 'en'), 'AI: engelska begärs'); await a.ctx.close();
    const b = await open({ settings: { ...BASE, ...PA }, ai: svar }); await b.page.evaluate(() => aiCall('tolka_mal', { text: 'starkare rygg', datum: today() }));
    ok(b.net.aiCalls.every(c => !('sprak' in c.body)), 'AI: svenska skickar samma sak som förut'); await b.ctx.close();
    const c = await open({ settings: { ...BASE, ...PA, lang: 'en' } });
    await c.ctx.route(/functions\/v1\/ai/, r => { const m = r.request().method(), h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }; if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
      const x = JSON.parse(r.request().postData()); return x.sprak ? r.fulfill({ status: 400, headers: h, json: { fel: 'ogiltigt_underlag' } }) : r.fulfill({ status: 200, headers: h, json: svar.body }) });
    ok((await c.page.evaluate(() => aiCall('tolka_mal', { text: 'stronger back', datum: today() }))).mening, 'AI: äldre serverfunktion ger svar ändå'); await c.ctx.close() }

  // 7. Text som skrivs på engelska tolkas på samma sätt i appen
  { const { page: p, errs, ctx } = await open({ settings: { ...BASE, lang: 'en' } });
    const r = await p.evaluate(() => ({ tal: ['5 miles in 45 min', 'ten push-ups', 'half an hour'].map(t => [...aiNums(t)]), min: ['legs and glutes, 45 min, gym', 'one hour of upper body', 'half an hour at home'].map(aiMinutesFrom), fokus: ['legs and glutes', 'chest and shoulders', 'my back', 'full body'].map(t => aiGuessFocus(t, [])), sv: ['ben och rumpa', 'bröst och axlar', 'ryggen', 'helkropp'].map(t => aiGuessFocus(t, [])) }));
    ok(r.tal[0].includes(5) && r.tal[1].includes(10) && r.tal[2].includes(30), 'engelsk text: tal förstås ' + JSON.stringify(r.tal)); ok(r.min.join() === '45,60,30', 'engelsk text: tid förstås ' + r.min);
    ok(JSON.stringify(r.fokus) === JSON.stringify(r.sv), 'engelsk text: samma fokus som på svenska ' + JSON.stringify([r.fokus, r.sv]));
    ok(!errs.length, 'engelsk text: inga JS-fel ' + errs.join('; ')); await ctx.close() }

  await br.close(); srv.close();
  let n = 0; out.forEach(([c, m]) => { console.log((c ? 'OK  ' : 'FEL ') + m); if (!c) n++ });
  console.log(n ? `${n} FEL av ${out.length}` : `ALLA OK (${out.length} kontroller)`); process.exit(n ? 1 : 0);
})();
