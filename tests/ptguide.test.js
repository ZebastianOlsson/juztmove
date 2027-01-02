// PT:ns guide till appen: varje knapp och rubrik i guiden finns i appen, varje sida går att öppna, och svar om appen visas rätt. Påhittad data.
// Kör: python src/build.py && node tests/ptguide.test.js   (SKARM=mapp sparar skärmbilder)
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const { serve, makeOpen, ROOT } = require('./ai-harness');
const PA = { onb: { preset: true }, strength: 3, cardio: 2, stepGoal: 8000, moveGoal: 6, sound: false, mode: 'gen', level: 2, equip: 'gym', minutes: 45, goals: ['styrka'], goal: 'styrka', vardag: 'full', runLevel: '10k', runPref: 'band', issues: [], pt: { on: true, consentAt: 1, v: 2 } };
const out = [], ok = (c, m) => out.push([!!c, m]);
(async () => {
  const { valideraAgent, UPPGIFTER } = await import('../supabase/functions/ai/uppgifter.ts'), P = UPPGIFTER.pt;
  const srv = await serve(), browser = await chromium.launch(), open = makeOpen(browser, `http://localhost:${srv.address().port}/`);
  const fraga = async (p, t) => { await p.evaluate(() => { closeSheet(); ptM = []; ptV = null; go('pt') }); await p.fill('#ptTxt', t); await p.click('[data-ptfraga]'); await p.waitForTimeout(250) };
  const kat = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/en.json'), 'utf8')).text, src = fs.readFileSync(path.join(ROOT, 'src/index.src.html'), 'utf8'), a = src.indexOf('const PT_GUIDE={'), utan = src.slice(0, a) + src.slice(src.indexOf('/* Raderna som skickas', a));
  const enOrd = new Set(Object.values(kat));
  /* Något nytt i appen (sida, blad, del eller val i Inställningar) fälls tills guiden är genomgången.
     Skriv om raden i PT_GUIDE på båda språken, eller konstatera att den redan täcker det, och kör sedan med GUIDE=klar. */
  const alla = rx => [...utan.matchAll(rx)].map(m => m[1]), fil = path.join(__dirname, 'ptguide.kant.json');
  const nu = [...new Set([...alla(/function ((?:show|view)[A-ZÅÄÖ]\w*)/g), ...alla(/setSec\('(\w+)'/g).map(k => 'del ' + k), ...alla(/\b(?:sTog|sOpt|sStep|sCards)\('(\w+)'/g).map(k => 'val ' + k), ...alla(/data-tab="(\w+)"/g).map(k => 'flik ' + k), ...Object.keys(JSON.parse('{' + alla(/const T=\[(\['plan'.*?\])\];/g).join().replace(/\['(\w+)','[^']*'\]/g, '"$1":1') + '}')).map(k => 'plan ' + k)])].sort();
  if (process.env.GUIDE === 'klar') fs.writeFileSync(fil, JSON.stringify(nu, null, 1) + '\n');
  const kant = JSON.parse(fs.readFileSync(fil, 'utf8')), nytt = nu.filter(x => !kant.includes(x)), bort = kant.filter(x => !nu.includes(x));
  ok(!nytt.length && !bort.length, `guiden är genomgången efter senaste ändringen i appen. Nytt: ${nytt.join(', ') || 'inget'}. Borttaget: ${bort.join(', ') || 'inget'}`);
  const delar = alla(/setSec\('(\w+)'/g).filter(k => k !== 'dbg'), G0 = src.slice(a, src.indexOf('/* Raderna som skickas', a));
  ok(delar.length > 12 && delar.every(k => G0.includes(`ptDel('${k}')`)), 'varje del i Inställningar har en rad i guiden ' + delar.filter(k => !G0.includes(`ptDel('${k}')`)).join());
  for (const lang of ['sv', 'en']) {
    const { ctx, page: p, net, errs } = await open({ settings: { ...PA, lang, halsaPa: true, ai: { on: true, consentAt: 1 } } }), en = lang === 'en';
    /* Guiden stämmer med appen */
    const G = await p.evaluate(() => ptGuide('')), namn = [...new Set(G.flatMap(r => [...r.matchAll(/[”“]([^”“]+)”/g)].map(m => m[1])))];
    const saknas = namn.filter(n => en ? !enOrd.has(n) : !utan.includes(n));
    ok(namn.length > 60 && !saknas.length, `${lang}: alla ${namn.length} knappar och rubriker i guiden finns i appen ${saknas.join(', ')}`);
    ok(!G.some(r => /undefined|null|\{\d/.test(r)) && (!en || !G.some(r => /[åäö]/.test(r))), `${lang}: guiden är hel och på rätt språk`);
    const U = { text: 'Vad är superset och hur gör man marklyft?', datum: '2026-12-30', veckodag: 'onsdag', nu: [], ovningar: [], guide: await p.evaluate(() => ptGuide('Vad är superset och hur gör man marklyft / deadlift?')) };
    ok(P.underlag(U, P.maxTecken).ok && U.guide.some(r => /^ord: Superset/.test(r)) && U.guide.some(r => /^ovning: /.test(r)), `${lang}: servern tar emot guiden, ord och övningar i frågan förklaras`);
    /* Varje sida går att öppna */
    const K = await p.evaluate(() => Object.keys(PT_GUIDE).filter(k => ptVisa(k, '')));
    const fel = []; for (const k of K) { const f = await p.evaluate(async k => { const x = PT_GUIDE[k]; closeSheet(); go('pt'); ptVisa(k, '').ga(); await new Promise(r => setTimeout(r, 90)); const d = k => { const e = document.querySelector(`#view [data-sec="${k}"]`); return !!e && (e.tagName !== 'DETAILS' || e.open) }, m = String(x[2]).match(/ptDel\('(\w+)'\)/); return m ? tab === 'jag' && d(m[1]) : k === 'upplagg' ? document.querySelector('#sheet').classList.contains('open') : tab !== 'pt' }, k); if (!f) fel.push(k) }
    ok(K.length >= 26 && !fel.length, `${lang}: alla ${K.length} sidor öppnas från svaret ${fel.join()}`);
    /* Exemplen */
    await p.evaluate(() => { closeSheet(); go('pt') }); const syns = () => p.$$eval('.ptex', L => L.filter(x => x.checkVisibility()).length);
    if (process.env.SKARM) await p.screenshot({ path: `${process.env.SKARM}/pt-exempel-${lang}.png`, fullPage: true });
    ok(await syns() === 3, `${lang}: tre exempel syns från början`); await p.click('[data-ptexmer]>summary'); await p.waitForTimeout(80); ok(await syns() >= 20 && await p.evaluate(() => ptExOpen), `${lang}: fler exempel bakom knappen`);
    if (process.env.SKARM) await p.screenshot({ path: `${process.env.SKARM}/pt-exempel-fler-${lang}.png`, fullPage: true });
    const sist = p.locator('.ptex').last(), st = await sist.locator('span').first().textContent(); await sist.click(); ok(await p.inputValue('#ptTxt') === st && !net.ptCalls.length, `${lang}: exemplet hamnar i rutan utan att skickas`);
    /* Ett svar om appen */
    net.pt = { svar: null, hjalp: en ? 'Tap the day at the top of Today and choose “Add a session”.' : 'Tryck på dagen överst på Idag och välj ”Lägg till ett pass”.', visa: 'glomt', undersokning: null };
    await fraga(p, 'Hur loggar jag ett pass jag glömde?');
    ok(net.ptCalls[0].lage.amnen.split(', ').length > 25 && /glomt/.test(net.ptCalls[0].lage.amnen) && valideraAgent(net.ptCalls[0].underlag).ok && /^glomt: /.test(net.ptRes[0].content), `${lang}: ämnena följer med frågan och PT:n kan slå upp dem`);
    ok(await p.isVisible('[data-ptsvar]') && await p.isVisible('[data-ptny]') && !await p.$('[data-ptgor]'), `${lang}: svaret visas utan ändringsförslag`);
    if (process.env.SKARM) await p.screenshot({ path: `${process.env.SKARM}/pt-hjalp-${lang}.png` });
    await p.click('[data-ptvisa]'); ok(await p.evaluate(() => tab) === 'idag', `${lang}: knappen öppnar sidan`);
    net.pt = { svar: null, hjalp: en ? 'Tap 47 times.' : 'Tryck 47 gånger.', visa: 'finnsinte', undersokning: null }; await fraga(p, 'Hur gör jag?');
    ok(!await p.$('[data-ptvisa]') && !/47/.test(await p.textContent('[data-ptsvar]')), `${lang}: påhittad siffra och okänd sida visas inte`);
    /* En undersökning */
    await p.evaluate(() => { HALSA = halsaTom(); H = null }); net.pt = { svar: null, hjalp: null, visa: 'halsa', undersokning: 'LDL 3,4' }; await fraga(p, 'Jag fick LDL 3,4 på provet i dag');
    ok(await p.isVisible('[data-ptvidare="undersokning"]') && true, `${lang}: undersökningen känns igen`);
    if (process.env.SKARM) await p.screenshot({ path: `${process.env.SKARM}/pt-undersokning-${lang}.png` });
    await p.click('[data-ptvidare="undersokning"]'); await p.waitForTimeout(200);
    ok(await p.inputValue('[data-hegen]') === 'Jag fick LDL 3,4 på provet i dag' && !net.halsaWrites.length && !net.aiCalls.some(c => c.body.uppgift === 'tolka_undersokning'), `${lang}: texten följer med till Min hälsa, inget läses av eller sparas`);
    ok(!await p.evaluate(() => /LDL/.test(JSON.stringify(S.settings))), `${lang}: värdet hamnar inte i inställningarna`);
    if (process.env.SKARM) await p.screenshot({ path: `${process.env.SKARM}/pt-minhalsa-${lang}.png` });
    ok(!errs.length, `${lang}: inga JS-fel ${errs.join('|')}`); await ctx.close() }
  /* Utan Min hälsa nämns den aldrig */
  { const { ctx, page: p, net, errs } = await open({ settings: PA });
    ok(!await p.evaluate(() => ptGuide('').some(r => /^halsa:|Min hälsa/.test(r)) || !!ptVisa('halsa', '')), 'utan Min hälsa: guiden nämner den inte');
    net.pt = { svar: null, hjalp: null, visa: null, undersokning: 'LDL 3,4' }; await fraga(p, 'LDL 3,4'); ok(!await p.$('[data-ptvidare]') && /kan inte läsa in hälsoundersökningar/.test(await p.textContent('#view')), 'utan Min hälsa: det sägs att det inte går');
    ok(!errs.length, 'utan Min hälsa: inga JS-fel ' + errs.join('|')); await ctx.close() }
  await browser.close(); srv.close();
  const bad = out.filter(x => !x[0]); out.forEach(([c, m]) => console.log((c ? 'OK  ' : 'FEL ') + m)); console.log(`${out.length - bad.length}/${out.length}`); process.exit(bad.length ? 1 : 0);
})();
