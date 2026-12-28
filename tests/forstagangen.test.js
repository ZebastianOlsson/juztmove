// Tester för välkomstsidan, första passet, avstämningens takt, löptaket, Ändra-rutan, passkärmen, basperioden, korta pass, långpasset och Framsteg. All data är påhittad.
// Kör: python src/build.py && node tests/forstagangen.test.js
const { chromium } = require('playwright');
const { serve, makeOpen } = require('./ai-harness.js');
const BASE = { onb: { at: '2026-01-01' }, strength: 2, cardio: 2, stepGoal: 8000, moveGoal: 6, theme: 'auto', sound: false, mode: 'gen', level: 1, equip: 'gym', minutes: 45, aiOffer: 'nej', goals: ['balans'], goal: 'balans', vardag: 'av', runLevel: '5k', runPref: 'ute', issues: [] };
const out = [], ok = (c, m) => out.push([!!c, m]);
const BILD = process.env.BILD;

(async () => {
  const srv = await serve(), browser = await chromium.launch(), url = `http://localhost:${srv.address().port}/`, open = makeOpen(browser, url);
  const bild = async (p, n) => { if (BILD) { await p.waitForTimeout(700); await p.screenshot({ path: `${BILD}/${n}.png` }) } };
  const txt = (p, s = '#sheetBody') => p.evaluate(s => document.querySelector(s).innerText, s);
  await Promise.all([
    (async () => { // Välkomstsidan
      const { page: p, errs } = await open({ login: false, settings: { onb: null } });
      ok(/Träning på ditt sätt/.test(await txt(p)) && await p.locator('#lgEmail').count() === 0, 'ny besökare möts av välkomstsidan'); await bild(p, 'valkommen');
      await p.click('[data-lgmode="signup"]'); ok(/Skapa konto/.test(await txt(p)) && await p.locator('#lgEmail').count() === 1, 'Skapa konto öppnar formuläret');
      await p.evaluate(() => { loginState.mode = 'valkommen'; showLogin() }); await p.click('[data-lgskip]'); await p.waitForTimeout(200);
      ok(/Vem tränar/.test(await txt(p)), 'utan konto: direkt till frågorna, ingen andra välkomstsida ' + (await txt(p)).slice(0, 60));
      await p.evaluate(() => { S.settings.skipLogin = false; localStorage.setItem('rs-konto', '1'); lsSave() }); await p.reload(); await p.waitForTimeout(4200);
      ok(/Logga in/.test(await txt(p)) && await p.locator('#lgEmail').count() === 1, 'den som varit inloggad får inloggningen'); ok(!errs.length, 'välkommen: inga JS-fel ' + errs.join('|')); await p.context().close() })(),
    (async () => { // Första passet direkt, styrka och löpning
      for (const T of ['s', 'r']) { const { page: p, errs } = await open({ settings: { ...BASE, weekPlan: null } });
        await p.evaluate(T => { const wd = (new Date().getDay() + 6) % 7, P = Array(7).fill('m'); P[(wd + 2) % 7] = T; P[(wd + 4) % 7] = T === 's' ? 'r' : 's'; S.settings.weekPlan = P; S.settings.strength = 1; S.settings.cardio = 1; delete S.settings.seq; dayOff = 0; go('idag') }, T); await p.waitForTimeout(200);
        await bild(p, 'forsta-' + T); ok(await p.locator('[data-forsta]').count() === 1, T + ': knappen finns på en vilodag'); await p.click('[data-forsta]'); await p.waitForTimeout(300);
        const R = await p.evaluate(() => ({ a: !!active, r: !!runState, plan: S.days[today()].plan, om2: plannedFor(addDays(new Date(), 2)), bonus: !!(active && active.bonus) }));
        ok((T === 's' ? R.a : R.r) && R.plan === T && R.om2 === 'm' && !R.bonus, T + ': passet startar och dagarna byter plats ' + JSON.stringify(R));
        ok(await p.evaluate(() => { active = null; runState = null; S.log = [{ type: 'annat', date: today(), ts: 1, title: 'x' }]; setPlan(today(), null); render(); return !document.querySelector('[data-forsta]') }), T + ': knappen försvinner när något är loggat');
        ok(!errs.length, T + ': inga JS-fel ' + errs.join('|')); await p.context().close() } })(),
    (async () => { // Avstämning en gång i veckan, sparat val ligger kvar
      const { page: p } = await open({ settings: BASE });
      const R = await p.evaluate(() => { const st = S.settings, kor = (every, d) => { delete st.checkin; const c = ciConf(); if (every) c.every = every; c.start = dkey(addDays(new Date(), -d)); return ciDue() }; return [kor(0, 6), kor(0, 7), kor(3, 3), (delete st.checkin, ciConf().every)] });
      ok(R.join() === 'false,true,true,7', 'avstämning: första efter en vecka, eget val på tre dagar gäller ' + R); await p.context().close() })(),
    (async () => { // Löptaket
      const { page: p, errs } = await open({ settings: { onb: null } });
      const R = await p.evaluate(() => { const kor = (lvl, iss, c) => { localStorage.removeItem('rs-ob'); showOnboarding(); Object.assign(OB.a, { delar: ['s', 'r'], strength: 1, cardio: c, runLevel: lvl, issues: iss, plan: null }); OB.i = OB_STEPS.indexOf('preview'); renderOB(); return [OB.a.plan.filter(x => x === 'r').length, /Vi börjar med/.test(document.querySelector('#sheetBody').innerText)] };
        const ut = { nyb: kor('nyb', [], 5), grav: kor('5k', ['gravid'], 4), van: kor('10k', [], 5), fa: kor('nyb', [], 2) }; kor('nyb', [], 5); const i = OB.a.plan.indexOf('s'); document.querySelector(`[data-obday="${i}"]`).click(); ut.hojd = OB.a.plan.filter(x => x === 'r').length; renderOB(); ut.kvar = OB.a.plan.filter(x => x === 'r').length; return ut });
      ok(R.nyb.join() === '3,true' && R.grav.join() === '2,true', 'löptak för nybörjare och gravida ' + JSON.stringify(R)); ok(R.van.join() === '5,false' && R.fa.join() === '2,false', 'inget tak för vana eller den som valt få'); ok(R.hojd === 4 && R.kvar === 4, 'det går att höja själv');
      for (const s of ['strength', 'run', 'issues']) { await p.evaluate(s => { OB.a.runLevel = '5k'; OB.a.strength = 2; OB.i = OB_STEPS.indexOf(s); renderOB() }, s); const dold = p.locator(`[data-obmer="${s}"] [data-ob]`).first(); ok(!await dold.isVisible(), s + ': mindre viktiga frågor är hopfällda'); await bild(p, 'fraga-' + s); await p.click(`[data-obmer="${s}"] summary`); await dold.click(); await p.waitForTimeout(80); ok(await p.locator(`[data-obmer="${s}"] [data-ob]`).first().isVisible(), s + ': delen är öppen efter ett val') }
      ok(!errs.length, 'frågor: inga JS-fel ' + errs.join('|')); await p.context().close() })(),
    (async () => { // Ändra-rutan
      const { page: p, errs } = await open({ settings: BASE });
      for (const T of ['s', 'r', 'm']) { await p.evaluate(T => { closeSheet(); setPlan(today(), T); showDayEdit() }, T); await p.waitForTimeout(100); const syns = await p.locator('.dayedit .opt:visible strong').allTextContents(); await bild(p, 'andra-' + T);
        ok(syns.length <= 4 && (T === 'm' || (syns.includes('Byt pass') && syns.includes('Vila idag') && syns.some(x => /Flytta/.test(x)))), T + ': få val först ' + syns); await p.click('.flerval summary'); const alla = await p.locator('.dayedit .opt:visible').count(); ok(alla > syns.length, T + ': resten under Fler val ' + alla) }
      const R = await p.evaluate(() => { setPlan(today(), 's'); showDayEdit(); document.querySelector('[data-editrest]').click(); return [plannedFor(new Date()), plannedFor(addDays(new Date(), 1)), seqType(0)] }); ok(R[0] === 'v' && R[1] === R[2], 'Flytta: vila idag och passet i morgon ' + R);
      ok(!errs.length, 'Ändra: inga JS-fel ' + errs.join('|')); await p.context().close() })(),
    (async () => { // Passkärmen och basperioden
      const { page: p, errs } = await open({ settings: BASE });
      await p.evaluate(() => { setPlan(today(), 's'); startWorkout(genCurrent().i) }); await p.waitForTimeout(200); ok(!await p.locator('#sheet [data-avoid]').first().isVisible() && await p.locator('.exmer summary').first().isVisible(), 'passet: länkarna ligger bakom Ändra övningen'); await bild(p, 'pass');
      await p.locator('.exmer summary').first().click(); await p.locator('#sheet [data-expref$="|1"]').first().click(); ok(await p.locator('#sheet [data-expref$="|1"]').first().getAttribute('aria-pressed') === 'true', 'passet: valen fungerar'); await bild(p, 'pass-oppet');
      const R = await p.evaluate(() => { active = null; S.settings.exPref = {}; const stora = w => w.x.flatMap(e => e[0].split(' / ')).filter(n => (EXDB.find(e => e.n === n) || {}).c).slice(0, 4).join(), kor = f => [...Array(12)].map(() => genWorkout(f)), olika = A => new Set(A.map(stora)).size, ut = {};
        const logga = (w, d) => { const k = dkey(addDays(new Date(), -d)); S.log.push({ type: 'styrka', date: k, ts: +new Date(k + 'T12:00'), wobj: w, wid: w.i, ex: w.x.map(e => ({ n: e[0], sets: [['10', '10']], t: ['10'] })) }) };
        S.log = []; ut.ny = olika(kor('Helkropp A')); ut.golv = kor('Helkropp A').some(w => w.x.some(e => /Golvpress/.test(e[0]))); const w = genWorkout('Helkropp A'); logga(w, 20); ut.v3 = kor('Helkropp A').every(x => stora(x) === stora(w)); S.log[0].date = dkey(addDays(new Date(), -40)); ut.sen = olika(kor('Helkropp A')); S.log = []; S.settings.level = 2; ut.van = olika(kor('Helkropp A'));
        S.settings.level = 1; S.settings.minutes = 30; S.settings.equip = 'hantlar'; ut.bal = {}; for (const f of ['Överkropp & bål', 'Rumpa & ben', 'Rumpa & baksida']) ut.bal[f] = genWorkout(f).x.map(e => e[0]);
        S.settings.upplagg = 'fast'; S.settings.sex = 'k'; S.settings.goals = ['rumpa']; const a = fastPassNy('Rumpa & ben').x.map(e => e[0]), b = fastPassNy('Rumpa & baksida').x.map(e => e[0]); ut.lika = a.filter(n => b.includes(n)).length; ut.a = a; ut.b = b; ut.kvar = fastPassNy('Rumpa & ben').x.map(e => e[0]).join() === a.join(); return ut });
      ok(R.ny === 1 && R.v3, 'nybörjare: samma stora övningar ' + JSON.stringify([R.ny, R.v3])); ok(!R.golv, 'gym: ingen golvpress'); ok(R.sen > 1 && R.van > 1, 'efter fyra veckor och för vana växlar passen'); ok(R.bal['Överkropp & bål'].some(n => /planka|bug|crunch|twist|climber|hold|dog/i.test(n)), 'kort Överkropp & bål har en bålövning ' + R.bal['Överkropp & bål']);
      ok(R.lika < Math.min(R.a.length, R.b.length) - 1 && R.kvar, 'rumppassen är olika och ligger fast: ' + R.a + ' | ' + R.b); ok(!errs.length, 'pass: inga JS-fel ' + errs.join('|')); await p.context().close() })(),
    (async () => { // Långpasset
      const { page: p } = await open({ settings: { ...BASE, runLevel: '10k', tenK: '48', v10: 12.5 } });
      const R = await p.evaluate(() => { const st = S.settings, ut = {}, pass = (n, min, rid, rpe) => { const d = dkey(addDays(new Date(), -n)); return { type: 'löpning', date: d, ts: +new Date(d + 'T12:00'), rid, min, km: min / 60 * 9.4, rpe } }; S.log = []; st.runGoal = ''; setRunGoal('fart'); ut.start = runLongId(0); S.log = [pass(0, 37, 'm-i-6x3', 7)]; ut.efter = runLongId(0); S.log.push(pass(0, 40, 'm-l-45', 8)); ut.tungt = runLongId(0);
        S.log = [pass(0, 30, 'm-e-30', 4)]; st.runPlan.start = dkey(addDays(new Date(), -40)); ut.sen = runLongId(0); S.log = [pass(5, 30, 'm-e-30', 4)]; st.runGoal = ''; setRunGoal('fart'); ut.logg = [runLongId(0), st.runPlan.uppg]; S.log = []; st.runGoal = ''; st.runLevel = '5k'; setRunGoal('langre'); ut.fem = runLongId(0); return ut });
      ok(R.start === 'm-l-45' && R.efter === 'm-l-45', '10 km-löpare: långpass på 45 min från start ' + JSON.stringify(R)); ok(R.tungt === 'm-l-40', 'kändes det tungt blir det inte längre'); ok(R.sen === 'm-l-33' && +R.logg[0].slice(4) <= 33 && !R.logg[1], 'finns en logg gäller 10 procent'); ok(R.fem === 'm-l-30', '5 km-löpare: 30 min'); await p.context().close() })(),
    (async () => { // Framsteg jämför med samma veckodag
      const { page: p, errs } = await open({ settings: BASE }); const ons = new Date(); ons.setHours(12, 0, 0, 0); ons.setDate(ons.getDate() - (ons.getDay() + 6) % 7 + 9); await p.clock.setFixedTime(ons);
      const kor = (denna, forra) => p.evaluate(([a, b]) => { const mon = monday(new Date()), P = (d, min) => ({ type: 'löpning', date: dkey(addDays(mon, d)), ts: +addDays(mon, d) + min, min, km: 5, rid: 'r-5d', title: 'Lugnt' }); S.log = [...b.map(([d, m]) => P(d - 7, m)), ...a.map(([d, m]) => P(d, m))]; go('framsteg'); return [...document.querySelectorAll('#view section')].map(x => x.innerText).filter(x => /Läget just nu|Den här veckan/.test(x)).join('\n') }, [denna, forra]);
      const A = await kor([[0, 30]], [[0, 30], [4, 40], [6, 60]]); ok(!/▼|matcha/.test(A) && /som förra/.test(A) && /måndag–onsdag/.test(A), 'pass senare förra veckan räknas inte mot dig ' + A.replace(/\n+/g, ' / ')); const B = await kor([[0, 30], [1, 45]], [[0, 30]]); ok(/45 min mer/.test(B), 'mer än vid samma tid visas'); ok(!errs.length, 'Framsteg: inga JS-fel ' + errs.join('|')); await bild(p, 'framsteg'); await p.context().close() })(),
  ]);
  await browser.close(); srv.close();
  const fel = out.filter(r => !r[0]); fel.forEach(r => console.log('FEL ' + r[1])); console.log(`${out.length - fel.length} av ${out.length} godkända`); process.exit(fel.length ? 1 : 0);
})().catch(e => { out.filter(r => !r[0]).forEach(r => console.log('FEL ' + r[1])); console.error(e); process.exit(1) });
