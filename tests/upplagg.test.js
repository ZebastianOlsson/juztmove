// Tester för valet mellan varierade pass och samma pass varje vecka: valet, fasta pass, ökning, byten, stopp, åttaveckorsfrågan
// och att den som följer ett eget program inte påverkas. All data är påhittad.
// Kör: python src/build.py && node tests/upplagg.test.js   (SKARM=mapp sparar skärmbilder)
const { chromium } = require('playwright');
const { serve, makeOpen } = require('./ai-harness.js');
const BASE = { onb: { preset: true }, strength: 3, cardio: 1, stepGoal: 8000, moveGoal: 6, theme: 'auto', sound: false, mode: 'gen', level: 2, equip: 'gym', minutes: 45, aiOffer: 'nej', goals: ['muskler'], goal: 'muskler', vardag: 'lite', vardagVald: 1, checkin: { every: 0 } };
const FAST = { ...BASE, upplagg: 'fast' };
const rad = (n, r = 10) => [n, '', `3 × ${r}`, 'straight', '3:1:1:0', '90 s', '', 0, 3, [r, r, r].map(String)];
const LIB = { programs: [{ k: 'DP', n: 'Testprogram' }], workouts: [1, 2, 3].map(d => ({ i: `dp-s1-w1-d${d}`, p: 'DP', s: 1, wk: 1, d, t: 'Pass ' + d, g: ['Bröst'], x: ['Bänkpress', 'Latsdrag', 'Benpress', 'Kabelcurl'].map(n => rad(n)) })) };
const out = [], ok = (c, m) => out.push([!!c, m]);

(async () => {
  const srv = await serve(), browser = await chromium.launch(), open = makeOpen(browser, `http://localhost:${srv.address().port}/`);
  const bild = async (page, n) => { if (process.env.SKARM) await page.screenshot({ path: `${process.env.SKARM}/${n}.png` }) };
  // Hjälpare i sidan: logga nästa pass som gjort för d dagar sedan. f(rad) ger [kg, reps] eller null för "enligt mål".
  const hjalp = page => page.evaluate(() => {
    window.logga = (d, f) => { S.settings.genCur = null; const w = genCurrent(), t = new Date(); t.setHours(12, 0, 0, 0); t.setDate(t.getDate() - d);
      const ex = w.x.map(e => { const p = weightSuggest(e), kg0 = p && p.kgs[0] !== '' ? p.kgs[0] : isBodyEx([e[0], , , , , , , , 3, e[9]]) ? '' : 20, v = (f && f(e, kg0)) || [kg0, e[9][0]];
        return { n: e[0], sets: e[9].map(() => [String(v[0]), String(v[1])]), t: [...e[9]] } });
      S.log.push({ type: 'styrka', date: dkey(t), ts: t.getTime(), wid: w.i, title: w.t, g: w.g, wobj: JSON.parse(JSON.stringify(w)), ex, min: 45 }); S.settings.splitIdx = (S.settings.splitIdx || 0) + 1; S.settings.genCur = null; return w };
  });

  { // Fasta pass: samma övningar vecka efter vecka, ökning
    const { page, errs } = await open({ settings: FAST }); await hjalp(page);
    const v = await page.evaluate(() => { const W = []; for (let i = 0; i < 12; i++)W.push(logga(70 - i * 2 - Math.floor(i / 3))); return { n: W.map(w => w.x.map(e => e[0]).join()), th: W.map(w => w.theme), id: new Set(W.map(w => w.i)).size, x0: W[0].x, x3: W[3].x, plan: splitPlan() } });
    ok(v.plan.length === 3 && [0, 1, 2].every(k => [3, 6, 9].every(a => v.n[k] === v.n[k + a])), 'samma övningar varje vecka');
    ok(new Set(v.n.slice(0, 3)).size === 3 && v.id === 12, 'olika pass olika dagar, eget id varje gång');
    const steg = await page.evaluate(() => { const r = (n, b, kg, done, t, sets = 3) => { S.log = [{ type: 'styrka', date: dkey(addDays(new Date(), -7)), ts: Date.now() - 7 * 864e5, wid: 'x', ex: [{ n, sets: done.map(d => [String(kg), String(d)]), t: done.map(() => String(t)) }] }]; const f = fastSteg([n, '', '', 'straight', '', '', '', 0, sets, Array(sets).fill(String(b)), undefined, { fs: 1, r: String(b), n: sets }]); return [f.kgs[0], f.reps, f.note] };
      return { klar: r('Bänkpress', 8, 50, [8, 8, 8], 8), ej: r('Bänkpress', 8, 52.5, [8, 8, 6], 8), tva: r('Bänkpress', 8, 50, [8, 8], 8), sido: r('Sidolyft med hantlar', 12, 8, [12, 12, 12], 12), sidoTopp: r('Sidolyft med hantlar', 12, 8, [15, 15, 15], 15), kropp: r('Armhävningar', 12, '', [12, 12, 12], 12), kroppEj: r('Armhävningar', 12, '', [14, 13, 12], 14), planka: r('Planka', '45 s', '', ['45 s', '45 s', '45 s'], '45 s'), mal: r('Bänkpress', 5, 60, [10, 10, 10], 10), ny: (() => { S.log = []; return fastSteg(['Bänkpress', '', '', 'straight', '', '', '', 0, 3, ['8', '8', '8'], undefined, { fs: 1, r: '8', n: 3 }]).note })() } });
    ok(steg.klar[0] === 52.5 && steg.klar[1] === '8', 'bänkpress: alla reps ger 2,5 kg mer'); ok(steg.ej[0] === 52.5 && steg.tva[0] === 50, 'bänkpress: missade reps eller set ger samma vikt');
    ok(steg.sido[0] === 8 && steg.sido[1] === '13', 'sidolyft: fler reps först ' + steg.sido); ok(steg.sidoTopp[0] === 9 && steg.sidoTopp[1] === '12', 'sidolyft: vid 15 reps 1 kg mer');
    ok(steg.kropp[1] === '13' && steg.kroppEj[1] === '14', 'armhävningar: målet ökar i reps'); ok(steg.planka[1] === '50 s', 'planka: längre tid');
    ok(steg.mal[0] > 60 && steg.mal[0] <= 70, 'ändrat repsmål: vikten räknas om ' + steg.mal[0]); ok(/Första gången/.test(steg.ny), 'första gången: råd om vikt');
    ok(!errs.length, 'fasta pass: inga JS-fel ' + errs.join('|')); await page.context().close();
  }
  { // Vikter i vanliga pass
    const { page } = await open({ settings: BASE });
    const s = await page.evaluate(() => { const T = (n, kg, r) => { S.log = [{ type: 'styrka', date: today(), ts: Date.now() - 1e6, wid: 'x', ex: [{ n, sets: [1, 2, 3].map(() => [String(kg), String(r)]), t: ['12', '12', '12'] }] }]; return weightSuggest([n, '', '', 'straight', '', '', '', 0, 3, ['12', '12', '12']]).kgs[0] }; return [T('Sidolyft med hantlar', 8, 12), T('Sidolyft i kabel', 5, 12), T('Bänkpress', 60, 12), T('Knäböj med skivstång', 80, 12), T('Hantelcurl', 12, 12)] });
    ok(s.join() === '9,6.25,62.5,85,14', 'mindre steg på lätta vikter, oförändrat på tunga: ' + s);
    const v = await page.evaluate(() => { const A = [...Array(12)].map(() => genWorkout('Push')); return { fast: A.some(w => w.fast || w.x.some(e => e[11])), olika: new Set(A.map(w => w.x.map(e => e[0]).join())).size, t: new Set(A.map(w => w.theme)).size, sp: splitPlan().length, k: S.settings.upplagg } });
    ok(!v.fast && v.olika > 6 && v.t > 1 && v.k === undefined, 'befintlig användare: passen varierar som förut'); await page.context().close();
  }
  { // Ett pass i appen: starta, byt övning varje vecka, spara, nästa vecka
    const { page, errs } = await open({ settings: { ...FAST, strength: 1, cardio: 0 } }); await hjalp(page);
    await page.evaluate(() => { setPlan(today(), 's'); render() }); await page.waitForTimeout(150);
    ok(/samma pass varje vecka/.test(await page.textContent('#view')), 'Idag visar samma pass varje vecka'); await bild(page, 'idag');
    ok(await page.evaluate(() => splitPlan().length) === 1, 'en styrkedag ger ett pass');
    await page.evaluate(() => startWorkout(genCurrent().i)); await page.waitForTimeout(150);
    const orig = await page.evaluate(() => active.w.x[0][0]); await page.locator('.exmer summary').first().click(); await page.click(`[data-once="${orig}"]`); await page.waitForTimeout(150);
    const ny = await page.getAttribute('[data-swpick]', 'data-swpick'); await page.click(`[data-swpick="${ny}"]`); await page.waitForTimeout(150); await bild(page, 'byte');
    ok(await page.evaluate(o => S.settings.fastPass[active.w.focus].x[0][0] === o, orig), 'bytet gäller bara idag tills man väljer');
    await page.click('[data-fastalltid]'); await page.waitForTimeout(150);
    ok(await page.evaluate(n => S.settings.fastPass[active.w.focus].x[0][0] === n, ny) && !await page.$('[data-fastalltid]'), 'Byt varje vecka ändrar grundpasset'); await bild(page, 'pass');
    await page.evaluate(() => { active.sets.forEach(s => s.forEach(x => { x[0] = '20'; x[2] = true })); finishWorkout() }); await page.waitForTimeout(150);
    const nx = await page.evaluate(() => { closeSheet(); return { n: genCurrent().x.map(e => e[0]), kg: weightSuggest(genCurrent().x[0]), f: S.log[0].wobj.fast, l: S.log[0].ex.length } });
    ok(nx.n[0] === ny && nx.f === 1 && nx.kg.kgs[0] > 20, 'nästa pass har den nya övningen och högre vikt ' + JSON.stringify(nx.kg));
    const m = await page.evaluate(() => { const f = genCurrent().focus, a = genCurrent().x.map(e => e[0]); applySetting('passLen', 60, true); const b = genCurrent().x.map(e => e[0]); applySetting('passLen', 45, true); return { a, b, c: genCurrent().x.map(e => e[0]) } });
    ok(m.a.every(n => m.b.includes(n)) && m.a.join() === m.c.join(), 'ändrad passlängd behåller övningarna');
    ok(!errs.length, 'pass: inga JS-fel ' + errs.join('|')); await page.context().close();
  }
  { // Står still, sänk, åttaveckorsfrågan
    const { page, errs } = await open({ settings: { ...FAST, strength: 1, cardio: 0, minutes: 60 } }); await hjalp(page);
    const n = await page.evaluate(() => { let n; [22, 15, 8].forEach(d => { const w = logga(d, (e, kg) => e === undefined ? null : [kg || '', String(Math.max(1, firstNum(e[9][0]) - 2))]); n = w.x[0][0] }); return n });
    ok(await page.evaluate(n => { const p = fastStopp(n); return p && p.ned > 0 && p.ned < p.kg }, n), 'tre pass utan ökning upptäcks');
    await page.evaluate(() => { startWorkout(genCurrent().i) }); await page.waitForTimeout(150); await bild(page, 'stopp');
    const k = +(await page.getAttribute('[data-fastsank]', 'data-fastsank')).split('|')[1]; await page.click('[data-fastsank]'); await page.waitForTimeout(150);
    ok(await page.evaluate(k => active.sets[0][0][0] === String(k), k) && await page.evaluate(n => !fastStopp(n), n), 'sänk: ny vikt i passet och frågan är borta');
    await page.evaluate(() => { active = null; clearActive(); closeSheet(); S.settings.fastFran = dkey(addDays(new Date(), -56)); render() }); await page.waitForTimeout(150);
    ok(await page.isVisible('#fastFraga'), 'efter åtta veckor kommer frågan'); await page.evaluate(() => document.querySelector('#fastFraga').scrollIntoView()); await bild(page, 'atta');
    const fore = await page.evaluate(() => JSON.stringify(S.settings.fastPass));
    await page.click('[data-fast8="ja"]'); await page.waitForTimeout(100);
    const e = await page.evaluate(f => { const a = Object.values(JSON.parse(f))[0].x, b = Object.values(S.settings.fastPass)[0].x; return { d: a.filter((r, i) => r[0] !== b[i][0]).map(r => EXDB.find(q => q.n === r[0]).c), kvar: !!document.querySelector('#fastFraga') } }, fore);
    ok(e.d.length > 0 && e.d.length <= 2 && !e.d.some(Boolean) && !e.kvar, 'högst två mindre övningar byts');
    await page.click('.toastbtn'); ok(await page.evaluate(() => JSON.stringify(S.settings.fastPass)) === fore, 'bytet går att ångra');
    await page.click('[data-fast8="nej"]'); ok(!await page.$('#fastFraga'), 'fortsätt: frågan försvinner');
    ok(!errs.length, 'stopp: inga JS-fel ' + errs.join('|')); await page.context().close();
  }
  { // Eget program: räknas som varierat, platsen finns kvar efter ett byte fram och tillbaka
    const { page, errs } = await open({ settings: { ...BASE, mode: 'program', lastProg: 'dp-s1-w1-d1' }, lib: LIB });
    const fore = await page.evaluate(() => programNext().i); await page.evaluate(() => jagTill('g')); await page.waitForTimeout(150);
    ok(await page.getAttribute('[data-set="upplagg"][data-val="varierat"]', 'aria-pressed') === 'true' && await page.evaluate(() => { jagTill('s'); const x = document.querySelector('[data-set="mode"][data-val="program"]').getAttribute('aria-pressed') === 'true'; jagTill('g'); return x }), 'eget program visas som Varierat');
    await page.evaluate(() => document.querySelector('[data-set="upplagg"]').scrollIntoView({ block: 'center' })); await bild(page, 'jag');
    ok(await page.evaluate(() => S.settings.upplagg === undefined && exTempo(AW(programNext()).x[0]) === '3:1:1:0' && AW(programNext()) === programNext()), 'programpasset är orört, med tempo');
    await page.click('[data-set="upplagg"][data-val="fast"]'); await page.waitForTimeout(150);
    ok(await page.evaluate(() => { jagTill('s'); const x = !document.querySelector('[data-set="mode"]'); jagTill('g'); return x && fastOn() && genCurrent().fast === 1 }), 'fast valt: appen bygger passen');
    await page.click('[data-set="upplagg"][data-val="varierat"]'); await page.waitForTimeout(150);
    ok(await page.evaluate(() => S.settings.mode + programNext().i) === 'program' + fore, 'tillbaka: programmet fortsätter på samma plats');
    ok(!errs.length, 'program: inga JS-fel ' + errs.join('|')); await page.context().close();
  }
  { // Kom igång och alla flikar
    const { page, errs } = await open({ settings: {} }); const nasta = async () => { await page.click('[data-obnext]'); await page.waitForTimeout(60) };
    await nasta(); await nasta(); await page.click('[data-ob="delar"][data-val="s"]'); let sett = 0;
    for (let i = 0; i < 14; i++) { await nasta(); const h = await page.textContent('#sheetBody h1').catch(() => ''); if (/Vilka styrkepass/.test(h)) { sett = 1; ok(await page.getAttribute('[data-ob="upplagg"][data-val="varierat"]', 'aria-pressed') === 'true', 'Kom igång: Nya övningar varje gång är förvalt'); await page.click('[data-ob="upplagg"][data-val="fast"]'); await page.evaluate(() => document.querySelector('[data-ob="upplagg"]').scrollIntoView({ block: 'center' })); await bild(page, 'start') } if (/Ditt schema/.test(h)) break }
    ok(sett && /samma övningar/.test(await page.textContent('#sheetBody')), 'Kom igång: valet ställs och spelas upp'); await nasta(); await page.waitForTimeout(200);
    ok(await page.evaluate(() => S.settings.upplagg === 'fast' && fastOn()), 'Kom igång: valet sparas');
    await page.evaluate(() => { if (document.querySelector('#sheet.open')) closeSheet() });
    for (const t of ['idag', 'kost', 'vecka', 'framsteg', 'jag']) { await page.click(`.tab[data-tab="${t}"]`); await page.waitForTimeout(120); ok(!/Sidan kunde inte visas/.test(await page.textContent('#view')), 'fliken ' + t); if (t === 'bibliotek') await bild(page, 'pass-flik') }
    // Fram i tiden och tillbaka: samma pass väntar
    ok(await page.evaluate(() => { const p = splitPlan(), a = genPeek(1, p[1 % p.length]), b = genPeek(1, p[1 % p.length]); return a.i === b.i && a.fast === 1 }), 'kommande pass är detsamma när man tittar igen');
    ok(!errs.length, 'Kom igång: inga JS-fel ' + errs.join('|')); await page.context().close();
  }
  out.forEach(([c, m]) => console.log((c ? 'OK   ' : 'FEL  ') + m)); const f = out.filter(x => !x[0]).length; console.log(`${out.length - f} av ${out.length} OK`);
  await browser.close(); srv.close(); process.exit(f ? 1 : 0);
})().catch(e => { out.forEach(([c, m]) => console.log((c ? 'OK   ' : 'FEL  ') + m)); console.error(e); process.exit(1) });
