// Tester för målen: öka eller behålla styrkan, vikter när reps växlar, rörlighet, gå ned i vikt, bättre hälsa. All data är påhittad.
// Kör: python src/build.py && node tests/mal.test.js   (SKARM=mapp sparar skärmbilder)
const { chromium } = require('playwright');
const { serve, makeOpen } = require('./ai-harness.js');
const BASE = { onb: { preset: true }, strength: 3, cardio: 1, stepGoal: 8000, moveGoal: 6, theme: 'auto', sound: false, mode: 'gen', level: 2, equip: 'gym', minutes: 45, aiOffer: 'nej', goals: ['styrka'], goal: 'styrka', vardag: 'av', vardagVald: 1, runLevel: '10k', runPref: 'band', v10: 12, issues: [], checkin: { every: 0 } };
const out = [], ok = (c, m) => out.push([!!c, m]);
(async () => {
  const srv = await serve(), b = await chromium.launch(), open = makeOpen(b, `http://localhost:${srv.address().port}/`);
  const start = async s => { const o = await open({ settings: { ...BASE, ...s } }), p = o.page;
    await p.evaluate(() => { window.serie = (N, reps, kg0, miss) => { const ut = []; S.log = []; reps.forEach((rep, k) => { S.log.forEach((l, i) => { const d = new Date(Date.now() - (k - i) * 3 * 864e5); l.ts = +d; l.date = dkey(d) });
      const e = [N, '', '', 'straight', '', '', '', 0, 4, Array(4).fill(String(rep))], ws = k ? weightSuggest(e) : null, pr = k ? prefillKg(e) : null, kg = k ? ws.kgs[0] : kg0; ut.push({ rep, kg, pre: pr && pr.kgs[0], note: ws && ws.note });
      S.log.push({ type: 'styrka', date: today(), ts: Date.now(), ex: [{ n: N, sets: Array(4).fill([String(kg), String(miss ? rep - 1 : rep)]), t: Array(4).fill(String(rep)) }] }) }); S.log = []; return ut } }); return { ...o, p } };
  const hel = async (p, sel, n) => { const t = await p.textContent(sel); ok(!/undefined|NaN|null|\[object/.test(t), n + ': inga trasiga texter'); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), n + ': ryms på bredden'); return t };
  const bild = async (p, n) => { if (process.env.SKARM) await p.screenshot({ path: `${process.env.SKARM}/mal-${n}.png`, fullPage: true }) };
  const R = [5, 6, 5, 8, 5, 6, 5, 8, 5];

  { const { p, errs } = await start({}); // Reps växlar
    const v = await p.evaluate(r => ({ upp: serie('Bänkpress', r, 80), ner: serie('Bänkpress', r, 80, 1), hant: serie('Sidolyft med hantlar', [12, 15, 12, 15, 12, 15, 12], 8), samma: serie('Bänkpress', [5, 5, 5], 80) }), R);
    const f = v.upp.filter(x => x.rep === 5).map(x => x.kg); ok(f.every((k, i) => !i || k >= f[i - 1]) && f[f.length - 1] > 80, 'vikten ökar när reps växlar och allt klaras: ' + f);
    ok(f[f.length - 1] <= 105, 'ökningen är rimlig'); ok(v.upp.slice(1).every(x => x.pre === x.kg), 'förifyllt är samma som förslaget ' + JSON.stringify(v.upp.map(x => [x.rep, x.kg, x.pre])));
    ok(v.ner.every(x => x.kg <= 80), 'missade reps ger ingen ökning ' + v.ner.map(x => x.kg)); const h = v.hant.filter(x => x.rep === 12).map(x => x.kg); ok(h[h.length - 1] > 8 && h[h.length - 1] <= 14, 'hantlar ökar lugnt ' + h); ok(v.samma.map(x => x.kg).join() === '80,82.5,85', 'samma reps som förut');
    ok(!errs.length, 'reps växlar: inga JS-fel ' + errs.join('|')); await p.context().close() }

  { const { p, errs } = await start({ strMal: 'behall' }); // Behåll
    const v = await p.evaluate(r => ({ vax: serie('Bänkpress', r, 80), samma: serie('Bänkpress', [5, 5, 5, 5], 80) }), R);
    ok(v.samma.every(x => x.kg === 80) && /behålla styrkan/.test(v.samma[1].note), 'behåll: samma vikt och förklaring'); const f = v.vax.filter(x => x.rep === 5).map(x => x.kg); ok(f.every(k => Math.abs(k - 80) <= 2.5), 'behåll: vikten varken stiger eller sjunker när reps växlar ' + f);
    const w = await p.evaluate(() => { S.log = []; const x = [['Bänkpress', '', '4 × 5', 'straight', '', '2 min', '', 0, 4, ['5', '5', '5', '5']], ['Sidolyft med hantlar', '', '3 × 12', 'straight', '', '60 s', '', 0, 3, ['12', '12', '12']]], w = { i: 'gen-x', p: 'GEN', t: 'Push', g: ['Bröst'], x }, k = JSON.stringify(w), a = AW(w), b2 = AW(a); S.settings.strMal = ''; const c = AW(w); return { a: a.x.map(e => e[8]), r: a.x[0][9].length, b: b2.x.map(e => e[8]), c: c.x.map(e => e[8]), orord: JSON.stringify(w) === k } });
    ok(w.a.join() === '3,3' && w.r === 3, 'behåll: ett set mindre på den stora övningen'); ok(w.b.join() === '3,3', 'dras bara av en gång'); ok(w.c.join() === '4,3' && w.orord, 'tillbaka till öka: hela passet');
    const s = await p.evaluate(() => { S.settings.strMal = 'behall'; const r = (n, b, kg, d) => { S.log = [{ type: 'styrka', date: dkey(addDays(new Date(), -7)), ts: Date.now() - 7 * 864e5, wid: 'x', ex: [{ n, sets: d.map(q => [String(kg), String(q)]), t: d.map(() => String(b)) }] }]; const f = fastSteg([n, '', '', 'straight', '', '', '', 0, 3, Array(3).fill(String(b)), undefined, { fs: 1, r: String(b), n: 3 }]); return [f.kgs[0], f.reps] }; return [r('Bänkpress', 8, 50, [8, 8, 8]), r('Sidolyft med hantlar', 12, 8, [12, 12, 12]), r('Armhävningar', 12, '', [12, 12, 12])] });
    ok(JSON.stringify(s) === '[[50,"8"],[8,"12"],["","12"]]', 'samma pass varje vecka: inget ökar ' + JSON.stringify(s)); ok(!errs.length, 'behåll: inga JS-fel ' + errs.join('|')); await p.context().close() }

  for (const lang of ['sv', 'en']) { const { p, errs } = await start({ lang, goals: ['styrka'], uppl: null }); // Inställningar
    await p.evaluate(() => go('jag')); await p.click('details[data-sec="g"] summary'); await p.waitForTimeout(100); const V = (k, v) => p.click(`[data-set="${k}"][data-val="${v}"]`);
    await V('goalt', 'vikt'); await V('goalt', 'halsa'); ok(await p.evaluate(() => S.settings.goals.join()) === 'styrka,vikt,halsa', 'nya mål sparas');
    const f0 = await p.evaluate(() => S.settings.vardag); await V('vardag', 'lite'); ok(f0 === 'av' && await p.evaluate(() => vardag()) === 'lite', 'förslaget slås på först när man trycker');
    await V('strMal', 'behall'); await V('goalt', 'halsa'); await V('goalt', 'rorlig'); ok(await p.evaluate(() => S.settings.mobMal) === 'rorligare', 'målet Bli rörligare styr rörligheten'); await V('mobOmr', 'hoft'); await hel(p, '#view', lang + ' inställningar'); await bild(p, 'installningar-' + lang);
    const m = await p.evaluate(() => [...Array(30)].map((_, i) => mobFor(addDays(new Date(), i)).id).filter(x => ['mob-ben', 'mob-yoga'].includes(x)).length); ok(m >= 20, 'höfter kommer oftast ' + m);
    await p.evaluate(() => go('idag')); await hel(p, '#view', lang + ' idag'); await bild(p, 'idag-' + lang); await p.evaluate(() => go('kost')); await hel(p, '#view', lang + ' kost');
    await p.evaluate(() => { go('jag') }); await V('mobMal', ''); ok(await p.evaluate(() => S.settings.goals.join() === 'styrka,vikt' && !S.settings.mobMal), 'Hålla igång tar bort målet'); ok(!errs.length, lang + ': inga JS-fel ' + errs.join('|')); await p.context().close() }

  { const { p, errs } = await start({ goals: ['muskler', 'vikt', 'halsa'], goal: 'muskler' }); // Kost, PT, gravid, fördelning, pass
    const v = await p.evaluate(() => { const ids = kostRek().mal.map(x => x.id), pt = ptNu().find(x => x.startsWith('mal:')), P = ptRad('mal', 'styrka'); P.gor(); const efter = S.settings.goals.join(); S.settings.goals = ['vikt']; S.settings.goal = 'vikt'; const bara = ptNu().find(x => x.startsWith('mal:')); const pass = splitPlan().map(f => genWorkout(f).x.length); S.settings.issues = ['gravid']; const grav = goalsOf().join(); go('jag'); setOpen.add('g'); showSettings(); const knapp = !!document.querySelector('[data-val="vikt"]'); return { ids, pt, efter, bara, pass, grav, knapp, d: [1, 2, 3, 4, 5, 6].map(n => [splitFromGoal(['vikt'], n), splitFromGoal(['halsa'], n)]) } });
    ok(!v.ids.includes('extra'), 'inget extra mellanmål ihop med Gå ned i vikt'); ok(v.pt === 'mal: muskler' && v.bara === 'mal: annat', 'vikt och hälsa skickas inte till PT'); ok(v.efter === 'styrka,vikt,halsa', 'PT behåller mål den inte känner till ' + v.efter);
    ok(v.pass.every(n => n >= 4), 'pass byggs med bara nya mål'); ok(v.grav === 'balans' && !v.knapp, 'Gå ned i vikt gäller inte vid graviditet'); ok(v.d.every(([a, h], i) => a[0] + a[1] === i + 1 && h[0] + h[1] === i + 1 && (i < 2 || a[0] >= 2 && a[1] >= 1 && h[0] >= 2 && h[1] >= 1)), 'både styrka och kondition ' + JSON.stringify(v.d)); ok(!errs.length, 'övrigt: inga JS-fel ' + errs.join('|')); await p.context().close() }

  { const { p, errs } = await start({}); // Kom igång
    const r = await p.evaluate(() => { OB = { i: OB_STEPS.indexOf('goal'), a: { ...obDefaults(), delar: ['s', 'r'], goals: ['vikt', 'rorlig'], goal: 'vikt', strMal: 'behall', days: 4 } }; const T = []; for (const s of ['goal', 'strength', 'preview']) { OB.i = OB_STEPS.indexOf(s); renderOB(); T.push(document.querySelector('#sheet').innerText) } obSave(); return { T, g: S.settings.goals.join(), m: S.settings.mobMal, s: S.settings.strMal } });
    ok(/Gå ned i vikt/.test(r.T[0]) && /Bättre hälsa/.test(r.T[0]) && /Vad vill du med styrkan/.test(r.T[1]) && /Behålla styrkan/.test(r.T[2]) && !/undefined|NaN/.test(r.T.join()), 'Kom igång visar målen'); ok(r.g === 'vikt,rorlig' && r.m === 'rorligare' && r.s === 'behall', 'Kom igång sparar ' + JSON.stringify([r.g, r.m, r.s])); ok(!errs.length, 'Kom igång: inga JS-fel ' + errs.join('|')) }
  await b.close(); srv.close(); const fel = out.filter(x => !x[0]); fel.forEach(x => console.log('FEL', x[1])); console.log(`${out.length - fel.length} av ${out.length} klara`); process.exit(fel.length ? 1 : 0);
})();
