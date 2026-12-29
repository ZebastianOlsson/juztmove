// Tester för upplägg att välja mellan: passen, byte fram och tillbaka, Kom igång, egna namn på program. All data är påhittad.
// Kör: python src/build.py && node tests/uppl.test.js   (SKARM=mapp sparar skärmbilder)
const { chromium } = require('playwright');
const { serve, makeOpen } = require('./ai-harness.js');
const BASE = { onb: { preset: true }, strength: 3, cardio: 2, stepGoal: 8000, moveGoal: 6, theme: 'auto', sound: false, mode: 'gen', level: 2, equip: 'gym', minutes: 45, aiOffer: 'nej', goals: ['styrka'], goal: 'styrka', vardag: 'av', runLevel: '10k', runPref: 'band', v10: 12, issues: [] };
const x = n => [n, '', '3 × 10', 'straight', '', '90 s', '', 0, 3, ['10', '10', '10']];
const LIB = { v: 1, programs: [{ k: 'DP', n: 'Testprogram' }, { k: 'B', n: 'Annat' }], workouts: [1, 2].flatMap(wk => [1, 2, 3].map(d => ({ i: `d${wk}${d}`, p: 'DP', s: 1, wk, d, t: 'Ben', g: ['Ben'], x: [x('Knäböj')] }))).concat([{ i: 'b1', p: 'B', wk: 1, d: 1, t: 'Hela', g: ['Ben', 'Bröst', 'Rygg', 'Axlar'], x: [x('Knäböj')] }]) };
const out = [], ok = (c, m) => out.push([!!c, m]);
(async () => {
  const srv = await serve(), b = await chromium.launch(), open = makeOpen(b, `http://localhost:${srv.address().port}/`);
  const bild = async (p, n) => { if (process.env.SKARM) await p.screenshot({ path: `${process.env.SKARM}/uppl-${n}.png` }) };
  const hel = async (p, sel, n) => { const t = await p.textContent(sel); ok(!/undefined|NaN|null|\[object/.test(t), n + ': inga trasiga texter'); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), n + ': ryms på bredden'); return t };
  await Promise.all([
    (async () => { // Passen i alla upplägg, med olika utrustning och besvär
      const { page: p, errs } = await open({ settings: BASE });
      const R = await p.evaluate(() => { const fel = [], min = {}, temp = new Set();
        for (const eq of ['gym', 'hantlar', 'kropp']) for (const iss of [[], ['knä'], ['rygg'], ['axel'], ['gravid']]) for (const lv of [1, 2, 3]) { S.settings.equip = eq; S.settings.issues = iss; S.settings.level = lv;
          for (const f of Object.keys(UPPL_PASS)) for (let k = 0; k < 3; k++) { const w = upplPass(f), N = w.x.map(e => e[0]), n = `${f}/${eq}/${iss}/${lv}`;
            if (new Set(N).size !== N.length) fel.push(n + ' dubblett'); if (N.length < Math.min(3, UPPL_PASS[f].x.length)) fel.push(n + ' för få: ' + N);
            for (const e of w.x) { const d = EXDB.find(q => q.n === e[0]); if (!d) { fel.push(n + ' okänd ' + e[0]); continue } if (!equipOk(d) || d.st.some(t => effIssues().includes(t))) fel.push(n + ' passar inte ' + e[0]); if (e[9].length !== e[8] || !e[9].every(r => parseInt(r) > 0)) fel.push(n + ' reps'); if (d.t !== / s$|min$/.test(e[9][0])) fel.push(n + ' tid/reps ' + e[0] + e[9][0]); if (e[4]) temp.add(e[4]) }
            if (eq === 'gym' && !iss.length && UPPL_PASS[f].fast && JSON.stringify(N) !== JSON.stringify(UPPL_PASS[f].x.map(q => q[0]))) fel.push(n + ' fel övningar ' + N) } }
        S.settings.equip = 'gym'; S.settings.issues = []; S.settings.level = 2; Object.keys(UPPL).forEach(id => min[id] = upplMin(id));
        const v = upplPass('Press och armar'), reps = v.x.map(e => +e[9][0]);
        return { fel: [...new Set(fel)].slice(0, 12), antal: fel.length, min, temp: [...temp], v: Math.min(...reps) <= 6 && Math.max(...reps) >= 15 && v.x.some(e => e[4]), olika: new Set([...Array(8)].map(() => upplPass('Press och armar').x.map(e => e[0]).join())).size, fok: Object.values(UPPL_PASS).every(q => UPPL[q.u]), dag: Object.keys(UPPL).map(id => upplFok(id).length >= UPPL[id].dagar) } });
      ok(!R.fel.length, `alla pass går att bygga (${R.antal}) ${R.fel.join(' ; ')}`); ok(R.temp.includes('4:2:1:2'), 'tempon ' + R.temp); ok(R.v, 'Variation blandar tungt, tempo och många reps'); ok(R.olika > 4, 'Variation växlar övningar'); ok(R.fok && R.dag.every(Boolean), 'varje upplägg har sina pass');
      console.log('minuter', JSON.stringify(R.min)); ok(R.min.kom >= 25 && R.min.kom <= 35 && R.min.over <= 65 && Object.values(R.min).every(m => m <= 65), 'rimliga längder'); ok(!errs.length, 'inga JS-fel ' + errs.join('|')) })(),
    (async () => { for (const scheme of ['light', 'dark']) { // Eget program → upplägg → tillbaka
      const { page: p, errs } = await open({ settings: { ...BASE, mode: 'program', lastProg: 'd12', progSince: 1, weekPlan: ['s', 'r', 's', 'm', 's', 'r', 'm'] }, lib: LIB, scheme });
      await p.evaluate(() => { S.log = [{ type: 'styrka', date: new Date(Date.now() - 3 * 864e5).toLocaleDateString("sv-SE"), ts: Date.now() - 3 * 864e5, wid: 'd11', title: 'Ben', min: 40, ex: [{ n: 'Knäböj med skivstång', sets: [['80', '5'], ['80', '5'], ['80', '5']], t: ['5', '5', '5'] }] }]; go('bibliotek') });
      const fore = await p.evaluate(() => JSON.stringify([S.log, S.settings.weekPlan, S.settings.strength, S.settings.cardio, S.settings.mode, S.settings.lastProg, programNext().i]));
      await hel(p, '#view', 'plan'); await bild(p, 'plan-' + scheme); await p.click('[data-upplkort] [data-uppllista]'); await p.waitForTimeout(150); const t = await hel(p, '#sheet', 'listan');
      ok(['Start', 'Tung', 'Volym', 'Hybrid', 'Mix'].every(n => t.includes(n)) && (t.match(/Upplägg av JuztMove/g) || []).length === 5, 'fem upplägg med namn'); ok(!/Zebastian/i.test(await p.evaluate(() => document.documentElement.outerHTML)), 'inget personnamn i appen'); ok(/Passar dig/.test(t), 'ett förslag'); await bild(p, 'lista-' + scheme);
      await p.click('[data-uppl="grund"] summary'); await bild(p, 'passen-' + scheme); await p.click('[data-upplvalj="grund"]'); await p.waitForTimeout(200);
      const R = await p.evaluate(() => { const w = genCurrent(); return { s: S.settings.strength, id: upplId(), fokus: w.focus, fast: w.fast, kg: fastSteg(w.x[0]).kgs[0], lp: S.settings.lastProg, log: S.log.length, gen: genMode() } });
      ok(R.id === 'grund' && R.s === 3 && R.fokus === 'Baslyft 1' && R.fast && R.gen, 'upplägget gäller ' + JSON.stringify(R)); ok(parseFloat(R.kg) > 80, 'vikten följer med från tidigare pass ' + R.kg); ok(R.lp === 'd12' && R.log === 1, 'logg och plats orörda');
      await hel(p, '#view', 'plan efter val'); await bild(p, 'valt-' + scheme); await p.getByText('Visa passet').first().click(); await p.waitForTimeout(150); ok(/Ditt upplägg · Tung/.test(await hel(p, '#sheet', 'passet')), 'passet visar upplägget'); await p.evaluate(() => closeSheet()); await p.evaluate(() => go('idag')); await hel(p, '#view', 'idag');
      await p.evaluate(() => go('jag')); await hel(p, '#view', 'inställningar'); ok(await p.locator('[data-setcard="upplagg"],[data-set="upplagg"]').count() === 0, 'dubbla val visas inte');
      await p.evaluate(() => showUppl()); await p.click('[data-upplvalj="vari"]'); await p.waitForTimeout(150); ok(await p.evaluate(() => upplId() === 'vari' && !genCurrent().fast && genCurrent().x.some(e => e[4])), 'byte till Variation');
      await p.evaluate(() => showUppl()); await p.click('[data-upplsluta]'); await p.waitForTimeout(150);
      ok(await p.evaluate(() => JSON.stringify([S.log, S.settings.weekPlan, S.settings.strength, S.settings.cardio, S.settings.mode, S.settings.lastProg, programNext().i])) === fore, 'tillbaka: allt som förut');
      await p.evaluate(() => { showUppl() }); await p.click('[data-upplvalj="lop"]'); await p.waitForTimeout(100); ok(await p.evaluate(() => { const w = weekTemplate(); return w[1] === 'r' && w[5] === 'r' && w.filter(x => x === 's').length === 2 && w.filter(x => x === 'r').length === 2 }), 'löpdagarna ligger kvar'); await p.click('#toast .toastbtn'); ok(await p.evaluate(() => S.settings.mode === 'program' && !S.settings.uppl), 'Ångra');
      // Egna namn
      await p.evaluate(() => go('jag')); const f0 = await p.evaluate(() => JSON.stringify(LIB.programs)); await p.evaluate(() => document.querySelectorAll('details').forEach(d => d.open = true)); await p.fill('[data-progn="DP"]', 'Mitt varierade schema'); await p.locator('[data-progn="DP"]').blur(); await p.waitForTimeout(100);
      ok(await p.evaluate(() => progN('DP') === 'Mitt varierade schema'), 'eget namn sparas'); await p.evaluate(() => document.querySelectorAll('details').forEach(d => d.open = true)); await p.click('[data-prognforslag]'); await p.waitForTimeout(100);
      const N = await p.evaluate(() => S.settings.progNamn); ok(/3 dagar i veckan/.test(N.DP) && /Helkropp/.test(N.B), 'förslag på namn ' + JSON.stringify(N)); ok(await p.evaluate(() => JSON.stringify(LIB.programs)) === f0, 'filen skrivs inte om');
      await p.evaluate(() => { document.querySelectorAll('details').forEach(d => d.open = true) }); const jag = await p.evaluate(() => document.querySelector('#view').innerText); ok(!/Testprogram|Annat\b/.test(jag), 'gamla namn syns inte under Inställningar');
      await p.evaluate(() => { go('bibliotek') }); ok(!/Testprogram/.test(await p.textContent('#view')), 'gamla namn syns inte under Plan'); await p.click('[data-ptab="find"]'); ok(!/Testprogram/.test(await p.textContent('#view')), 'gamla namn syns inte i Hitta pass');
      ok(!errs.length, scheme + ': inga JS-fel ' + errs.join('|')); await p.context().close() } })(),
    (async () => { // Den gamla programfilen tas bort: loggar, rekord och egna pass finns kvar
      const L = JSON.parse(JSON.stringify(LIB)); L.programs.push({ k: 'EGEN', n: 'Egna pass' }); L.workouts.push({ i: 'egen-1', p: 'EGEN', t: 'Mitt pass', g: ['Bröst'], x: [x('Bänkpress')] });
      const log = [7, 5, 3].map((d, i) => ({ type: 'styrka', date: new Date(Date.now() - d * 864e5).toLocaleDateString('sv-SE'), ts: Date.now() - d * 864e5, wid: 'd1' + (i + 1), title: 'Ben', min: 40, ex: [{ n: 'Barbell Bench Press', sets: [['80', '8'], ['80', '8']], t: ['8', '8'] }, { n: 'Knäböj', sets: [['100', '5']], t: ['5'] }] }));
      const { page: p, errs, net } = await open({ settings: { ...BASE, mode: 'program', lastProg: 'd13', progSince: 1, strength: 5, cardio: 1, weekPlan: null }, lib: L, log });
      const bild1 = () => p.evaluate(() => { go('framsteg'); return document.querySelector('#view').innerText });
      await p.evaluate(() => { upplValj('vari'); markDirty('settings'); render() }); ok(await p.evaluate(() => S.settings.strength === 5 && S.settings.cardio === 1), 'egna dagar behålls i det varierade');
      const kg = await p.evaluate(() => prefillKg(['Bänkpress', '', '4 × 8', 'straight', '', '', '', 0, 4, ['8', '8', '8', '8']])); ok(kg && kg.level === 'ungefar' && kg.kgs[0] >= 60 && kg.kgs[0] <= 80, 'vikter följer med från engelskt namn ' + JSON.stringify(kg));
      ok(await p.evaluate(() => { const s = new Set(); for (let i = 0; i < 40; i++) s.add(upplPass('Press och armar').x[0][2]); return s.size >= 2 }), 'set och reps växlar');
      const f = await bild1(), l0 = await p.evaluate(() => JSON.stringify(S.log)); await p.evaluate(() => { go('jag'); document.querySelectorAll('details').forEach(d => d.open = true) }); await p.click('[data-libremove]'); ok(/7 pass/.test(await p.evaluate(() => document.body.innerText)), 'frågan säger vad som försvinner');
      await p.getByText('Ta bort programmet', { exact: true }).last().click(); await p.waitForTimeout(2200);
      const R = await p.evaluate(() => ({ prog: WORKOUTS.map(w => w.p).join(), mode: S.settings.mode, id: upplId(), log: JSON.stringify(S.log), lok: localStorage.getItem('rs-lib') || '' }));
      ok(R.prog === 'EGEN' && !/Testprogram/.test(R.lok), 'bara egna pass kvar ' + R.prog); ok(R.id === 'vari' && R.mode === 'gen', 'upplägget gäller fortfarande'); ok(R.log === l0, 'loggen orörd'); const e = await bild1(); ok(e === f, 'Framsteg ser likadant ut'); if (e !== f) console.log(f, '\n-----\n', e);
      await p.evaluate(() => { upplSluta(); render(); go('idag'); go('bibliotek'); go('jag') }); ok(!errs.length, 'borttagning: inga JS-fel ' + errs.join('|')) })(),
    (async () => { // Styrka och löpning samtidigt: löpmål, löpplan och löpdagar rörs aldrig
      const { page: p, errs } = await open({ settings: { ...BASE, strength: 4, cardio: 3, weekPlan: ['s', 'r', 's', 's', 'r', 's', 'r'] } });
      const R = await p.evaluate(() => { const fel = []; setRunGoal('langre'); const lop = () => JSON.stringify([lopDagar(), S.settings.cardio, S.settings.runGoal, S.settings.runLevel, S.settings.runPref, JSON.stringify(runSlots())]);
        const l0 = lop(), w0 = JSON.stringify(S.settings.weekPlan), alla = [...Object.keys(UPPL), ...Object.keys(UPPL).reverse()], veckor = {};
        for (const id of alla) { upplValj(id); if (lop() !== l0) fel.push(id + ' ' + lop()); const w = weekTemplate(), n = w.filter(x => x === 's').length; if (n !== Math.min(4, id === 'vari' ? 4 : UPPL[id].dagar) || n !== S.settings.strength) fel.push(id + ' styrka ' + w); veckor[id] = w.join(''); render() }
        upplSluta(); if (lop() !== l0 || JSON.stringify(S.settings.weekPlan) !== w0) fel.push('tillbaka');
        upplValj('vari'); if (JSON.stringify(S.settings.weekPlan) !== w0) fel.push('varierat ändrade veckan'); S.settings.weekPlan = ['s', 'r', 's', 'm', 's', 'r', 'm']; S.settings.strength = 3; S.settings.cardio = 2; const l1 = lop(); upplValj('grund'); upplSluta(); if (lop() !== l1 || S.settings.strength !== 4) fel.push('löpning som ändrats under tiden: ' + weekTemplate());
        S.settings.weekPlan = null; S.settings.strength = 3; S.settings.cardio = 0; upplValj('lop'); const b = weekTemplate().join(''); upplValj('grund'); const c = S.settings.cardio; upplValj('lop'); upplSluta(); return { fel, veckor, b, c, slut: [S.settings.strength, S.settings.cardio] } });
      console.log('veckor', JSON.stringify(R.veckor)); ok(!R.fel.length, 'löpningen orörd i alla upplägg ' + R.fel.join(' ; ')); ok(R.b === 'smrsmrm' && R.c === 0 && R.slut.join() === '3,0', 'utan löpning: två löppass läggs till och försvinner igen ' + JSON.stringify(R));
      await p.evaluate(() => { S.settings.cardio = 2; S.settings.weekPlan = null; showUppl() }); ok(/Dina löpdagar och ditt löpmål ligger kvar/.test(await hel(p, '#sheet', 'löptexten')), 'det står att löpningen väljs för sig'); ok(!errs.length, 'löpning: inga JS-fel ' + errs.join('|')) })(),
    (async () => { // Fasta och varierade pass i samma upplägg
      const { page: p, errs } = await open({ settings: { ...BASE, uppl: { id: 'over', v: 1, fran: '2026-01-01', fore: null }, strength: 4, cardio: 0 } });
      const R = await p.evaluate(() => { const A = []; for (let k = 0; k < 8; k++) { S.settings.splitIdx = k; S.settings.genCur = null; const w = genCurrent(); A.push([w.focus, !!w.fast, w.x.map(e => e[0]).join()]) } return A });
      ok(R[0][0] === 'Överkropp 1' && R[1][0] === 'Underkropp 1' && R[2][0] === 'Överkropp 2' && R[3][0] === 'Underkropp 2', 'ordningen ' + R.map(r => r[0])); ok(R[0][2] === R[4][2] && R[1][2] === R[5][2] && R[0][1] && !R[2][1], 'två fasta och två varierade'); ok(R[2][2] !== R[6][2] || R[3][2] !== R[7][2], 'de varierade växlar');
      ok(await p.evaluate(() => { regenerate(); return !!genCurrent().x.length }), 'nytt förslag går att be om'); ok(!errs.length, 'blandat: inga JS-fel ' + errs.join('|')) })(),
    (async () => { // Kom igång
      const { page: p, errs } = await open({ settings: BASE }); await p.evaluate(() => { OB = { i: OB_STEPS.indexOf('strength'), a: obDefaults() }; OB.a.level = 1; OB.a.delar = ['s', 'r']; renderOB() });
      const t = await hel(p, '#sheet', 'kom igång'); ok(/färdigt styrkeupplägg/.test(t) && /Start/.test(t), 'förslag efter svaren'); await p.locator('[data-ob="uppl"][data-val="kom"]').scrollIntoViewIfNeeded(); await p.click('[data-ob="uppl"][data-val="kom"]'); await bild(p, 'komigang');
      await p.evaluate(() => { OB.i = OB_STEPS.length - 1; renderOB() }); ok(/Hela kroppen 1 → Hela kroppen 2/.test(await hel(p, '#sheet', 'schemat')), 'passen syns i schemat'); await p.click('[data-obnext]'); await p.waitForTimeout(150);
      ok(await p.evaluate(() => upplId() === 'kom' && genCurrent().focus === 'Hela kroppen 1' && S.settings.uppl.fore.strength === 3), 'upplägget är valt'); ok(!errs.length, 'kom igång: inga JS-fel ' + errs.join('|')) })(),
    (async () => { // Engelska
      const { page: p, errs } = await open({ settings: { ...BASE, lang: 'en' } }); await p.evaluate(() => { try { localStorage.setItem('rs-lang', 'en') } catch (e) {} }); await p.reload(); await p.waitForTimeout(500);
      if (await p.evaluate(() => EN)) { await p.evaluate(() => showUppl()); const t = await hel(p, '#sheet', 'engelska'); ok(!/[åäöÅÄÖ]/.test(t), 'ingen svenska ' + (t.match(/.{0,30}[åäö].{0,30}/) || '')); ok(/Big lifts 1/.test(t), 'engelska passnamn') } else ok(false, 'engelska gick inte att slå på'); ok(!errs.length, 'engelska: inga JS-fel ' + errs.join('|')) })(),
  ]);
  await b.close(); srv.close(); const fel = out.filter(r => !r[0]); fel.forEach(r => console.log('FEL ' + r[1])); console.log(`${out.length - fel.length} av ${out.length} godkända`); process.exit(fel.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
