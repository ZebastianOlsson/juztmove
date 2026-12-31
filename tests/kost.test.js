// Kost: val av kost, anpassade kostvanor, måltidsidéer, rad vid dagens pass och privat lagring. Mockad Supabase, 390 px.
// Kör: python src/build.py && node tests/kost.test.js
const path = require('path');
const { chromium } = require('playwright');
const { serve, makeOpen, USER } = require('./ai-harness');
const SHOTS = process.env.AI_SHOTS || '';
const BASE = { onb: { preset: true }, strength: 3, cardio: 1, stepGoal: 8000, moveGoal: 6, theme: 'auto', sound: false, mode: 'gen', level: 2, equip: 'gym', minutes: 45, aiOffer: 'nej', ai: { on: true, consentAt: 1 } };
const pa2 = { ...BASE, halsaPa: true };
const K = o => ({ v: 1, ater: 'allt', undvik: [], tal: [], gram: false, vikt: null, ts: 5, ...o });
(async () => {
  const srv = await serve(), browser = await chromium.launch(), out = [], ok = (c, m) => out.push([!!c, m]), allErrs = [];
  const open0 = makeOpen(browser, `http://localhost:${srv.address().port}/`), open = async o => { const x = await open0(o); x.page.setDefaultTimeout(4000); return x };
  const shot = async (p, n) => { if (!SHOTS) return; await p.setViewportSize({ width: 390, height: 1900 }); await p.waitForTimeout(200); await p.screenshot({ path: path.join(SHOTS, n + '.png') }); await p.setViewportSize({ width: 390, height: 844 }) };
  const W = (p, ms = 250) => p.waitForTimeout(ms), txt = (p, s) => p.evaluate(s => (document.querySelector(s) || { textContent: '' }).textContent.replace(/\s+/g, ' '), s);
  const jag = p => p.evaluate(() => { kostOpp.add('kost').add('vanor'); go('kost') });

  { // Ny användare: inget ändras förrän man väljer något
    const { ctx, page, net, errs } = await open({ settings: BASE });
    ok(!(await page.$('[data-vanor]')), 'utan val syns inget om kost på Idag'); await jag(page); ok(await page.$$eval('.tab', L => L.map(x => x.dataset.tab).join()) === 'idag,kost,vecka,pt,framsteg,jag' && /Kostråd baserade på ditt mål/.test(await txt(page, '#view')) && await page.$$eval('[data-kostforslag] .hand', L => L.length) === 3, 'Kost är en egen flik bredvid Idag för alla'); await page.click('.tab[data-tab="jag"]'); ok(!(await page.$('[data-sec="kost"]')), 'och ligger inte kvar under Jag'); await page.click('.tab[data-tab="kost"]');
    ok(!net.kostWrites.length && await page.evaluate(() => !localStorage.getItem('rs-kost')), 'inget sparas av att titta'); allErrs.push(...errs); await ctx.close();
  }
  { // Gammal data: tidigare valda vanor och avbockningar finns kvar
    const { ctx, page, errs } = await open({ settings: { ...BASE, vanor: [{ id: 'fullkorn', fran: '2026-12-20' }, { id: 'fisk', fran: '2026-12-20' }] } });
    const t = await txt(page, '[data-vanor]'); ok(/Fullkorn i stället för vitt/.test(t) && /Bröd, pasta, gryn/.test(t) && /Fisk eller skaldjur/.test(t), 'gamla vanor visas som förut utan kostval');
    await page.click('[data-vana="fullkorn"]'); await W(page); ok(await page.evaluate(() => S.days[today()].vanor.fullkorn === 1), 'och bockas av som förut'); allErrs.push(...errs); await ctx.close();
  }
  for (const scheme of ['light', 'dark']) { // Hela flödet
    const { ctx, page, net, errs } = await open({ scheme, settings: { ...BASE, goals: ['muskler'], goal: 'muskler', vanor: [{ id: 'fullkorn', fran: '2026-12-20' }] } }); await jag(page);
    await page.click('[data-kund="fodmap"]'); await W(page); await page.click('[data-ktal="laktos"]'); await W(page); await page.click('[data-hvana="protein"]'); await W(page); await page.click('[data-knar="fullkorn:frukost"]'); await W(page);
    await page.fill('[data-kvikt]', '72,5'); await page.press('[data-kvikt]', 'Enter'); await page.evaluate(() => document.activeElement && document.activeElement.blur()); await W(page, 1000);
    ok(net.kost && net.kost.undvik.join() === 'fodmap' && net.kost.tal.join() === 'laktos' && net.kost.vikt === 72.5, 'valen sparas i egen rad, komma i vikt fungerar');
    ok(await page.evaluate(() => !/fodmap|72\.5/i.test(JSON.stringify(S))), 'valen ligger inte i det som följer med i säkerhetskopian');
    ok(!net.writes.some(w => /"doc":"(settings|days|log)[^]*fodmap/i.test(w)), 'och inte i andra rader');
    ok(await page.evaluate(() => S.settings.vanor.length === 2 && S.settings.vanor[0].nar === 'frukost' && S.settings.vanor[0].fran === '2026-12-20'), 'måltid läggs till utan att röra vanan');
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= 390) && await page.$eval('[data-kvikt]', x => parseFloat(getComputedStyle(x).fontSize) >= 16), 'ryms på 390 px, fält minst 16 px'); await shot(page, `kost-jag-${scheme}`);
    await page.evaluate(() => { S.days[today()] = { ...(S.days[today()] || {}), plan: 's' }; go('idag'); render() }); await W(page);
    const t = await txt(page, '[data-vanor]'); ok(/Till frukosten\. Passar dig: havregryn, quinoa eller råris/.test(t) && !/bröd|pasta/i.test(t), 'fullkorn anpassas efter FODMAP'); ok(/ägg, kyckling, fisk eller yoghurt/.test(t), 'protein utan bönor, yoghurt får vara med när laktos tåls');
    if (await page.evaluate(() => plannedFor(new Date()) === 's')) ok(/Till styrkepasset/.test(t) && /runt 115 gram/.test(t), 'rad vid styrkepass med gramspann'); else ok(false, 'kunde inte ställa in styrkedag');
    await page.evaluate(() => document.querySelector('[data-vanor]').scrollIntoView({ block: 'center' })); if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `kost-idag-${scheme}.png`) });
    await page.click('[data-kostide]'); await W(page); await page.click('[data-kostmal="l"]'); await W(page); const a = await txt(page, '[data-kostlista]'); await page.click('[data-kostfler]'); await W(page); const b = await txt(page, '[data-kostlista]');
    ok(a && b && a !== b, 'Visa andra byter idéer'); ok(/Vitlök/.test(await txt(page, '[data-kostbyten]')) && /innehållsförteckningen/.test(await txt(page, '#sheetBody')), 'byten och påminnelse om innehåll'); await shot(page, `kost-ideer-${scheme}`);
    allErrs.push(...errs); await ctx.close();
  }
  { // Filtret mot fristående ordlistor, för alla kombinationer av kost och upp till två undvikanden
    const { ctx, page, errs } = await open({ settings: BASE });
    const fel = await page.evaluate(() => {
      const kott = /kyckling|nöt(gryta|kött)|fläskfilé|köttfärs/i, fisk = /lax|torsk|tonfisk|makrill|strömming|sill|fisk/i, skal = /räk|mussl/i, agg = /ägg|omelett/i, mjolk = /yoghurt(?<!sojayoghurt)|kvarg|keso|ost(?!r)|halloumi/i;
      const F = { gluten: /bröd|(?<!glutenfri )pasta|bulgur|couscous|falafel|strömming|(?<!glutenfria )havregryn/i, laktos: /(?<!laktosfri )(?<!soja)\b(yoghurt|kvarg|keso|fetaost|halloumi)/i, mjolk, agg, notter: /nöt(?!gryta|kött)|mandl/i, jordnotter: /jordnöt/i, soja: /soja|tofu|tempeh|edamame/i, fisk, skaldjur: skal, fodmap: /bröd|pasta|bulgur|strömming|gryta|(?<!sköljda )linser|bönor(?<!gröna bönor)|kikärt|ärtsoppa|hummus|falafel|äpple|banan|mandl|cashew|sojadryck|sojayoghurt|edamame|lök|(?<!laktosfri )(?<!soja)\b(yoghurt|kvarg|keso|fetaost|halloumi)/i };
      const A = { allt: [], fisk: [kott], veg: [kott, fisk, skal], vegan: [kott, fisk, skal, agg, mjolk] }, U = K_UNDVIK.map(x => x[0]), L = [], tomt = [];
      const par = [[]]; U.forEach((a, i) => { par.push([a]); U.slice(i + 1).forEach(b => par.push([a, b])) });
      for (const ater in A) for (const undvik of par) { KOST = { ...kostTom(), ater, undvik }; const R = [...A[ater], ...undvik.map(u => F[u])];
        const T = [...Object.keys(K_MAL).flatMap(m => kostIdeer(m).map(i => i.t)), ...vanorVal().map(v => kostVana(v)).flatMap(v => /^Passar dig/.test(v.h) ? [v.h] : [])];
        T.forEach(t => R.forEach(r => { if (r.test(t)) L.push(ater + '+' + undvik + ': ' + t) })); Object.keys(K_MAL).forEach(m => { if (!kostIdeer(m).length) tomt.push(ater + undvik + m) });
        vanorVal().forEach(v => { const h = kostVana(v).h; if (h === v.h && v.ex) R.forEach(r => { if (r.test(h)) L.push('text ' + ater + '+' + undvik + ': ' + h) }) }) }
      KOST = { ...kostTom(), ater: 'vegan', undvik: U.filter(x => x) }; Object.keys(K_MAL).forEach(m => { if (!kostIdeer(m).length) tomt.push('allt stoppat ' + m) }); KOST = null;
      return { L: [...new Set(L)], tomt };
    });
    ok(!fel.L.length, 'inget förslag krockar med valen' + (fel.L.length ? ': ' + fel.L.slice(0, 12).join(' | ') : '')); ok(!fel.tomt.length, 'det finns alltid minst en idé ' + fel.tomt.join());
    ok(await page.evaluate(() => { const f = o => { KOST = { ...kostTom(), ...o }; return vanorVal().map(v => v.id) }; const v = f({ ater: 'vegan' }), a = f({}); KOST = null; return v.includes('b12') && v.includes('omega') && !v.includes('fisk') && !v.includes('charkfritt') && !a.includes('b12') && !a.includes('omega') }), 'veganskt ger B12 och omega-3 i stället för fisk och chark');
    ok(await page.evaluate(() => { KOST = null; S.settings.vanor = []; return kostPassRad('r', 45) === null && /potatis/.test(kostPassRad('r', 60).d) && kostPassRad('v', 0) === null }), 'korta löppass och vilodagar får ingen rad'); allErrs.push(...errs); await ctx.close();
  }
  { // Krock: vanan tas inte bort, man får välja
    const { ctx, page, errs } = await open({ settings: { ...BASE, vanor: [{ id: 'fisk', fran: '2026-12-20' }] }, kost: K({ ater: 'veg' }) });
    ok(/passar inte dina kostval/.test(await txt(page, '[data-vanor]')) && await page.evaluate(() => S.settings.vanor[0].id === 'fisk'), 'vana som krockar ligger kvar med en fråga'); await page.click('[data-kostoppna]'); await W(page, 400);
    ok(await page.evaluate(() => tab === 'kost' && document.querySelector('[data-kdel="vanor"]').open), 'och länken öppnar Kost'); allErrs.push(...errs); await ctx.close();
  }
  { // Min hälsa: råd nämner kosten, och förslag som krockar stoppas
    const halsa = { v: 1, us: [{ id: 'u1', titel: 'Test', datum: '2026-12-01', ts: 1, varden: [{ n: 'Testvärde', v: 2, t: null, e: '', lo: 1, hi: 3, g: 'blod' }], rad: [{ t: 'Fortsätt med FODMAP-kosten.', o: 'kost' }] }], plan: { ts: 1, fokus: [{ o: 'fetter', d: '' }], andr: [{ id: 'vana_fisk', text: 'Kostvana: Fisk eller skaldjur i dag. Ger bra fetter.', k: 'vana', v: 'fisk', f: 'fetter', d: '', st: 'ny' }, { id: 'vana_fullkorn', text: 'Kostvana: Fullkorn i stället för vitt.', k: 'vana', v: 'fullkorn', f: 'fetter', d: '', st: 'ny' }] } };
    const { ctx, page, net, errs } = await open({ settings: { ...BASE, halsaPa: true, halsaAi: { on: true, consentAt: 1 } }, halsa, kost: K({ ater: 'veg' }), ai: () => ({ body: { resultat: { fokus: [{ omrade: 'fetter', darfor: '' }], andringar: [] }, kvot: { anvant: 1, max: 40 } } }) }); await page.evaluate(() => setOpen.add('h')); await jag(page); await W(page);
    await page.evaluate(() => { jagTill('h') }); ok(!(await page.$('[data-hja="vana_fisk"]')) && await page.$('[data-hja="vana_fullkorn"]'), 'sparat förslag som krockar visas inte'); await jag(page); ok(/FODMAP nämns i råden/.test(await txt(page, '[data-kostsida]')), 'appen frågar när råden nämner FODMAP');
    await page.click('.note [data-kund="fodmap"]'); await W(page); ok(!/nämns i råden/.test(await txt(page, '[data-kostsida]')) && await page.evaluate(() => KOST.undvik.includes('fodmap') && KOST.ater === 'veg'), 'ja lägger till valet'); await page.evaluate(() => { jagTill('h') }); ok(/Passar dig: havregryn/.test(await txt(page, '[data-sec="h"]')), 'förslaget i Min hälsa visar vad som passar');
    await page.evaluate(() => { hOpen.add('forslag'); render() }); await page.click('[data-hforslag]'); await W(page, 700); const u = JSON.stringify((net.userCalls[0] || { body: {} }).body.underlag || {}), l = JSON.parse(u).andringar.map(a => a.id); ok(l.includes('vana_fullkorn') && !l.includes('vana_fisk') && !l.includes('vana_omega'), 'AI:n får bara vanor som passar'); ok(!/"ater"|undvik/.test(u), 'kostvalen skickas inte med'); allErrs.push(...errs); await ctx.close();
  }
  { // För dig: val ur påhittade värden och råd, utan AI
    const V = (n, v, lo, hi, g = 'blod') => ({ n, v, t: null, e: 'x', lo, hi, g }), U = (varden, rad) => ({ v: 1, us: [{ id: 'u1', titel: 'Test', datum: '2026-12-01', ts: 1, varden, rad }, { id: 'u0', titel: 'Förra', datum: '2025-11-01', ts: 0, varden: [V('LDL-kolesterol', 8.5, null, 3)], rad: [] }], plan: null });
    const halsa = U([V('LDL-kolesterol', 9.5, null, 3), V('Kvot kolesterol/HDL', 9, null, 3), V('Triglycerider', 1, null, 2), V('Ferritin', 50, 30, 300), V('Blodtryck höger arm, övre', 120, 90, 130, 'blodtryck')], [{ t: 'Undvik baljväxter.', o: 'kost' }, { t: 'Ät gärna mer grönsaker.', o: 'kost' }, { t: 'Alkohol: 2 glas.', o: 'vardag' }]);
    const pa = { ...BASE, halsaPa: true };
    for (const scheme of ['light', 'dark']) {
      const { ctx, page, net, errs } = await open({ scheme, settings: pa, halsa, kost: K({ undvik: ['fodmap'] }) });
      const d = await txt(page, '[data-kostdagens]'); ok(/Dagens kostråd/.test(d), 'Idag visar ett val för dig'); await page.evaluate(() => document.querySelector('[data-kostdagens]').scrollIntoView({ block: 'center' })); if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `fd-idag-${scheme}.png`) });
      await jag(page); const j = await page.$$eval('[data-kbas="halsa"] [data-kpunkt]', L => L.map(x => x.dataset.kpunkt)); const h = await txt(page, '[data-kbas="halsa"]'); ok(await page.evaluate(() => scrollY) === 0, 'sidan öppnas överst');
      ok(j.join().includes('rad0') && j.join().includes('fett,havre') && !j.includes('baljvaxter'), 'listan från hälsobesöket: ' + j); ok(/Kostråd baserade på ditt senaste hälsobesök ?Test, 1 december 2026/.test(h) && /Undvik baljväxter/.test(h) && !/9,5/.test(h), 'rubriken säger vilket besök, rådet står ordagrant och inga värden i listan: ' + h.slice(0, 90))
      const m = await page.$$eval('[data-kbas="mal"] [data-kpunkt]', L => L.map(x => x.dataset.kpunkt)); ok(m.length >= 3 && !m.some(x => j.includes(x)), 'målets lista upprepar inget: ' + m); await shot(page, `fd-jag-${scheme}`);
      await page.click('[data-kfordigopp]'); await W(page); const t = await txt(page, '#sheetBody'), ids = await page.$$eval('#sheetBody [data-kval]', L => L.map(x => x.dataset.kval)); await shot(page, `fd-blad-${scheme}`);
      ok(/LDL-kolesterol/.test(t) && /8,5 x 2025/.test(t) && !/Triglycerider|Ferritin|Kvot/.test(t), 'bara värden utanför referensen visas, med förra mätningen'); ok(!ids.includes('baljvaxter') && ids[0] === 'fett' && !ids.includes('alkohol') && !ids.includes('jarn') && !ids.includes('salt'), 'råd om att undvika respekteras, inga val utan grund: ' + ids);
      ok(!/bröd|cashew/i.test(t.split('Råd om mat')[0]) && /Undvik baljväxter/.test(t), 'valen följer FODMAP och råden visas ordagrant'); ok(await page.evaluate(() => document.getElementById('sheet').scrollWidth <= 390), 'ryms på 390 px');
      await page.evaluate(() => { closeSheet(); document.querySelectorAll('[data-kpunkt]').forEach(d => d.open = true) }); const G = async id => { await page.click(`[data-kbas] [data-kvalvana="${id}"]`); await W(page) }; await G('rapsolja');
      ok(await page.evaluate(() => S.settings.vanor.length === 1 && S.settings.vanor[0].id === 'rapsolja') && /Finns bland dina kostvanor/.test(await txt(page, '[data-kpunkt="fett"]')), 'ett råd blir en kostvana'); await G('gront'); await G('protein'); ok(await page.evaluate(() => S.settings.vanor.length === 2), 'högst två vanor');
      ok(!net.userCalls.length && !net.bg.some(c => /LDL|9\.5/.test(JSON.stringify(c.body))), 'inget skickas till AI:n'); /* Tidsstämplarnas millisekunder (…09.512Z) är inga hälsovärden. */ ok(!/9[.,]5/.test(net.writes.join().replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, '')) && await page.evaluate(() => !/LDL/.test(JSON.stringify(localStorage))), 'värdena hamnar inte på telefonen eller i andra rader'); allErrs.push(...errs); await ctx.close();
    }
    const { ctx, page, errs } = await open({ settings: pa, halsa });
    const R = await page.evaluate(() => { const V = (n, v, lo, hi) => ({ n, v, t: null, e: '', lo, hi, g: 'blod' }), f = (varden, rad = [], k = {}) => { HALSA = { v: 1, us: [{ id: 'a', titel: '', datum: '2026-12-01', ts: 1, varden, rad }], plan: null }; KOST = { ...kostTom(), ...k }; return kostForDig() }, id = D => D.val.map(x => x.id);
      return { ok: f([V('LDL-kolesterol', 2, null, 3)]), jarn: id(f([V('Ferritin', 5, 30, 300)])), hogtJarn: id(f([V('Ferritin', 900, 30, 300)])), vegan: id(f([V('LDL-kolesterol', 9, null, 3), V('Triglycerider', 9, null, 2)], [], { ater: 'vegan' })), urat: id(f([V('Urat', 900, 200, 400), V('Triglycerider', 9, null, 2)])), tryck: id(f([V('Blodtryck höger arm, övre', 170, 90, 130)])), abi: id(f([V('Ankel-arm-index höger', 2, 0.9, 1.3)])), utanRef: id(f([V('LDL-kolesterol', 9, null, null)])) } });
    ok(R.ok.omr.length === 0 && R.ok.matt === 1 && R.ok.val.length === 1, 'allt inom referensen ger bara träningsvalet'); ok(R.jarn.slice(0, 3).join() === 'jarn,jarnfrukt,jarnkaffe' && !R.hogtJarn.includes('jarn'), 'lågt järn ger järnval, högt gör det inte'); ok(!R.vegan.includes('fisk') && !R.vegan.includes('chark') && R.vegan.includes('havre'), 'veganskt utan fisk och chark'); ok(!R.urat.includes('fisk') && R.urat[0] === 'dryck', 'högt urat tar bort fet fisk'); ok(R.tryck[0] === 'salt' && R.abi.join() === 'protein' && R.utanRef.join() === 'protein', 'blodtryck ger salt, annat och värden utan referens ger inget');
    await page.evaluate(() => { S.settings.halsaPa = false; KOST = null; S.settings.vanor = []; go('idag'); render() }); ok(!(await page.$('[data-vanor]')), 'utan Min hälsa och kostval syns inget'); allErrs.push(...errs); await ctx.close();
  }
  { // Kostrekommendationer ur målet, för den som inte har något hälsobesök
    for (const scheme of ['light', 'dark']) {
      const { ctx, page, net, errs } = await open({ scheme, settings: { ...BASE, goals: ['muskler'], goal: 'muskler' } }); await page.evaluate(() => { go('kost') });
      const L = () => page.$$eval('[data-kbas="mal"] [data-kpunkt]', L => L.map(x => x.querySelector('summary').textContent)); let l = await L();
      ok(!(await page.$('[data-kbas="halsa"]')) && /Kostråd baserade på ditt mål ?Bygga muskler/.test(await txt(page, '[data-kbas="mal"]')), 'utan hälsobesök visas bara målet'); ok(l.length === 5 && /1,6 gram protein per kilo/.test(l[0]) && /frukosten/.test(l[1]) && /varje måltid/.test(l[2]), 'muskelmålet: ' + l.join(' | '));
      await page.fill('[data-kvikt]', '80,5'); await page.press('[data-kvikt]', 'Enter'); await page.evaluate(() => document.activeElement.blur()); await W(page, 900); l = await L();
      ok(/runt 130 gram protein om dagen/.test(l[0]) && /runt 35 gram per gång/.test(l[2]) && net.kost.vikt === 80.5, 'vikten ger gram direkt: ' + l[0] + ' | ' + l[2]); await page.evaluate(() => window.scrollTo(0, 0)); await shot(page, `rek-mal-${scheme}`);
      await page.click('[data-kpunkt="frukost"] summary'); await page.click('[data-kpunkt="protein"] summary'); await W(page); ok(/3 ägg \(20 g\)/.test(await txt(page, '[data-kpunkt="frukost"]')), 'punkten öppnas med exempel'); await page.click('[data-kpunkt="protein"] [data-kvalvana]'); await W(page);
      ok(await page.evaluate(() => S.settings.vanor[0].id === 'protein' && document.querySelector('[data-kpunkt="protein"]').open), 'kan bli kostvana och ligger kvar öppen'); await shot(page, `rek-oppen-${scheme}`); allErrs.push(...errs); await ctx.close();
    }
    const { ctx, page, errs } = await open({ settings: { ...BASE, halsaPa: true } });
    const R = await page.evaluate(() => { const V = (n, v, lo, hi, e = '') => ({ n, v, t: null, e, lo, hi, g: 'blod' }), f = (goals, varden, k = {}, ex = {}) => { HALSA = varden ? { v: 1, us: [{ id: 'a', titel: '', datum: '2026-12-01', ts: 1, varden, rad: [] }], plan: null } : null; KOST = { ...kostTom(), ...k }; Object.assign(S.settings, { goals, goal: goals[0], runGoal: null }, ex); const r = kostRek(); return { h: r.halsa.map(x => x.id), m: r.mal.map(x => x.id), t: r.mal.map(x => x.t + ' ' + x.d).join(' '), njur: r.njur } };
      const alla = GOAL_KEYS.map(g => f([g])), tung = f(['muskler'], null, { vikt: 140 }), vegan = f(['muskler'], null, { ater: 'vegan', vikt: 70 }), halsoVikt = f(['muskler'], [V('Vikt', 90, null, null, 'kg'), V('LDL-kolesterol', 9, null, 3)]), sparad = JSON.stringify([KOST, S.settings, localStorage]);
      const allt = [], ord = /kyckling|lax|tonfisk|räkor|ägg|kvarg|keso|yoghurt(?<!sojayoghurt)/i; GOAL_KEYS.forEach(g => { const x = f([g], null, { ater: 'vegan', undvik: ['soja', 'fodmap', 'gluten', 'notter'] }); if (ord.test(x.t) || !x.m.length || /undefined|exempel \.|: \./.test(x.t)) allt.push(g + ': ' + x.t) });
      return { alla, tung, vegan, ord: ord.test(vegan.t), halsoVikt, sparad: /"vikt":90/.test(sparad), allt, njur: f(['muskler'], [V('eGFR', 40, 60, null), V('Vikt', 90, null, null, 'kg')]), tva: f(['muskler', 'kondition']), lop: f(['balans']) } });
    ok(R.alla.every(x => x.m.length === 5 && new Set(x.m).size === 5), 'alla mål ger fem punkter ' + R.alla.map(x => x.m.length)); ok(/runt 160 gram/.test(R.tung.t), 'hög vikt räknas på högst 100 kilo'); ok(!R.ord && /tofu/.test(R.vegan.t), 'vegansk kost får veganska exempel'); ok(!R.allt.length, 'hårt begränsad kost krockar aldrig ' + R.allt.join(' || '));
    ok(/runt 145 gram/.test(R.halsoVikt.t) && !R.sparad && R.halsoVikt.h[0] === 'fett', 'vikten från hälsobesöket används utan att sparas'); ok(R.njur.njur && !/gram/.test(R.njur.t), 'njurvärde utanför referensen ger inga gram'); ok(R.tva.m.length === 6 && R.tva.m.includes('lang'), 'två mål blandas: ' + R.tva.m);
    allErrs.push(...errs); await ctx.close();
    const e = await open({ settings: { ...pa2, lang: 'en', goals: ['muskler', 'kondition'], goal: 'muskler' }, halsa: { v: 1, us: [{ id: 'a', titel: 'Undersökning', datum: '2026-12-01', ts: 1, varden: [['LDL-kolesterol', 9, null, 3], ['Vikt', 80, null, null], ['Ferritin', 5, 30, 300]].map(([n, v, lo, hi]) => ({ n, v, t: null, e: '', lo, hi, g: 'blod' })), rad: [] }], plan: null } }); await jag(e.page); await e.page.evaluate(() => document.querySelectorAll('[data-kostsida] details').forEach(d => d.open = true)); await W(e.page);
    const en = await txt(e.page, '[data-krek]'); ok(/based on your latest health check/.test(en) && /around 130 grams of protein a day/.test(en) && !/[åäö]/i.test(en) && !/styrketr/.test(en), 'på engelska: ' + (en.match(/.{20}[åäö].{20}/i) || [''])[0]); await e.page.click('[data-kfordigopp]'); await W(e.page); const eb = (await txt(e.page, '#sheetBody')); ok(!/[åäö]/i.test(eb), 'och bladet med värdena ' + (eb.match(/.{20}[åäö].{20}/i) || [''])[0]); await shot(e.page, 'rek-en'); for (const w of [320, 390]) { await e.page.setViewportSize({ width: w, height: 700 }); ok(await e.page.evaluate(() => { closeSheet(); go('kost'); return document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.tab')].every(b => { const r = document.createRange(); r.selectNodeContents(b); const a = r.getBoundingClientRect(), c = b.getBoundingClientRect(); return a.left >= c.left - .5 && a.right <= c.right + .5 && c.width >= 44 && c.height >= 44 }) }), 'sex flikar ryms på ' + w + ' px (engelska)') }
    allErrs.push(...e.errs); await e.ctx.close();
    const sm = await open({ settings: BASE }); await sm.page.setViewportSize({ width: 320, height: 700 }); ok(await sm.page.evaluate(() => { go('kost'); return document.documentElement.scrollWidth <= 320 && [...document.querySelectorAll('.tab')].every(b => { const r = document.createRange(); r.selectNodeContents(b); const a = r.getBoundingClientRect(), c = b.getBoundingClientRect(); return a.left >= c.left - .5 && a.right <= c.right + .5 && c.width >= 44 && c.height >= 44 }) }), 'och på svenska på 320 px'); if (SHOTS) await sm.page.screenshot({ path: path.join(SHOTS, 'kost-320.png') }); allErrs.push(...sm.errs); await sm.ctx.close();
  }
  { // Lagring: utan konto, från molnet, osparat lokalt val vinner om det är nyare, utloggning
    const a = await open({ login: false, local: { settings: BASE, days: {}, log: [], uid: null } }); await a.page.evaluate(() => closeSheet()); await jag(a.page); await a.page.click('[data-kater="veg"]'); await W(a.page); await a.page.reload(); await W(a.page, 700);
    ok(await a.page.evaluate(() => KOST && KOST.ater === 'veg'), 'utan konto finns valet kvar på telefonen'); allErrs.push(...a.errs); await a.ctx.close();
    const b = await open({ settings: BASE, kost: K({ ater: 'vegan', framtid: { x: 1 } }) }); ok(await b.page.evaluate(() => KOST.ater === 'vegan'), 'valet hämtas från kontot'); await jag(b.page); await b.page.click('[data-kund="gluten"]'); await W(b.page, 1000); ok(b.net.kost.framtid && b.net.kost.undvik[0] === 'gluten', 'okända fält behålls');
    await b.page.evaluate(() => { const v = JSON.parse(localStorage.getItem('rs-kost')); v.o = 1; v.k.ater = 'fisk'; v.k.ts = Date.now() + 1e5; localStorage.setItem('rs-kost', JSON.stringify(v)) }); await b.page.reload(); await W(b.page, 1000); ok(b.net.kost.ater === 'fisk' && await b.page.evaluate(() => KOST.ater === 'fisk' && !kostOsparad), 'osparat val från telefonen skickas upp');
    await b.page.evaluate(() => { jagTill('a'); render(); document.querySelector('[data-logout]').click() }); await W(b.page, 900); ok(await b.page.evaluate(() => !localStorage.getItem('rs-kost')), 'utloggning tar bort valen från telefonen'); allErrs.push(...b.errs); await b.ctx.close();
    const c = await open({ settings: BASE, local: { settings: BASE, days: {}, log: [], uid: 'nagon-annan' } }); await c.page.evaluate(() => localStorage.setItem('rs-kost', JSON.stringify({ uid: 'nagon-annan', k: { v: 1, ater: 'vegan', undvik: [], tal: [], ts: 9e15 }, o: 1 }))); await c.page.reload(); await W(c.page, 800); ok(await c.page.evaluate(() => !KOST) && !c.net.kostWrites.length, 'ett annat kontos val följer inte med'); allErrs.push(...c.errs); await c.ctx.close();
  }
  ok(!allErrs.length, 'inga JS-fel ' + allErrs.slice(0, 3).join(' | '));
  out.forEach(([c, m]) => console.log((c ? '✓ ' : '✗ ') + m)); const f = out.filter(x => !x[0]).length; console.log(`${out.length - f} av ${out.length} klara`);
  await browser.close(); srv.close(); process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
