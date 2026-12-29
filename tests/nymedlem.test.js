// Tester för en ny medlems första veckor: konto, frågorna vid start, löpning från noll, viktsteg och avstämning. All data är påhittad.
// Kör: python src/build.py && node tests/nymedlem.test.js
const { chromium } = require('playwright');
const { serve, makeOpen } = require('./ai-harness.js');
const BASE = { onb: { at: '2026-01-01' }, strength: 2, cardio: 2, stepGoal: 8000, moveGoal: 6, theme: 'auto', sound: false, mode: 'gen', level: 1, equip: 'gym', minutes: 45, aiOffer: 'nej', goals: ['balans'], goal: 'balans', vardag: 'av', runLevel: 'nyb', runPref: 'ute', issues: [] };
const out = [], ok = (c, m) => out.push([!!c, m]);

(async () => {
  const srv = await serve(), browser = await chromium.launch(), url = `http://localhost:${srv.address().port}/`, open = makeOpen(browser, url);
  const toastTxt = p => p.evaluate(() => (document.querySelector('.toast') || {}).textContent || '');
  await Promise.all([
    (async () => { // Konto: begripliga fel, inget dubbelt konto
      const { page: p, ctx, errs } = await open({ login: false }); let n = 0, svar = 'nät';
      await ctx.route(/auth\/v1\/(signup|recover)/, async r => { if (r.request().method() === 'OPTIONS') return r.fallback(); n++; if (svar === 'nät') return r.abort('internetdisconnected');
        await new Promise(x => setTimeout(x, 300)); return r.fulfill({ status: 429, headers: { 'access-control-allow-origin': '*' }, json: { msg: 'email rate limit exceeded' } }) });
      await p.click('[data-lgmode="signup"]'); await p.fill('#lgEmail', 'ny@example.com'); await p.fill('#lgPw', 'hemligt1'); await p.click('[data-lggo]'); await p.waitForTimeout(200);
      ok(/nät/i.test(await toastTxt(p)) && !/fetch/i.test(await toastTxt(p)), 'utan nät: svensk text'); svar = '429'; n = 0;
      await p.evaluate(() => { const b = document.querySelector('[data-lggo]'); b.click(); b.click() }); await p.waitForTimeout(600);
      ok(n === 1, 'dubbeltryck skickar en gång (' + n + ')'); ok(/försök/i.test(await toastTxt(p)) && !/rate/i.test(await toastTxt(p)), 'för många försök: svensk text');
      ok(await p.locator('[data-lggo]').isEnabled(), 'knappen går att trycka på igen'); ok(!errs.length, 'konto: inga JS-fel ' + errs.join('|')); await ctx.close() })(),
    (async () => { // Länken i mejlet har gått ut
      const { page: p } = await open({ login: false, hash: '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid' });
      ok(/länken/i.test(await p.textContent('#sheetBody')) && /Glömt lösenordet/.test(await p.textContent('#sheetBody')), 'utgången länk förklaras'); ok(!/error/.test(p.url()), 'adressen städas'); await p.context().close() })(),
    (async () => { // Nytt lösenord innan frågorna är besvarade
      const { page: p } = await open({ login: false, hash: '#access_token=eyJ.test.token&refresh_token=r1&expires_in=3600&type=recovery' }); await p.waitForTimeout(900);
      ok(await p.locator('#npw').count() === 1, 'nytt lösenord täcks inte av frågorna'); await p.context().close() })(),
    ...['sv-SE', 'en-GB'].map(async locale => { // Ögat i lösenordsrutan: logga in, skapa konto
      const en = locale !== 'sv-SE', { page: p, ctx, errs } = await open({ login: false, locale }), typ = () => p.getAttribute('#lgPw', 'type'); let typVidSvar = '';
      await ctx.route(/auth\/v1\/token/, async r => { if (r.request().method() === 'OPTIONS') return r.fallback(); typVidSvar = await typ(); return r.fulfill({ status: 400, headers: { 'access-control-allow-origin': '*' }, json: { msg: 'invalid login credentials' } }) });
      for (const m of ['login', 'signup']) {
        await p.locator(`[data-lgmode="${m}"]`).first().click(); await p.fill('#lgPw', 'Hemligt1');
        const o = p.locator('[data-pwvisa]'), namn = () => o.getAttribute('aria-label', { timeout: 2000 }).catch(() => null);
        ok(await typ() === 'password' && await namn() === (en ? 'Show password' : 'Visa lösenordet'), `öga ${m} ${locale}: dolt från början`);
        ok(await p.locator('label[for="lgPw"]').innerText() === (en ? 'Password' : 'Lösenord') + (m === 'login' ? '' : en ? ' (at least 6 characters)' : ' (minst 6 tecken)'), `öga ${m} ${locale}: etiketten på rätt språk`);
        if (!await o.count()) continue;
        await p.focus('#lgPw'); await o.click(); ok(await typ() === 'text' && await p.inputValue('#lgPw') === 'Hemligt1' && await namn() === (en ? 'Hide password' : 'Dölj lösenordet'), `öga ${m} ${locale}: visar det man skrivit`);
        ok(await p.evaluate(() => document.activeElement.id === 'lgPw'), `öga ${m} ${locale}: tangentbordet ligger kvar`);
        const b = await o.boundingBox(); ok(b.width >= 44 && b.height >= 44, `öga ${m} ${locale}: går att träffa ${b.width}×${b.height}`);
        await o.click(); ok(await typ() === 'password' && await p.inputValue('#lgPw') === 'Hemligt1', `öga ${m} ${locale}: döljer igen`) }
      await p.locator('[data-lgmode="login"]').first().click(); await p.fill('#lgEmail', 'ny@example.com'); await p.fill('#lgPw', 'Hemligt1'); if (await p.locator('[data-pwvisa]').count()) await p.click('[data-pwvisa]');
      await p.click('[data-lggo]'); await p.waitForTimeout(400); ok(typVidSvar === 'password', `öga ${locale}: döljs när man loggar in`); ok(!errs.length, 'öga: inga JS-fel ' + errs.join('|')); await ctx.close() }),
    (async () => { // Välkomstsidans knappar följer inte med till inloggningen, och det går att växla
      const { page: p, errs } = await open({ login: false }), h = () => p.locator('#sheetBody h1').innerText(), kvar = () => p.locator('.sticky').count();
      ok(await kvar() === 1, 'välkomstsidan har sina knappar'); await p.click('.sticky [data-lgmode="login"]'); ok(await h() === 'Logga in' && await kvar() === 0, 'inloggningen: inga knappar kvar från välkomstsidan');
      await p.fill('#lgEmail', 'ny@example.com'); await p.locator('#sheetBody [data-lgmode="signup"]').click(); ok(await h() === 'Skapa konto' && await p.inputValue('#lgEmail') === 'ny@example.com' && await kvar() === 0, 'växla till skapa konto');
      await p.locator('#sheetBody [data-lgmode="login"]').click(); ok(await h() === 'Logga in' && await kvar() === 0, 'växla tillbaka till logga in'); ok(!errs.length, 'växla: inga JS-fel'); await p.context().close() })(),
    (async () => { // Skapa konto direkt från välkomstsidan
      const { page: p } = await open({ login: false }); await p.click('.sticky [data-lgmode="signup"]'); ok(await p.locator('#sheetBody h1').innerText() === 'Skapa konto' && await p.locator('.sticky').count() === 0, 'skapa konto: inga knappar kvar från välkomstsidan'); await p.context().close() })(),
    (async () => { // Ögat när man väljer nytt lösenord
      const { page: p } = await open({ login: false, locale: 'en-GB', hash: '#access_token=eyJ.test.token&refresh_token=r1&expires_in=3600&type=recovery' }); await p.waitForTimeout(900); await p.fill('#npw', 'Hemligt1');
      const o = p.locator('[data-pwvisa]'), finns = await o.count() === 1; if (finns) await o.click(); ok(finns && await p.getAttribute('#npw', 'type') === 'text', 'öga: nytt lösenord går att visa'); ok(await p.locator('label[for="npw"]').innerText() === 'New password (at least 6 characters)', 'öga: nytt lösenord, etiketten på engelska'); await p.context().close() })(),
    (async () => { // Målen följer det man valt
      const { page: p, errs } = await open({ settings: { onb: null } });
      const R = await p.evaluate(() => { const ut = {}, kor = (d, n) => { S.settings.onb = null; showOnboarding(); OB.i = OB_STEPS.indexOf('delar'); renderOB(); d.forEach(x => document.querySelector(`[data-ob="delar"][data-val="${x}"]`).click());
          document.querySelector('[data-obnext]').click(); ut[n] = { steg: OB_STEPS[OB.i], mal: OB.a.goals.slice(), val: [...document.querySelectorAll('[data-obgoal]')].map(b => b.dataset.obgoal) } };
        try { localStorage.removeItem('rs-ob') } catch (e) {} kor(['s'], 's'); localStorage.removeItem('rs-ob'); kor(['r'], 'r'); localStorage.removeItem('rs-ob'); kor(['v'], 'v'); localStorage.removeItem('rs-ob'); kor(['r', 's'], 'rs'); localStorage.removeItem('rs-ob');
        ut.form6 = splitFromGoal(['form', 'muskler', 'kondition'], 6); ut.styrka3 = splitFromGoal(['styrka', 'kondition'], 3); return ut });
      ok(R.s.steg === 'goal' && !R.s.val.includes('kondition'), 'bara styrka: inget löpmål bland målen'); ok(R.r.steg === 'days' && R.r.mal.join() === 'kondition', 'bara löpning: styrkemålen visas inte'); ok(R.v.mal.join() === 'rorelse' && R.v.steg === 'steps', 'bara vardagsrörelse: styrkemålen visas inte');
      ok(R.rs.steg === 'goal' && R.rs.mal.join() === 'balans' && R.rs.val.includes('kondition'), 'styrka och löpning: alla mål'); ok(R.form6[0] >= 2, 'form först och kondition sist: mer än ett styrkepass av sex ' + R.form6); ok(R.styrka3.join() === '2,1', 'styrka och kondition: ett löppass'); ok(!errs.length, 'mål: inga JS-fel ' + errs.join('|')); await p.context().close() })(),
    (async () => { // Schemat börjar på rätt veckodag även när frågorna besvaras en annan dag än första besöket
      const { page: p } = await open({ settings: { onb: null } });
      const R = await p.evaluate(() => { const wd = (new Date().getDay() + 6) % 7; S.settings.seq = { pos: (wd + 5) % 7, res: null, doneType: null, at: dkey(addDays(new Date(), -2)) }; showOnboarding(); OB.a.delar = ['s', 'r']; OB.a.strength = 2; OB.a.cardio = 2; OB.a.plan = weekTemplate(2, 2, true); obSave(); return [plannedFor(new Date()), S.settings.weekPlan[wd]] });
      ok(R[0] === R[1], 'dagens pass är det som visades i schemat ' + R); await p.context().close() })(),
    (async () => { // Löpning från noll
      const { page: p, errs } = await open({ settings: BASE }); const tors = new Date(); tors.setHours(12, 0, 0, 0); tors.setDate(tors.getDate() - (tors.getDay() + 6) % 7 + 10); await p.clock.setFixedTime(tors);
      const R = await p.evaluate(() => { const ut = {}, st = S.settings, lop = (d, id, min, rpe) => ({ type: 'löpning', date: d, ts: +new Date(d + 'T12:00:00') + min, rid: id, min, rpe });
        const ga = RUNS_NYB[0].seg.findIndex(x => x[1] === 'j'); st.v10 = 4; ut.ga = segPlan(RUNS_NYB[0], RUNS_NYB[0].seg[ga], ga).kmh; st.v10 = 0;
        /* Ett enda pass förra veckan och ett den här: nästa steg gäller ändå. */
        const mon = monday(new Date()); S.log = [lop(dkey(addDays(mon, -2)), 'r-n0', 28, 5)]; st.runStep = 2; st.cardio = 3; S.log.push(lop(dkey(addDays(mon, 0)), 'r-n1', 30, 5));
        ut.steg = rankRuns(true)[0].id; for (const n of [0, 1, 2]) S.log.push(lop(dkey(addDays(mon, n)), 'r-n1', 30 + n, 5)); ut.over = rankRuns(true)[0].id;
        st.nybJog = null; const f = v10Base(); ut.msg = adaptRun(RUNS_NYB[0], 8, []); ut.jog = st.nybJog; ut.fart = v10Base() === f; for (let i = 0; i < 20; i++) adaptRun(RUNS_NYB[0], 9, []); ut.golv = st.nybJog;
        return ut });
      ok(R.ga >= 5 && R.ga <= 6, 'gångdelarna går i gångfart, inte efter löpfarten ' + R.ga); ok(R.steg === 'r-n2', 'andra veckan fortsätter på nästa steg ' + R.steg); ok(['r-n1', 'r-n2'].includes(R.over), 'fler pass än planerat: högst ett steg tillbaka ' + R.over);
      ok(R.jog === 6.5 && R.fart, 'för jobbigt: joggen sänks, inte 10 km-farten ' + JSON.stringify(R)); ok(R.golv >= 5.5, 'joggfarten har ett golv ' + R.golv); ok(/6,5/.test(R.msg), 'texten säger nya joggfarten: ' + R.msg);
      const t = await p.evaluate(() => { S.log = []; const st = S.settings; st.runStep = 0; st.nybJog = null; st.weekPlan = Array(7).fill('r'); delete st.seq; dayOff = 0; go('idag'); return document.querySelector('#view').innerText });
      ok(!/10 km-/.test(t) && /Joggfart/.test(t), 'nybörjare ser joggfart, inte 10 km-fart');
      const N = await p.evaluate(() => [6, 7].map(x => { const st = S.settings; st.runLevel = 'nyb'; st.runStep = 0; runLog = { rpe: x, pain: 0, area: '', actual: null }; openSheet('<textarea id="runNote"></textarea>'); saveRun(RUNS_NYB[0]); return st.runStep }));
      ok(N.join() === '1,0' && await p.evaluate(() => /6\/10 eller lägre/.test(RUNS_NYB[0].desc)), 'nästa steg vid högst 6/10, och texten säger samma sak ' + N);
      const G = await p.evaluate(() => { const st = S.settings; st.runStep = RUNS_NYB.length - 1; st.nybJog = 7; st.v10 = 7.5; runLog = { rpe: 5, pain: 0, area: '', actual: null }; openSheet('<textarea id="runNote"></textarea>'); saveRun(RUNS_NYB[RUNS_NYB.length - 1]); return [st.runLevel, Math.round(v10Base() * 7.5) / 10] });
      ok(G[0] === '5k' && Math.abs(G[1] - 7) < 0.15, 'vidare till 5 km: lugnt pass i samma fart som joggen ' + G); ok(!errs.length, 'löpning: inga JS-fel ' + errs.join('|')); await p.context().close() })(),
    (async () => { // Farten: lugna pass ändrar den inte, och texten säger var den kommer från
      const { page: p } = await open({ settings: { ...BASE, runLevel: '10k', tenK: '48', v10: 12.5 } });
      const R = await p.evaluate(() => { const ut = { fran: speedHint().from }; const kor = (id, r) => { S.settings.v10 = 12.5; adaptRun(runById(id), r, []); return S.settings.v10 }; ut.lugn = kor('m-e-30', 7); ut.hard = kor('m-i-6x3', 9); ut.sedan = speedHint().from; return ut });
      ok(R.fran === 'tenk', 'fart ur 10 km-tiden kallas inte kalibrerad'); ok(R.lugn === 12.5, 'jobbigt lugnt pass sänker inte farten'); ok(R.hard === 12 && R.sedan === 'plan', 'jobbigt hårt pass sänker farten'); await p.context().close() })(),
    (async () => { // Viktsteg och kroppsvikt
      const { page: p } = await open({ settings: { ...BASE, equip: 'kropp' } });
      const R = await p.evaluate(() => { const b = n => isBodyEx([n, , , , , , , , 3, ['10', '10', '10']]); return { split: viktSteg('Split squat med knät över tårna', 8), split2: viktSteg('Split squat med knät över tårna', 14), knab: viktSteg('Knäböj med skivstång', 60), rdl: viktSteg('Rumänska marklyft med hantlar', 14),
          arm: b('Armhävningar') && !hantValHTML(['Armhävningar']), utf: b('Bakåtutfall') && !hantValHTML(['Bakåtutfall']), gym: (S.settings.equip = 'gym', !b('Bakåtutfall') && !!hantValHTML(['Bakåtutfall']) && b('Armhävningar')) } });
      ok(R.split === 1 && R.split2 === 2, 'hantelövning ökar 1–2 kg per hantel ' + R.split + ' ' + R.split2); ok(R.knab === 5 && R.rdl === 2, 'övriga viktsteg som förut'); ok(R.arm && R.utf && R.gym, 'kroppsvikt: inget viktfält och inget hantelval ' + JSON.stringify(R)); await p.context().close() })(),
    (async () => { // Avstämning: besvarade frågor sparas även med Stäng
      const { page: p } = await open({ settings: { ...BASE, checkin: undefined } });
      const R = await p.evaluate(() => { const c = ciConf(); c.every = 3; c.start = dkey(addDays(new Date(), -9)); c.last = null; const fore = ciDue(); ciQ = { i: 99, a: { feel: 'lagom', more: { s: 0, r: 0, m: 0, v: 0 } }, q: ciQuestions() }; renderCiResult(); [...document.querySelectorAll('#sheetBody button')].find(b => b.textContent === 'Stäng').click(); return [fore, ciDue(), (S.settings.checkins || []).length] });
      ok(R[0] && !R[1] && R[2] === 1, 'Stäng på sista sidan sparar svaren ' + R); await p.context().close() })(),
    (async () => { // Texter: tomma delar, datum
      const { page: p } = await open({ settings: { ...BASE, cardio: 0, weekPlan: null } });
      const R = await p.evaluate(() => { const d = n => dkey(addDays(new Date(), -n)), P = (n, id) => ({ type: 'styrka', date: d(n), ts: Date.now() - n * 864e5, title: 'Ben', min: 40, vol: 600, ex: [{ n: 'Benpress', sets: [['50', '10']], t: ['10'] }] }); S.log = [P(9)]; go('vecka'); const v = document.querySelector('#view').innerText; go('framsteg'); return { v, f: document.querySelector('#view').innerText } });
      ok(!/0\/0/.test(R.v), 'Vecka: ingen ruta för det man inte valt'); ok(!/\b\d\d\/\d\d\b/.test(R.f), 'Framsteg: datum på svenska'); ok(!/Logga vikter i passen/.test(R.f), 'personbästa: texten stämmer när vikter är loggade'); await p.context().close() })(),
  ]);
  await browser.close(); srv.close();
  const fel = out.filter(r => !r[0]); fel.forEach(r => console.log('FEL ' + r[1])); console.log(`${out.length - fel.length} av ${out.length} godkända`); process.exit(fel.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
