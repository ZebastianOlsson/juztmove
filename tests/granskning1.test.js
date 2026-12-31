// Tester för det som kom ur granskningen: lugnare löpstart, bål och vader varje vecka, välkomst efter uppehåll, styrka för nacke och axlar. All data är påhittad.
// Kör: python src/build.py && node tests/granskning1.test.js   (SKARM=mapp sparar skärmbilder)
const { chromium } = require('playwright');
const { serve, makeOpen } = require('./ai-harness.js');
const BASE = { onb: { at: '2026-01-01' }, strength: 3, cardio: 2, stepGoal: 8000, moveGoal: 6, theme: 'auto', sound: false, mode: 'gen', level: 1, equip: 'gym', minutes: 30, aiOffer: 'nej', goals: ['balans'], goal: 'balans', vardag: 'av', runLevel: 'nyb', runPref: 'ute', issues: [] };
const out = [], ok = (c, m) => out.push([!!c, m]);
(async () => {
  const srv = await serve(), browser = await chromium.launch(), open = makeOpen(browser, `http://localhost:${srv.address().port}/`);
  const bild = async (p, n) => { if (process.env.SKARM) await p.screenshot({ path: `${process.env.SKARM}/gr-${n}.png` }) };
  await Promise.all([
    (async () => { // Löpstegen
      const { page: p, errs } = await open({ settings: BASE });
      const R = await p.evaluate(() => { const st = S.settings, ut = {}; let klocka = Date.now(); const riktig = Date.now; Date.now = () => (klocka += 60000);
        const ny = (steg, at) => { S.log = []; st.runLevel = 'nyb'; st.runStep = steg; if (at) st.runStegAt = at; else delete st.runStegAt; st.runEase = 0 };
        const spring = (rpe, i) => { runLog = { rpe, pain: 0, area: '', actual: null }; openSheet('<textarea id="runNote"></textarea>'); const r = RUNS_NYB[i == null ? nybPos() : i]; saveRun(r); return st.runLevel === 'nyb' ? st.runStep : st.runLevel };
        ny(0); ut.tva = [spring(6), spring(6)]; ut.text = document.querySelector('#sheetBody').innerText; ny(0); ut.sju = [spring(7), spring(7), spring(6), spring(6)];
        ny(3); ut.bak = [spring(8), spring(9)]; ny(3); ut.brutet = [spring(8), spring(6), spring(8)]; ny(0); ut.golv = [spring(10), spring(10)];
        ny(3); ut.annat = [spring(5, 0), spring(5, 0)]; ny(3); spring(9); spring(9); ut.efterBak = [st.runStep, spring(5), spring(5)];
        /* Hela vägen: varje steg två gånger, i rätt ordning. */
        ny(0); ut.vag = []; let n = 0; while (st.runLevel === 'nyb' && n < 40) { ut.vag.push(RUNS_NYB[nybPos()].id); spring(5); n++ } ut.n = n;
        /* Sparade värden från förut betyder samma pass som då. */
        ut.gamla = [0, 1, 2, 3, 4, 5, 6, 7, undefined, null, 99].map(x => { ny(x); return RUNS_NYB[nybPos()].id }); ut.rank = (ny(6), rankRuns(true)[0].id);
        ut.min = RUNS_NYB.map(r => r.seg.filter(s => s[1] === 'h' || s[1] === 's').reduce((a, s) => a + s[0], 0)); ut.desc = RUNS_NYB[0].desc; Date.now = riktig; return ut });
      ok(R.tva.join() === '0,1', 'två klarade pass ger nästa steg ' + R.tva); ok(/nästa steg/.test(R.text), 'texten säger att nästa steg kommer'); ok(R.sju.join() === '0,0,0,1', '7 av 10 räknas inte ' + R.sju);
      ok(R.bak.join() === '3,2', 'två tunga i rad ger ett steg tillbaka ' + R.bak); ok(R.brutet.join() === '3,3,3', 'tungt, lagom, tungt: samma steg ' + R.brutet); ok(R.golv.join() === '0,0', 'första steget är lägst'); ok(R.annat.join() === '3,3', 'andra pass flyttar inte steget'); ok(R.efterBak.join() === '2,2,3', 'efter ett steg tillbaka behövs två nya pass ' + R.efterBak);
      ok(R.n === 20 && R.vag.filter((x, i) => i % 2 === 0).join() === 'r-n0,r-n1,r-n2,r-n3,r-n4,r-n5,r-n6,r-n8,r-n9,r-n7', 'hela vägen är tjugo pass ' + R.vag); ok(R.gamla.slice(0, 10).join() === 'r-n0,r-n1,r-n2,r-n3,r-n4,r-n5,r-n6,r-n7,r-n0,r-n0', 'gamla sparade steg betyder samma pass ' + R.gamla); ok(R.rank === 'r-n6', 'förslaget följer steget');
      ok(/två gånger/.test(R.desc) && /6\/10 eller lägre/.test(R.desc), 'texten på passet säger regeln'); console.log('joggminuter', R.min.join());
      ok(!errs.length, 'löpning: inga JS-fel ' + errs.join('|')); await p.context().close() })(),
    (async () => { // Bål och vader
      const { page: p, errs } = await open({ settings: BASE });
      const R = await p.evaluate(() => { const st = S.settings, fel = [], lang = [], har = (w, q) => w.x.flatMap(e => e[0].split(' / ')).some(n => (EXDB.find(d => d.n === n) || {}).p === q); let n = 0;
        for (const mal of [['balans'], ['styrka'], ['muskler'], ['form']]) for (const eq of ['gym', 'hantlar', 'kropp']) for (const lv of [1, 2, 3]) for (const d of [1, 2, 3, 4, 5]) for (const m of [30, 45, 60]) {
          Object.assign(st, { goals: mal, goal: mal[0], equip: eq, level: lv, strength: d, minutes: m }); const F = [...new Set(splitPlan())], W = F.map(f => genWorkout0(f)), namn = `${mal}/${eq}/${lv}/${d}d/${m}m [${F}]`; n++;
          for (const q of ['core', 'calf']) if (!W.some(w => har(w, q))) fel.push(q + ' ' + namn);
          if (eq !== 'kropp' && d > 1 && !W.some(w => w.x.flatMap(e => e[0].split(' / ')).some(n => (EXDB.find(q => q.n === n) || {}).m === 'back'))) fel.push('rygg ' + namn);
          W.forEach(w => { const N = w.x.flatMap(e => e[0].split(' / ')); if (new Set(N).size !== N.length) fel.push('dubblett ' + namn); lang.push([estMinutes(w) - m, namn + ' ' + w.focus]) }) }
        Object.assign(st, { goals: ['balans'], goal: 'balans', equip: 'gym', level: 2, strength: 3 }); const U = {};
        for (const id of Object.keys(UPPL)) for (const m of [0, 30, 45]) { st.uppl = { id, min: m }; const W = upplFok(id).map(f => upplPass(f)); for (const q of ['core', 'calf']) (U[`${id}/${m}`] = U[`${id}/${m}`] || []).push(W.some(w => har(w, q)));
          W.forEach(w => { if (m && estMinutes(w) > m + 6) fel.push(`för långt ${id} ${m}: ${w.focus} ${estMinutes(w)}`) }) }
        delete st.uppl; lang.sort((a, b) => b[0] - a[0]); return { n, fel: fel.length, ex: fel.slice(0, 12), lang: lang.slice(0, 5), U } });
      console.log('längst över', JSON.stringify(R.lang)); console.log('upplägg [bål, vader]', JSON.stringify(R.U));
      ok(!R.fel, `bål och vader varje vecka i ${R.n} upplägg (${R.fel} fel) ${R.ex.join(' ; ')}`); ok(['kom', 'grund', 'over'].every(id => R.U[id + '/0'].every(Boolean)), 'färdiga upplägg har båda'); ok(R.lang[0][0] <= 6, 'passen håller längden');
      ok(!errs.length, 'styrka: inga JS-fel ' + errs.join('|')); await p.context().close() })(),
    ...[['sv', 'light'], ['en', 'dark']].map(async ([lang, scheme]) => { // Välkomst efter uppehåll
      const dag = n => new Date(Date.now() - n * 864e5).toLocaleDateString('sv-SE'), log = [{ type: 'styrka', date: dag(13), ts: Date.now() - 13 * 864e5, title: 'Helkropp', min: 40, ex: [] }];
      const st = { ...BASE, lang, weekPlan: ['s', 'r', 'm', 's', 'r', 's', 'm'], seq: { pos: 3, res: dag(12), doneType: 'm', at: dag(12) } };
      const { page: p, errs } = await open({ settings: st, log, scheme, locale: lang === 'en' ? 'en-GB' : 'sv-SE' }); await p.evaluate(() => go('idag')); await p.waitForTimeout(200);
      const v = p.locator('#valkommen'); ok(await v.count() === 1, lang + ': välkomst efter tolv dagar'); if (!await v.count()) { console.log(await p.evaluate(() => JSON.stringify([waitingInfo(), S.settings.seq, S.log.length]))); return }
      const t = await v.innerText(); ok((lang === 'en' ? /Welcome back/ : /Välkommen tillbaka/).test(t) && !/undefined|null/.test(t), lang + ': texten ' + t.replace(/\n/g, ' ')); if (lang === 'en') ok(!/[åäö]/i.test(t), 'inget svenskt på engelska'); ok(await p.locator('.waitnote').count() === 0, 'inte två rutor'); await bild(p, 'valkommen-' + lang);
      ok(await p.evaluate(() => [...document.querySelectorAll('#valkommen .btn')].every(b => b.getBoundingClientRect().height >= 44)) && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), lang + ': knapparna går att träffa');
      const f0 = await p.evaluate(() => { const st = { ...S.settings }; delete st.valkNej; return JSON.stringify([S.log, st.seq, st.weekPlan, !!day().low, plannedFor(new Date())]) }); await v.locator('[data-valknej]').click(); await p.waitForTimeout(150);
      ok(await v.count() === 0 && await p.locator('.waitnote').count() === 0 && await p.evaluate(() => { const st = S.settings; return JSON.stringify([S.log, st.seq, st.weekPlan, !!day().low, plannedFor(new Date())]) }) === f0, lang + ': kör som vanligt stänger rutan och ändrar inget'); await p.evaluate(() => { go('bibliotek'); go('idag') }); ok(await v.count() === 0, lang + ': rutan kommer inte tillbaka');
      await p.evaluate(() => { S.settings.valkNej = '2020-01-01'; render() }); ok(await v.count() === 1, lang + ': nästa uppehåll visar rutan igen');
      const l0 = await p.evaluate(() => JSON.stringify(S.log)); await v.locator('[data-low]').click(); await p.waitForTimeout(200); ok(await p.evaluate(() => !!day().low) && await v.locator('[data-low]').count() === 0, lang + ': lättare pass'); await bild(p, 'lattare-' + lang);
      await v.locator('[data-omvecka]').click(); await p.waitForTimeout(200); ok(await p.evaluate(() => S.settings.seq.pos % 7 === 0 && plannedFor(new Date()) === 's'), lang + ': veckan börjar om ' + await p.evaluate(() => JSON.stringify(S.settings.seq))); ok(await p.evaluate(() => JSON.stringify(S.log)) === l0, lang + ': loggen orörd');
      ok(!errs.length, lang + ': inga JS-fel ' + errs.join('|')); await p.context().close() }),
    (async () => { // Kort uppehåll och helt ny: ingen välkomst
      const dag = n => new Date(Date.now() - n * 864e5).toLocaleDateString('sv-SE'), st = { ...BASE, weekPlan: ['s', 'r', 'm', 's', 'r', 's', 'm'], seq: { pos: 3, res: dag(4), doneType: 'm', at: dag(4) } };
      for (const [n, s, log] of [['fyra dagar', st, [{ type: 'styrka', date: dag(5), ts: Date.now() - 5 * 864e5, title: 'Helkropp', min: 40, ex: [] }]], ['aldrig tränat', { ...st, seq: { ...st.seq, res: dag(12), at: dag(12) } }, []]]) { const { page: p } = await open({ settings: s, log }); await p.evaluate(() => go('idag')); ok(await p.locator('#valkommen').count() === 0, n + ': ingen välkomst'); await p.context().close() } })(),
    (async () => { // Högst 10 % längre än det längsta passet på 30 dagar, i stället för en broms efter långa veckor
      const { page: p, errs } = await open({ settings: { ...BASE, runLevel: '10k', runPref: 'band', v10: 12, level: 2 } });
      const R = await p.evaluate(() => { const st = S.settings, ut = { fel: [] }, d = n => dkey(addDays(new Date(), -n)), lop = (n, km, rpe, rid) => ({ type: 'löpning', date: d(n), ts: Date.now() - n * 864e5, km, min: Math.round(km / 9 * 60), rpe: rpe || 5, rid: rid || 'x' });
        const niva = [['10k', ''], ['10k', 'behall'], ['10k', 'fart'], ['10k', 'langre'], ['5k', ''], ['5k', 'fart']];
        for (const [l, g] of niva) for (const pref of ['band', 'ute']) for (const langst of [3, 4.5, 6, 8, 14]) for (const efter of [false, true]) { st.runLevel = l; st.v10 = l === '5k' ? 10.5 : 12; st.runPref = pref; st.runGoal = g; st.runPlan = g ? { start: d(20), l0: 30 } : null; st.runEase = 0;
          S.log = [lop(15, langst), lop(9, langst * 0.8), lop(4, langst * 0.7)]; const L = rankRuns(efter), km = runKm(L[0]); if (!(km <= langst * 1.1 + 0.06) && L[0].min > 20) ut.fel.push([l, g, pref, langst, L[0].id, km.toFixed(1)].join()); if (new Set(L.map(r => r.id)).size !== L.length) ut.fel.push('dubblett'); if (!runById(L[0].id)) ut.fel.push('okänt ' + L[0].id) }
        /* Lång vecka men vana pass: ingen broms. */
        st.runLevel = '10k'; st.runGoal = 'fart'; st.runPlan = { start: d(27), l0: 60 }; st.v10 = 12; st.runPref = 'band'; S.log = [27, 25, 20, 18].map(n => lop(n, 11)).concat([6, 5, 4, 3, 2, 1].map(n => lop(n, 10.5))); ut.lang = rankRuns(true)[0].id;
        S.log = [27, 25, 20, 18].map(n => lop(n, 11)).concat([6, 5, 4, 3].map(n => lop(n, 10.5)), [lop(2, 10, 9), lop(1, 10, 9)]); ut.tungt = needEasy().twoHard;
        S.log = [lop(2, 3)]; st.runGoal = ''; ut.ny = rankRuns()[0].min; S.log = []; ut.tom = rankRuns()[0].min; S.log = [lop(40, 10), lop(38, 10)]; ut.gammal = rankRuns()[0].min;
        st.runLevel = 'nyb'; st.runStep = 5; S.log = [lop(3, 2), lop(1, 2)]; ut.nyb = rankRuns()[0].id; return ut });
      ok(!R.fel.length, 'inget första förslag är för långt ' + R.fel.slice(0, 8).join(' ; ')); ok(/^m-[itl]/.test(R.lang) || R.lang === 'm-test', 'en lång vecka bromsar inte ' + R.lang); ok(R.tungt, 'två tunga pass i rad ger fortfarande ett lugnt'); ok(R.ny >= 25 && R.tom >= 25 && R.gammal >= 25, 'ny eller lång paus: vanliga pass'); ok(R.nyb === 'r-n5', 'nybörjarspåret har sin egen takt');
      ok(!/130 %|Belastningen/.test(await p.evaluate(() => document.documentElement.innerHTML)), 'den gamla varningen är borta'); ok(!errs.length, 'tak: inga JS-fel ' + errs.join('|')); await p.context().close() })(),
    (async () => { // Rörlighet
      const { page: p, errs } = await open({ settings: BASE });
      for (const id of ['mob-morgon', 'mob-kontor']) for (const band of [null, 'ja', 'nej']) { const R = await p.evaluate(([id, band]) => { S.settings.band = band; showMobility(id); const m = mobState.m, sista = m.items[m.items.length - 1]; mobState.i = m.items.length - 1; renderMob(); return { sista, bild: !!document.querySelector('#sheetBody svg'), how: !!HOWTO[sista[0]] && !!HOWTO_EN[sista[0]], min: m.min, sek: m.items.reduce((a, x) => a + x[1], 0) } }, [id, band]);
        ok(R.sista[0] === (band === 'ja' ? 'Axellyft med gummiband' : 'Armhävningar mot vägg') && R.how, `${id} ${band}: styrka sist`); ok(Math.abs(R.min - R.sek / 60) <= 1, `${id}: tiden stämmer ${R.min} ${R.sek / 60}`) }
      await bild(p, 'rorlighet'); ok(!errs.length, 'rörlighet: inga JS-fel ' + errs.join('|')); await p.context().close() })()
  ]);
  const fel = out.filter(x => !x[0]); out.forEach(([c, m]) => { if (!c) console.log('FEL', m) }); console.log(`${out.length - fel.length} av ${out.length} ok`); await browser.close(); srv.close(); process.exit(fel.length ? 1 : 0)
})();
