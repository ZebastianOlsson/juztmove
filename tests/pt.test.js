// Tester för PT-sidan och Tyck till: samtycke, förslag, godkännande, ångra, sparade texter, feedback och utvecklarens lista. All data är påhittad.
// Kör: python src/build.py && node tests/pt.test.js   (SKARM=mapp sparar skärmbilder)
const { chromium } = require('playwright');
const { serve, makeOpen, USER } = require('./ai-harness');
const BASE = { onb: { preset: true }, strength: 3, cardio: 2, stepGoal: 8000, moveGoal: 6, theme: 'auto', sound: false, mode: 'gen', level: 2, equip: 'gym', minutes: 45, goals: ['styrka'], goal: 'styrka', vardag: 'lite', vardagVald: 1, runLevel: '10k', runPref: 'band', v10: 12, issues: [] };
const PA = { ...BASE, pt: { on: true, consentAt: 1, v: 2 } };
const out = [], ok = (c, m) => out.push([!!c, m]);
(async () => {
  const srv = await serve(), browser = await chromium.launch(), open = makeOpen(browser, `http://localhost:${srv.address().port}/`);
  const shot = async (p, n) => { if (process.env.SKARM) await p.screenshot({ path: `${process.env.SKARM}/${n}.png` }) };
  const fraga = async (p, t) => { await p.evaluate(() => { ptM = []; ptV = null; go('pt') }); await p.fill('#ptTxt', t); await p.click('[data-ptfraga]'); await p.waitForTimeout(250) };
  const vy = p => p.evaluate(() => document.querySelector('#view').textContent.replace(/\s+/g, ' '));
  const slut = (errs, n) => ok(!errs.length, n + ': inga JS-fel ' + errs.join('|'));

  /* 1. Samtycket */
  { const { ctx, page: p, net, errs } = await open({ settings: BASE });
    net.ptTyp = null; net.pt = { andringar: [{ id: 'langd', varde: '30' }] };
    await p.click('.tab[data-tab="pt"]');
    ok(await p.$$eval('[data-ptval]', L => L.length === 2 && L.every(x => !x.checked)) && await p.isDisabled('[data-ptstart]'), 'första gången: två val, båda av, Fortsätt går inte att trycka');
    await shot(p, '1-samtycke');
    await p.click('[data-ptval="b"]'); ok(await p.isDisabled('[data-ptstart]'), 'bara att spara räcker inte');
    await p.click('[data-ptval="b"]'); await p.click('[data-ptval="a"]'); await p.click('[data-ptstart]');
    ok(await p.evaluate(() => S.settings.pt.on && S.settings.pt.v === 2 && S.settings.pt.consentAt > 0 && !S.settings.ptSpar && !(S.settings.ai && S.settings.ai.on)), 'PT godkänd: eget samtycke, texterna sparas inte och AI-hjälpen är oförändrad');
    await shot(p, '2-skriv');
    await fraga(p, 'Jag har bara 30 minuter');
    ok(net.ptCalls.length === 1 && !net.texter.length, 'utan godkännande sparas ingen text');
    ok(Object.keys(net.ptCalls[0].underlag).join() === 'messages' && Object.keys(net.ptLage).sort().join() === 'amnen,dagar,datum,forslag,onskemal,program,upplagg,veckodag' && !JSON.stringify(net.ptSteg).includes(USER.email), 'bara önskemålet, läget och verktygens svar skickas');
    ok(!net.aiCalls.length, 'inga andra AI-anrop när AI-hjälpen är av');
    slut(errs, 'samtycke'); await ctx.close() }
  for (const lang of ['sv', 'en']) { const { ctx, page: p, net, errs } = await open({ settings: { ...PA, lang, pt: { on: true, consentAt: 1 }, ptSpar: { on: true, consentAt: 1 } }, locale: lang === 'en' ? 'en-GB' : 'sv-SE' });
    if (lang === 'en') { await p.evaluate(() => { localStorage.setItem('rs-lang', 'en'); location.reload() }); await p.waitForTimeout(800) }
    await p.evaluate(() => go('pt')); const t = await vy(p); ok(!await p.$('#ptTxt') && (lang === 'en' ? /needs your yes again/ : /behöver ditt ja igen/).test(t) && await p.locator('[data-ptval]').count() === 1, lang + ': ett äldre ja räcker inte, och valet om sparade texter ligger kvar');
    if (lang === 'en') ok(!/[åäö]/i.test(t), 'en: godkännandet på engelska ' + t); await shot(p, '1b-nytt-samtycke-' + lang);
    await p.click('[data-ptval="a"]'); await p.click('[data-ptstart]'); ok(await p.evaluate(() => ptPa() && ptSparPa()) && await p.$('#ptTxt') && !net.ptCalls.length, lang + ': nytt ja öppnar chatten'); slut(errs, 'nytt samtycke ' + lang); await ctx.close() }

  /* 1b. Mål och svar i chatten */
  for (const lang of ['sv', 'en']) { const { ctx, page: p, net, errs } = await open({ settings: { ...PA, lang, goals: ['styrka', 'vikt'], goal: 'styrka', ptSpar: { on: true, consentAt: 1 } } });
    const S0 = () => p.evaluate(() => JSON.stringify([S.settings.goals, S.settings.mobMal || null, S.settings.strMal || null, S.settings.minutes])), rader = () => p.evaluate(() => (ptV ? ptV.rader : []).map(x => x.id + ':' + x.v).sort().join()), svara = async t => { await p.fill('#ptTxt', t); await p.click('[data-ptfraga]'); await p.waitForTimeout(300) };
    net.pt = { andringar: [{ id: 'mal_pa', varde: 'halsa' }, { id: 'rormal', varde: 'hoft' }, { id: 'styrkemal', varde: 'behall' }, { id: 'langd', varde: '30' }], svar: 'Här är ett förslag.' }; const fore = await S0();
    await fraga(p, 'Rörligare höfter, bättre hälsa, behålla styrkan, 30 minuter'); ok(!/vikt|halsa/.test(JSON.stringify(net.ptLage.upplagg)) && !net.ptRes.some(x => /vikt|hälsa/i.test(x.content)), lang + ': målet vikt skickas inte'); ok(await rader() === 'langd:30,mal_pa:halsa,rormal:hoft,styrkemal:behall', lang + ': alla nya mål går att föreslå ' + await rader());
    ok(await p.locator('[data-ptai]').count() === 1 && /AI/.test(await p.textContent('[data-ptai]')), lang + ': det står att PT är en AI'); await shot(p, '3b-forslag-' + lang);
    net.pt = { andringar: [{ id: 'rormal', varde: 'rygg' }, { id: 'langd', varde: '45' }] }; await svara('Hellre ryggen, och strunta i tiden. Ja, gör det!');
    const M = net.ptCalls[1].underlag.messages; ok(M.length === 3 && M[0].content.startsWith('Rörligare') && M[1].content === 'Här är ett förslag.' && /^Hellre/.test(net.ptLage.onskemal) && /mal_pa: halsa/.test(net.ptLage.forslag.join('|')) && !/vikt/i.test(JSON.stringify(net.ptLage)), lang + ': samtalet och förslaget följer med, aldrig vilka mål man har ' + JSON.stringify(net.ptLage.forslag));
    ok(await rader() === 'mal_pa:halsa,rormal:rygg,styrkemal:behall' && await S0() === fore, lang + ': förslaget ändras, inget annat fast svaret säger ja ' + await rader()); ok(net.texter.length === 2 && await p.locator('[data-ptu]').count() === 2 && !await p.inputValue('#ptTxt'), lang + ': båda texterna syns'); await shot(p, '3c-svar-' + lang);
    net.pt = { svar: 'Tryck på knappen så gäller det.' }; await svara('ja gör det'); ok(await S0() === fore && await rader() === 'mal_pa:halsa,rormal:rygg,styrkemal:behall' && await p.isVisible('[data-ptgor]'), lang + ': ja i text ändrar inget, förslaget och knappen är kvar');
    await p.click('[data-ptgor]'); await p.waitForTimeout(100); ok(await S0() === JSON.stringify([['styrka', 'vikt', 'halsa'], 'rorligare', 'behalla', 45]) || await p.evaluate(() => styrkaHall() && S.settings.goals.join() === 'styrka,vikt,halsa' && S.settings.mobOmr === 'rygg'), lang + ': ändras med knappen ' + await S0());
    ok(!await p.$('[data-ptgor]') && await p.locator('.ptgj').count() === 1, lang + ': förslaget blir en rad om vad som är ändrat'); await p.click('[data-ptangra]'); ok(await p.evaluate(() => S.settings.goals.join() === 'styrka,vikt' && !S.settings.mobMal && !styrkaHall()) && !await p.$('[data-ptangra]'), lang + ': går att ångra');
    await p.evaluate(() => { S.settings.goals = ['styrka', 'vikt', 'halsa'] }); net.pt = { andringar: [{ id: 'mal_pa', varde: 'kondition' }, { id: 'langd', varde: '30' }] }; await fraga(p, 'kondition 30'); ok(await rader() === 'langd:30' && await p.evaluate(() => ptM[1].nej.length === 1), lang + ': tre mål är fullt, det sägs');
    net.pt = { andringar: [{ id: 'mal_pa', varde: 'kondition' }, { id: 'mal_av', varde: 'styrka' }] }; await svara('ta bort styrka'); await p.click('[data-ptgor]'); await p.waitForTimeout(100); ok(await p.evaluate(() => S.settings.goals.join()) === 'vikt,halsa,kondition', lang + ': byte av mål ' + await S0());
    net.pt = { andringar: [{ id: 'mal_pa', varde: 'balans' }] }; await fraga(p, 'balans'); await p.click('[data-ptom]'); ok(await p.evaluate(() => S.settings.goals.length === 3 && !ptV), lang + ': Nej ändrar inget'); slut(errs, 'mål och svar ' + lang); await ctx.close() }

  /* 2. Förslag, godkänn och ångra */
  for (const scheme of ['light', 'dark']) { const { ctx, page: p, net, errs } = await open({ settings: { ...PA, ptSpar: { on: true, consentAt: 1 }, issues: ['axel'], vanor: [{ id: 'gront', fran: '2026-12-01' }] }, kost: { v: 1, ater: 'allt', undvik: ['laktos'], tal: [], gram: false, vikt: null, ts: 5, nytt: 'behåll' }, scheme });
    net.pt = { andringar: [{ id: 'vecka', varde: 'msmsmrm' }, { id: 'styrka', varde: '5' }, { id: 'langd', varde: '30' }, { id: 'niva', varde: '2' }, { id: 'kost', varde: 'veg' }, { id: 'mat_bort', varde: 'gluten' }, { id: 'besvar_pa', varde: 'knä' }, { id: 'tid10k', varde: '52' }, { id: 'okand', varde: 'x' }], kan_inte: ['Kalorier går inte att räkna i appen.', 'Du borde träna 9 gånger.'] };
    const fore = await p.evaluate(() => JSON.stringify(S.settings));
    await fraga(p, 'Hinner bara träna tisdag och torsdag, springa på lördag, max 30 min. Har slutat äta kött och gluten. Ont i knät.');
    const U = JSON.stringify([net.ptLage.upplagg, net.ptLage.dagar, net.ptRes.map(x => x.content)]);
    ok(!/laktos|axel|gront|kost|besv/i.test(U) && /vecka: [srm]{7}/.test(U), `${scheme}: matval, kostvanor och besvär följer inte med till AI:n`);
    ok(net.texter.length === 1 && net.texter[0].text.startsWith('Hinner'), `${scheme}: texten sparas när det är godkänt`);
    const R = await p.evaluate(() => ptV.rader.map(x => x.id).join());
    ok(R.split(',').sort().join() === 'besvar_pa,kost,langd,mat_bort,vecka', `${scheme}: bara giltiga ändringar som är nya (${R})`);
    const t = await vy(p);
    ok(/styrka tisdag, torsdag · löpning lördag/.test(t) && /Nu: 45 min\s*Nytt: 30 min/.test(t) && /Kalorier går inte/.test(t) && !/9 gånger/.test(t), `${scheme}: före och efter visas, påhittade siffror visas inte`);
    ok(await p.evaluate(f => { const a = JSON.parse(f); return Object.keys({ ...a, ...S.settings }).filter(k => !PT_FLYKTIG.includes(k) && !jeq(a[k] ?? null, S.settings[k] ?? null)).join() }, fore) === '', `${scheme}: inget ändras före godkännandet`);
    await shot(p, '3-forslag-' + scheme);
    await p.click('[data-ptgor]'); await p.waitForTimeout(100);
    const e = await p.evaluate(() => ({ st: S.settings, v: ptVecka(), k: KOST, tx: aiTxt.pt || '' }));
    ok(e.v === 'msmsmrm' && e.st.strength === 2 && e.st.cardio === 1 && e.st.minutes === 30 && e.st.issues.join() === 'axel,knä', `${scheme}: veckan ligger på rätt dagar och allt i förslaget gäller (${e.v})`);
    ok(e.k.ater === 'veg' && e.k.undvik.join() === 'laktos,gluten' && e.k.nytt === 'behåll' && !e.tx, `${scheme}: kosten ändrad, okända fält kvar, texten tömd`);
    ok(!/veg|gluten|kost|mat_/.test(JSON.stringify(e.st.ptHist)), `${scheme}: matval hamnar aldrig i inställningarna`);
    ok(/Du sa ja/.test(await vy(p)) && /Vegetariskt/.test(await vy(p)) && await p.evaluate(() => tab === 'pt'), `${scheme}: chatten visar vad som är ändrat, och man är kvar på PT`);
    await p.evaluate(() => { document.querySelector('.toast').classList.remove('on') }); await shot(p, '4-klart-' + scheme);
    await p.evaluate(() => { S.settings.minutes = 60; render() }); await p.click('[data-ptangra]'); await p.waitForTimeout(100);
    const a = await p.evaluate(() => ({ s: S.settings.strength, c: S.settings.cardio, m: S.settings.minutes, w: S.settings.weekPlan, k: KOST.ater + KOST.undvik.join(), t: document.querySelector('#toast').textContent }));
    ok(a.s === 3 && a.c === 2 && !a.w && a.k === 'alltlaktos' && a.m === 60 && /sedan dess är kvar/.test(a.t), `${scheme}: ångra lägger tillbaka allt utom det man själv ändrat sedan`);
    ok(await p.evaluate(f => { const a = JSON.parse(f), H = ['ptHist', 'seq', 'seqLog', 'genCur', 'minutes', 'genPeek', 'genOrig', 'splitIdx']; if (a.lar) a.lar.plan = (S.settings.lar || {}).plan; /* när schemat senast ändrades */ return Object.keys(a).filter(k => !H.includes(k) && !jeq(a[k], S.settings[k] ?? null)).join() }, fore) === '', `${scheme}: övriga inställningar är som före`);
    slut(errs, 'förslag ' + scheme); await ctx.close() }

  /* 3. Varje ändring i listan går att visa och utföra */
  { const { PT_ANDR } = await import('../supabase/functions/ai/uppgifter.ts');
    const V = { vecka: 'srmsmrm', styrka: '2', lopning: '3', langd: '20', niva: '3', utrustning: 'hantlar', mal: 'muskler,kondition', program: 'grund', upplagg: 'fast', vila: 'kort', lopmal: 'langre', lopniva: '5k', lopplats: 'ute', tid5k: '27', tid10k: '55', comeback: 'pa', besvar_pa: 'knä', besvar_av: 'axel', muskel_bort: 'Vader', muskel_med: 'Bål', ovning_bort: 'Bänkpress', ovning_med: 'Benpress', rorlighet: 'lang', backenbotten: 'pa', vardag: 'av', steg: '6000', pauser: '9', idag: 'r', flytta: 'ja', lattare: 'ja', extra: 'Bål:2', ovning_idag: 'Planka', extra_pass: 'r', lugn: '7:sjuk', lugn_slut: 'ja', kost: 'vegan', mat_bort: 'agg', mat_ok: 'laktos', vana_pa: 'salt', vana_av: 'gront', tema: 'dark', ljud: 'pa' };
    const S0 = { ...PA, issues: ['axel'], avoidGroups: ['Bål'], avoid: ['Benpress'], vanor: [{ id: 'gront', fran: '2026-12-01' }] };
    for (const lang of ['sv', 'en']) { const { ctx, page: p, errs } = await open({ settings: { ...S0, lang }, kost: { v: 1, ater: 'allt', undvik: ['laktos'], tal: [], ts: 5 }, locale: lang === 'en' ? 'en-GB' : 'sv-SE' });
      if (lang === 'en') { await p.evaluate(() => { localStorage.setItem('rs-lang', 'en'); location.reload() }); await p.waitForTimeout(800) }
      ok(await p.evaluate(K => K.slice().sort().join() === Object.keys(PT_A).sort().join(), Object.keys(PT_ANDR)), `${lang}: appen och servern har samma lista`);
      const fel = await p.evaluate(async V => { const F = [], bas = JSON.stringify(S.settings), kb = JSON.stringify(kostNu()), d0 = JSON.stringify(S.days), sista = {};
        for (const [id, v] of Object.entries(V)) { S.settings = JSON.parse(bas); KOST = JSON.parse(kb); S.days = JSON.parse(d0); swap = null;
          if (['idag', 'flytta', 'lattare'].includes(id)) { const q = seqInit(); q.res = null; S.settings.weekPlan = [...'smsmsmr']; setPlan(today(), 's') } if (id === 'lugn_slut') S.settings.pause = { from: today(), until: today(), reason: 'resa' };
          const x = ptRad(id, v); if (!x || !x.t || !x.f && x.f !== '' || !x.n || x.s || x.nej) { F.push(id + ' visas inte ' + JSON.stringify(x)); continue }
          sista[id] = [x.t, x.f, x.n].join(' | '); ptV = null; ptM = [{ v: 'u', t: 'x' }]; const bild = () => JSON.stringify([Object.entries(S.settings).filter(([k]) => !PT_FLYKTIG.includes(k)), S.days]), s0 = bild(), r = ptAndra(id, v); if (!r.ok || ptV.rader.length !== 1) { F.push(id + ' kom inte med i förslaget ' + JSON.stringify(r)); continue } if (s0 !== bild()) F.push(id + ' ändrade något före ja'); ptGor(); if (aiMsgs.pt) F.push(id + ' ' + aiMsgs.pt); const y = ptRad(id, v); if (!y.s && id !== 'lugn') F.push(id + ' blev inte gjord ' + JSON.stringify(y)); if (id === 'lugn' && !pauseNow()) F.push('lugn');
          const at = ptSenast()[0]; if (!at) F.push(id + ' saknas i senast'); else ptAngra(at.at); const z = ptRad(id, v); if (z.s) F.push(id + ' ångrades inte') }
        closeSheet(); return { F, sista } }, V);
      ok(!fel.F.length, `${lang}: alla ${Object.keys(V).length} ändringar visas, görs och går att ångra ${fel.F.join(' ; ')}`);
      if (lang === 'en') ok(!/[åäö]/i.test(JSON.stringify(Object.values(fel.sista))), 'en: ändringarna visas på engelska ' + Object.values(fel.sista).filter(x => /[åäö]/i.test(x)).join(' ; '));
      if (process.env.VISA) console.log(fel.sista);
      slut(errs, 'listan ' + lang); await ctx.close() } }

  /* 3b. Extra övningar i dag: från frågan till loggat pass */
  for (const lang of ['sv', 'en']) { const { ctx, page: p, net, errs } = await open({ settings: { ...PA, lang }, locale: lang === 'en' ? 'en-GB' : 'sv-SE' }), en = lang === 'en';
    if (en) { await p.evaluate(() => { localStorage.setItem('rs-lang', 'en'); location.reload() }); await p.waitForTimeout(800) }
    net.pt = { andringar: [{ id: 'extra', varde: 'Bål:2' }] }; await fraga(p, 'Kan du lägga till två magövningar som +logga annan träning på sidan idag?');
    const L = await p.evaluate(() => ptV.rader.map(x => [x.id, x.v])); ok(L.length === 2 && L.every(([id, n]) => id === 'ovning_idag') && await p.evaluate(L => L.every(([, n]) => EXDB.find(e => e.n === n).m === 'core' && !dagensOvn().has(n)), L), `${lang}: två magövningar föreslås, inga som redan är med i dag ${L.join(' ; ')}`);
    ok(await p.evaluate(() => !(S.days[today()] || {}).extra), `${lang}: inget sparas före Ja, ändra`); await shot(p, 'extra-forslag-' + lang);
    if (en) ok(!/[åäö]/i.test((await vy(p)).replace(/[“”].*?[“”]/s, '').replace('Kan du lägga till två magövningar som +logga annan träning på sidan idag?', '')), 'en: förslaget på engelska');
    const sch = await p.evaluate(() => ptVecka()); await p.click('[data-ptgor]'); await p.waitForTimeout(100); await p.evaluate(() => { go('idag') }); await p.waitForTimeout(100);
    ok(await p.locator('[data-extrakort] [data-ex]').count() === 2 && sch === await p.evaluate(() => ptVecka()), `${lang}: övningarna visas på Idag och schemat är detsamma`); await p.locator('[data-extrakort]').scrollIntoViewIfNeeded(); await shot(p, 'extra-idag-' + lang);
    await p.click('[data-extralog]'); await p.waitForTimeout(150); ok(await p.locator('.othex').count() === 2, `${lang}: loggen är ifylld`); await shot(p, 'extra-logg-' + lang);
    await p.click('[data-othsave]'); await p.waitForTimeout(150); ok(await p.evaluate(() => { const l = S.log[S.log.length - 1]; return l.activity === 'styrka' && l.ex.length === 2 && !extraNu().length && seqInit().res !== today() }) && !await p.$('[data-extrakort]'), `${lang}: loggat, rutan är borta och dagens pass är kvar`);
    net.pt = { andringar: [{ id: 'extra', varde: 'Nacke:2' }] }; await p.evaluate(() => { closeSheet(); go('pt') }); await fraga(p, 'nacke'); ok(/hittade ingen extra|couldn’t find an extra/.test(await vy(p)), `${lang}: finns ingen övning sägs det`);
    net.pt = { andringar: [{ id: 'ovning_idag', varde: 'Crunch' }, { id: 'extra_pass', varde: 'r' }] }; await fraga(p, 'crunch och löpning'); await p.click('[data-ptgor]'); await p.waitForTimeout(80); await p.evaluate(() => go('idag')); ok(await p.locator('[data-extrakort] [data-extra="r"]').count() === 1, `${lang}: extra löppass går att starta på Idag`); await shot(p, 'extra-pass-' + lang);
    await p.click('[data-extrabort="ovn"]'); await p.click('#toast button'); ok(await p.evaluate(() => extraNu().length) === 1, `${lang}: borttaget går att ångra`);
    slut(errs, 'extra ' + lang); await ctx.close() }

  /* 4. Gränser: för många pass, för många vanor, program, flera saker i samma text, feedback */
  { const { ctx, page: p, net, errs } = await open({ settings: { ...PA, vanor: [{ id: 'gront', fran: '2026-12-01' }, { id: 'salt', fran: '2026-12-01' }] } });
    net.pt = { andringar: [{ id: 'styrka', varde: '6' }, { id: 'vana_pa', varde: 'dryck' }], svar: 'Schemat kan ha högst sju pass i veckan, så sex styrkepass får inte plats.' };
    await fraga(p, 'Sex styrkepass och mer vatten'); ok(/högst sju pass/.test(await vy(p)) && /högst två kostvanor/.test(await vy(p)) && !await p.$('[data-ptgor]'), 'för många pass och vanor förklaras');
    net.pt = {}; await fraga(p, 'blå'); ok(/förstod inte riktigt/.test(await vy(p)), 'otolkbart: lugn rad');
    net.pt = { andringar: [{ id: 'niva', varde: await p.evaluate(() => String(S.settings.level)) }] }; await fraga(p, 'nivån jag har'); ok(/redan inställt/.test(await vy(p)) && !/förstod inte/.test(await vy(p)), 'gäller det redan sägs det, inte att texten var oklar');
    const igar = await p.evaluate(() => dkey(addDays(new Date(), -1)));
    net.pt = { andringar: [{ id: 'langd', varde: '30' }, { id: 'tid5k', varde: '28' }], logg: { text: 'sprang 5 km på 99 min', datum: igar }, feedback: true };
    net.ai = u => u === 'tolka_logg' ? { body: { resultat: { typ: 'lopning', titel: 'Löppass', minuter: 28, km: 5, anstrangning: null, kandes: null, ovningar: [] } } } : null;
    await fraga(p, 'Sprang 5 km på 28 min i går. Vill ha pass på 30 min. Knappen hoppar i appen.');
    ok(await p.$$eval('[data-ptvidare]', L => L.map(x => x.dataset.ptvidare).join()) === 'logg,feedback', 'flera saker i samma text får var sin ruta'); ok(await p.evaluate(() => ptV.rader.map(x => x.id).join()) === 'langd', 'tiden från ett gjort pass blir inte ens bästa tid'); await shot(p, '5-flera');
    await p.click('[data-ptgor]'); await p.waitForTimeout(100); await p.click('[data-ptvidare="logg"]'); await p.waitForTimeout(300);
    ok(net.userCalls[0].body.underlag.datum === igar && /28 min/.test(net.userCalls[0].body.underlag.text) && await p.inputValue('#runMin') === '28', 'passet öppnas för granskning på rätt dag, och en påhittad siffra i utdraget används inte');
    await p.click('[data-aisaverun]'); await p.waitForTimeout(200);
    await p.evaluate(() => { closeSheet(); go('pt') }); ok(await p.$$eval('[data-ptvidare]', L => L.map(x => x.dataset.ptvidare).join()) === 'feedback', 'det sparade passet är borta ur listan');
    await p.click('[data-ptvidare="feedback"]'); ok(/Knappen hoppar/.test(await p.inputValue('#fbTxt')), 'feedback ur texten följer med till Tyck till');
    for (const [n, svar, re] of [['kvot', { status: 429, body: { fel: 'kvot_slut' } }, /nya finns på måndag/], ['gammal server', { status: 400, body: { fel: 'okand_uppgift' } }, /går inte att nå/], ['inget nät', { abort: true }, /Ingen anslutning/]]) { net.pt = null; net.ptTyp = null; net.ai = svar; await p.evaluate(() => closeSheet()); await fraga(p, 'text'); ok(re.test(await vy(p)) && await p.inputValue('#ptTxt') === 'text', n + ': lugn rad, texten kvar') }
    slut(errs, 'gränser'); await ctx.close() }

  /* 4b. Svar på frågor och byte av styrkeupplägg */
  { const dag = n => new Date(Date.now() - n * 864e5).toLocaleDateString('sv-SE'), T = n => Date.now() - n * 864e5;
    const log = [[40, 60], [26, 62.5], [12, 65], [5, 70]].map(([n, kg]) => ({ type: 'styrka', date: dag(n), ts: T(n), title: 'Hela', min: 40, note: 'hemlig anteckning', ex: [{ n: 'Bänkpress', sets: [[String(kg), '8']], t: ['8'] }] })).concat([[20, 5, 6], [6, 6.5, 7]].map(([n, km, rpe]) => ({ type: 'löpning', date: dag(n), ts: T(n), rid: 'r-lugn', min: 35, km, rpe, pain: 6, area: 'Knä', title: 'Lugnt' }))).sort((a, b) => a.ts - b.ts);
    for (const lang of ['sv', 'en']) { const { ctx, page: p, net, errs } = await open({ settings: { ...PA, lang }, log, locale: lang === 'en' ? 'en-GB' : 'sv-SE' });
      if (lang === 'en') { await p.evaluate(() => { localStorage.setItem('rs-lang', 'en'); location.reload() }); await p.waitForTimeout(800) }
      const en = lang === 'en', sv = en ? 'It is going well. Your heaviest weight has gone from 60 to 70 kg.' : 'Det går framåt. I bänkpress har du gått från 60 kg till 70 kg, och längsta löppasset är 6,5 km.';
      net.agent = [{ verktyg: [['visa_utveckling', {}], ['visa_logg', { fran: dag(50), till: dag(0) }]] }, { text: sv }]; await fraga(p, en ? 'How am I doing?' : 'Hur går det för mig?'); net.agent = null; const nu = net.ptRes.map(x => x.content).join('\n');
      ok(/Bänkpress.*60 kg .*70 kg|Bench press.*60 kg .*70 kg/.test(nu) && /Längsta löppasset: 6[.,]5 km/.test(nu) && /Senaste 4 veckorna: 5 pass/.test(nu), lang + ': siffror ur loggen följer med ' + nu); ok(!/hemlig|(?<!på )knä(?![a-zåäö])|smärt|\bont\b/i.test(JSON.stringify([net.ptRes, net.ptLage.dagar, net.ptLage.upplagg])), lang + ': inga anteckningar eller besvär följer med ' + (JSON.stringify([net.ptRes, net.ptLage.dagar, net.ptLage.upplagg]).match(/.{30}(hemlig|(?<!på )knä(?![a-zåäö])|smärt|\bOnt\b).{20}/i) || [])[0]);
      ok((await vy(p)).includes(sv) && await p.locator('[data-ptgor]').count() === 0 , lang + ': svaret visas utan ändringar'); if (en) ok(!/[åäö]/i.test((await vy(p))), 'en: svarssidan på engelska ' + await vy(p)); await shot(p, 'svar-' + lang);
      await p.click('[data-ptny]'); ok(await p.inputValue('#ptTxt') === '', lang + ': tomt fält i en ny chatt');
      { const fore = await p.evaluate(() => JSON.stringify([S.settings.cardio, S.settings.strength, S.settings.uppl || null]));
        net.pt = { svar: en ? "It is going well. I'm changing the schedule to more runs. I have added a run. The schedule is now updated." : 'Det går bra. Jag ändrar schemat till fler löppass. Nu har jag lagt till ett löppass. Schemat är nu ändrat.', andringar: [{ id: 'program', varde: 'over' }] };
        await fraga(p, 'Hur går det och byt till Volym'); const t = await vy(p);
        ok((en ? /going well/ : /Det går bra/).test(t) && !/Jag ändrar|jag lagt|nu ändrat|now updated/i.test(t) && !/(?<!In the suggestion: )I('m changing| have added)/.test(t) && /I förslaget ändrar jag schemat|In the suggestion: I'm changing/.test(t), lang + ': svaret påstår aldrig att något redan är ändrat');
        ok((en ? /Nothing has changed yet/ : /Inget är ändrat än/).test(t) && await p.locator('[data-ptgor]').count() === 1, lang + ': svaret säger att förslaget väntar på ett ja');
        ok(fore === await p.evaluate(() => JSON.stringify([S.settings.cardio, S.settings.strength, S.settings.uppl || null])), lang + ': inget är ändrat före Ja, ändra');
        await p.locator('[data-ptom]').click(); ok(fore === await p.evaluate(() => JSON.stringify([S.settings.cardio, S.settings.strength, S.settings.uppl || null])) && await p.evaluate(() => ptV === null), lang + ': Nej, ändra inget lämnar allt som det var');
        ok(await p.evaluate(() => ['Bänkpressen har ökat från 60 till 62.5 kg.', 'Jag ser inga löppass än.', 'Vikten har ändrats sedan 2/12.', 'I can see 3 runs.', 'Jag lägger fram ett förslag på 3 pass.', 'Jag valde 2 övningar som är snälla mot ryggen.'].every(x => ptRensa(x, '60 62.5 2 12 3') === x)), lang + ': vanliga svar lämnas orörda'); }
      net.pt = { svar: 'Du är 43 % starkare.' }; await fraga(p, 'Hur mycket starkare är jag?'); ok(!/43/.test(await vy(p)) && (en ? /can’t answer/ : /inte svara säkert/).test(await vy(p)), lang + ': påhittad siffra visas inte');
      net.pt = { svar: en ? 'It is going well.' : 'Det går bra.', andringar: [{ id: 'program', varde: 'over' }, { id: 'upplagg', varde: 'fast' }] }; await fraga(p, 'Byt till Volym'); ok(await p.evaluate(() => ptV.rader.map(x => x.id).join()) === 'program' && await p.locator('[data-ptsvar]').count() === 1, lang + ': byte av upplägg och svar i samma text'); await shot(p, 'byt-' + lang);
      ok(await p.textContent('[data-ptgor]') === (en ? 'Yes, change it' : 'Ja, ändra') && await p.textContent('[data-ptom]') === (en ? 'No, change nothing' : 'Nej, ändra inget'), lang + ': ja och nej'); if (en) ok(!/[åäö]|veckan/i.test((await vy(p)).replace('Byt till Volym', '')), 'en: förslaget på engelska ' + await vy(p));
      const l0 = await p.evaluate(() => JSON.stringify(S.log)); await p.click('[data-ptgor]'); await p.waitForTimeout(150); ok(await p.evaluate(() => upplId() === 'over' && S.settings.strength === 4 && S.settings.cardio === 2) && await p.evaluate(() => JSON.stringify(S.log)) === l0, lang + ': Volym gäller, loggen och löppassen är kvar ' + await p.evaluate(() => JSON.stringify([S.settings.strength, S.settings.cardio])));
      await p.evaluate(() => { ptAngra(ptSenast()[0].at) }); ok(await p.evaluate(() => !upplId() && S.settings.strength === 3), lang + ': bytet går att ångra');
      slut(errs, 'svar ' + lang); await ctx.close() } }

  /* 5. Tyck till */
  for (const scheme of ['light', 'dark']) { const { ctx, page: p, net, errs } = await open({ settings: BASE, scheme });
    await p.evaluate(() => go('pt')); await p.click('[data-tyck]'); ok(await p.isDisabled('[data-fbskicka]'), scheme + ': tom feedback går inte att skicka');
    await p.fill('#fbTxt', 'Siffrorna hamnar utanför rutan.');
    const png = Buffer.from((await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 1200; c.height = 2600; const g = c.getContext('2d'); g.fillStyle = '#93DDB9'; g.fillRect(0, 0, 1200, 2600); return c.toDataURL('image/png') })).split(',')[1], 'base64');
    await p.setInputFiles('[data-fbbild]', { name: 'x.png', mimeType: 'image/png', buffer: png }); await p.waitForSelector('.fbbild img');
    ok(await p.isDisabled('[data-fbskicka]') && !(await p.isChecked('[data-fbok]')) && await p.inputValue('#fbTxt') === 'Siffrorna hamnar utanför rutan.', scheme + ': med bild krävs ett eget godkännande, texten är kvar');
    await p.click('[data-fbok]'); await shot(p, '6-tyck-' + scheme);
    net.fbSvar = { status: 502, body: { fel: 'serverfel' } }; await p.click('[data-fbskicka]'); await p.waitForTimeout(200);
    ok(/Texten finns kvar/.test(await p.textContent('#sheetBody')) && await p.$('.fbbild img'), scheme + ': fel vid skickandet, allt finns kvar');
    net.fbSvar = null; await p.click('[data-fbskicka]'); await p.waitForTimeout(200); const f = net.fb[1];
    ok(f && f.typ === 'fel' && f.bilder.length === 1 && f.bilder[0].startsWith('/9j/') && f.bilder[0].length < 700000 && Object.keys(f).sort().join() === 'bilder,enhet,svar,text,typ,version' && f.svar === USER.email, scheme + ': skickas med text, bild, version och typ av telefon');
    ok(!net.aiCalls.length && !net.ptCalls.length && await p.evaluate(() => !arkHar('#fbTxt')), scheme + ': går aldrig till AI:n, arket stängs');
    slut(errs, 'tyck till ' + scheme); await ctx.close() }

  /* 6. Inställningar, listan och utvecklaren */
  const nu = new Date().toISOString(), RAD = [{ id: 'a1', user_id: USER.id, typ: 'fel', text: 'Mitt <b>fel</b>', version: 'v1', enhet: 'iPhone', skapad: nu }, { id: 'a2', user_id: 'annan', typ: 'ide', text: 'Någon annans idé', version: 'v1', enhet: 'Android', skapad: nu }];
  { const { ctx, page: p, net, errs } = await open({ settings: { ...PA, ptSpar: { on: true, consentAt: 1 } } }); net.fbLista = RAD.slice(0, 1); net.texter = [{ text: 'x' }];
    await p.evaluate(() => { jagTill('ai') });
    await p.click('[data-settog="ptSpar"]'); await p.waitForTimeout(200); ok(!net.texter.length && net.rest.some(x => x.startsWith('DELETE pt_texter?user_id=eq.' + USER.id)) && await p.evaluate(() => S.settings.ptSpar.on === false && ptPa()), 'slutar man spara raderas texterna direkt, PT:n fungerar som förut');
    await p.click('[data-settog="pt"]'); await p.waitForTimeout(100); await p.evaluate(() => go('pt')); ok(await p.$('[data-ptstart]'), 'stänger man av PT:n frågar den igen');
    await p.evaluate(() => jagTill('fb')); await p.click('[data-fblista]'); await p.waitForTimeout(250);
    ok(/Det du har skickat/.test(await p.textContent('#sheetBody')) && /Mitt <b>fel/.test(await p.textContent('#fbLista')) && !/Sparade PT-texter/.test(await p.textContent('#fbLista')), 'man ser sin egen feedback, och text visas som text');
    await p.click('[data-fbradera]'); await p.waitForTimeout(150); ok(net.rest.some(x => x === 'DELETE feedback?id=eq.a1') && /tomt än så länge/.test(await p.textContent('#fbLista')), 'och kan radera den');
    slut(errs, 'inställningar'); await ctx.close() }
  { const { ctx, page: p, net, errs } = await open({ settings: BASE, hash: '#feedback' }); net.utv = true; net.fbLista = RAD; net.texter = [{ text: 'Sparad PT-text' }];
    ok(await p.$('#fbLista'), '#feedback öppnar listan'); await p.evaluate(() => showFeedback()); await p.waitForTimeout(250); const t = await p.textContent('#sheetBody');
    ok(/Någon annans idé/.test(t) && /från en användare/.test(t) && /Sparad PT-text/.test(t) && await p.$$eval('[data-fbradera]', L => L.length) === 1, 'utvecklaren ser all feedback och sparade texter, men raderar bara sin egen');
    await p.click('[data-fbvisa="a2"]'); await p.waitForTimeout(150); ok(await p.$('#fbLista img.aiimg'), 'bilder hämtas när man ber om dem'); await shot(p, '7-lista');
    slut(errs, 'utvecklaren'); await ctx.close() }

  /* 7. Bredd, textstorlek och engelska */
  { const { ctx, page: p, net, errs } = await open({ settings: { ...PA, lang: 'en' }, locale: 'en-GB' }); await p.evaluate(() => { if (!EN) { localStorage.setItem('rs-lang', 'en'); location.reload() } }); await p.waitForTimeout(700);
    net.pt = { andringar: [{ id: 'vecka', varde: 'msmsmrm' }, { id: 'kost', varde: 'veg' }, { id: 'lugn', varde: '7:sjuk' }], feedback: true }; const T = [];
    for (const w of [390, 320]) { await p.setViewportSize({ width: w, height: 800 }); await p.evaluate(() => { ptM = []; ptV = null; go('pt') }); T.push(await vy(p)); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && parseFloat(getComputedStyle(document.querySelector('#ptTxt')).fontSize) >= 16), w + ' px: skrivsidan ryms, 16 px i fältet');
      await fraga(p, 'Only Tuesday and Thursday'); T.push(await vy(p)); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), w + ' px: förslaget ryms') }
    ok(net.ptCalls[0].sprak === 'en', 'engelska: AI:n svarar på engelska'); await shot(p, '8-engelska');
    await p.evaluate(() => { S.settings.pt.on = false; render() }); T.push(await vy(p)); await p.evaluate(() => showTyck()); T.push(await p.textContent('#sheetBody'));
    ok(!/[åäö]/i.test(T.join(' ')), 'engelska: ingen svensk text ' + (T.join(' ').match(/\S*[åäö]\S*/gi) || []).join()); slut(errs, 'engelska'); await ctx.close() }
  await browser.close(); srv.close();
  const fel = out.filter(r => !r[0]); fel.forEach(r => console.log('FEL ' + r[1])); console.log(`${out.length - fel.length} av ${out.length} godkända`); process.exit(fel.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
