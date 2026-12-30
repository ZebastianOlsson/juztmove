// Tester för Byt lösenord, Glömt lösenordet? och Kontakt. All data är påhittad.
// Kör: python src/build.py && node tests/kontakt.test.js   (SKARM=mapp sparar skärmbilder)
const { chromium } = require('playwright');
const { serve, makeOpen } = require('./ai-harness.js');
const BASE = { onb: { at: '2026-01-01' }, strength: 2, cardio: 1, stepGoal: 8000, moveGoal: 6, sound: false, mode: 'gen', level: 1, equip: 'gym', minutes: 45, goals: ['balans'], goal: 'balans', vardag: 'av', runLevel: '5k', runPref: 'ute', issues: [] };
const out = [], ok = (c, m) => out.push([!!c, m]), CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
(async () => {
  const srv = await serve(), browser = await chromium.launch(), open = makeOpen(browser, `http://localhost:${srv.address().port}/`), SK = process.env.SKARM;
  const bild = async (p, n) => { if (SK) await p.screenshot({ path: `${SK}/${n}.png` }) }, bredd = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  await Promise.all([
    ...[['sv', 'light'], ['en', 'dark']].map(async ([lang, scheme]) => {
      const { page: p, ctx, errs } = await open({ settings: { ...BASE, lang }, scheme }), en = lang === 'en', anrop = []; let put = 200;
      await ctx.route(/auth\/v1\/(token|user)/, async r => { const q = r.request(); if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
        const b = q.postDataJSON(); anrop.push([q.method(), b]);
        if (q.method() === 'PUT') return r.fulfill({ status: put, headers: CORS, json: put === 200 ? { id: 'u' } : { msg: 'New password should be different from the old password.' } });
        if (b.password !== 'gammalt1') return r.fulfill({ status: 400, headers: CORS, json: { msg: 'Invalid login credentials' } });
        const u = await p.evaluate(() => SBUSER); return r.fulfill({ headers: CORS, json: { access_token: 'eyJ.ny.token', refresh_token: 'r2', expires_in: 3600, user: u } }) });
      await p.waitForTimeout(500); await p.evaluate(() => jagTill('a')); await bild(p, 'konto-' + lang); await p.click('[data-bytpw]'); await bild(p, 'byt-' + lang);
      ok(await p.locator('#sheetBody h1').innerText() === (en ? 'Change password' : 'Byt lösenord') && await bredd(p), lang + ': Byt lösenord öppnas och ryms');
      if (en) ok(!/[åäö]/i.test(await p.innerText('#sheetBody')), 'engelska: ingen svensk text');
      const prova = async (a, b) => { await p.fill('#bpwNu', a); await p.fill('#bpwNy', b); await p.click('[data-bpw]'); await p.waitForTimeout(250); return await p.locator('#bpwFel').isVisible() ? p.innerText('#bpwFel') : '' };
      ok(await prova('', 'nytt1234') && await prova('gammalt1', 'kort') && await prova('gammalt1', 'gammalt1') && !anrop.length, lang + ': tomt, kort och samma lösenord stoppas i appen');
      const f = await prova('fel12345', 'nytt1234'); ok(/stämmer inte|incorrect/.test(f) && !anrop.some(a => a[0] === 'PUT'), lang + ': fel nuvarande lösenord byter inget: ' + f);
      put = 422; ok(/annat|different/.test(await prova('gammalt1', 'nytt1234')) && await p.locator('[data-bpw]').isEnabled(), lang + ': fel från servern visas i klartext');
      put = 200; anrop.length = 0; await p.evaluate(() => { document.querySelector('[data-bpw]').click(); document.querySelector('[data-bpw]').click() }); await p.waitForTimeout(400);
      ok(anrop.length === 2 && anrop[1][0] === 'PUT' && anrop[1][1].password === 'nytt1234' && !await p.locator('#sheet.open').count(), lang + ': lösenordet byts en gång och arket stängs');
      ok(await p.evaluate(() => sbLoadSess().access_token === 'eyJ.ny.token' && !!SBUSER), lang + ': man är fortfarande inloggad'); ok(!errs.length, lang + ': inga JS-fel ' + errs.join('|')); await ctx.close() }),
    ...['sv-SE', 'en-GB'].map(async locale => { // Glömt lösenordet: inget mejl, tydligt besked
      const { page: p, ctx, errs, net } = await open({ login: false, locale }); let n = 0; await ctx.route(/auth\/v1\/recover/, r => { n++; return r.fulfill({ headers: CORS, json: {} }) });
      const en = locale !== 'sv-SE', kn = '[data-kontaktskicka]';
      await bild(p, 'valkommen-' + locale); await p.click('[data-kontakt]'); ok(await p.locator('.sticky').count() === 0 && await p.isDisabled(kn), locale + ': Kontakt öppnas från startsidan, tomt går inte att skicka');
      await p.click('[data-kontaktut]'); ok(await p.locator('.sticky [data-lgmode="signup"]').count() === 1, locale + ': Tillbaka leder till startsidan');
      await p.locator('[data-lgmode="login"]').first().click(); await p.fill('#lgEmail', 'ny@example.com'); await bild(p, 'login-' + locale); await p.click('[data-lgforgot]'); await p.waitForTimeout(150); await bild(p, 'glomt-' + locale);
      ok(/glömt mitt lösenord|forgotten my password/.test(await p.inputValue('#kontTxt')) && await p.inputValue('#kontSvar') === 'ny@example.com' && await p.isEnabled(kn) && !n, locale + ': Glömt lösenordet öppnar Kontakt ifyllt, inget mejl skickas');
      if (en) ok(!/[åäö]/i.test(await p.innerText('#sheetBody')), 'engelska: Kontakt utan svensk text');
      ok(await p.evaluate(() => ['kontTxt', 'kontSvar'].every(i => parseFloat(getComputedStyle(document.getElementById(i)).fontSize) >= 16)) && await bredd(p), locale + ': 16 px i fälten och ryms');
      await p.fill('#kontSvar', 'fel adress'); await p.click(kn); ok(/giltig|valid/.test(await p.innerText('.aimsg')) && !net.fb.length, locale + ': ogiltig e-post skickas inte');
      await p.fill('#kontSvar', 'ny@example.com'); net.fbSvar = { status: 429, body: { fel: 'for_manga' } }; await p.click(kn); await p.waitForTimeout(200); ok(/i morgon|tomorrow/.test(await p.innerText('.aimsg')) && await p.inputValue('#kontTxt'), locale + ': fullt i dag sägs, texten är kvar');
      net.fbSvar = null; await p.click(kn); await p.waitForTimeout(250); const f = net.fb[1];
      ok(Object.keys(f).sort().join() === 'enhet,svar,text,version' && f.svar === 'ny@example.com' && await p.locator('#lgEmail').count() === 1 && await p.inputValue('#lgEmail') === 'ny@example.com', locale + ': skickas och man är tillbaka på inloggningen');
      ok(!errs.length, locale + ': inga JS-fel ' + errs.join('|')); await ctx.close() }),
    (async () => { // Kontakt
      const { page: p, ctx, errs } = await open({ settings: BASE }); await p.waitForTimeout(500); await p.click('.tab[data-tab="jag"]'); await bild(p, 'start');
      await p.click('[data-jagsida="hj"]'); ok(await p.evaluate(() => document.querySelector('#view h1').getBoundingClientRect().top >= 0), 'en ny sida öppnas överst'); await bild(p, 'kontakt'); ok(await p.locator('#view section h3').first().innerText() === 'Kontakt', 'Kontakt ligger först under Hjälp och kontakt');
      await p.click('[data-tyck]'); await bild(p, 'meddelande'); ok(/@/.test(await p.inputValue('#fbSvar')) && await bredd(p), 'inloggad: e-posten för svar är ifylld och går att ta bort');
      await p.evaluate(() => { closeSheet(); go('idag'); document.body.style.minHeight = ''; go('jag'); jagTill('g'); document.body.scrollTop = 300 }); const y0 = await p.evaluate(() => rullY()); await p.evaluate(() => document.querySelector('[data-set="strMal"][data-val="behall"]').click()); await p.waitForTimeout(150); ok(y0 > 100 && Math.abs(await p.evaluate(() => rullY()) - y0) < 40, 'ett val flyttar inte sidan ' + y0); await p.click('.tab[data-tab="idag"]'); ok(await p.evaluate(() => rullY()) === 0, 'menyn öppnar nästa sida överst');
      ok(!errs.length, 'kontakt: inga JS-fel ' + errs.join('|'));
      await p.evaluate(() => { closeSheet(); fbD = null; viewKost = () => { throw new Error('Påhittat fel') }; go('kost') }); await p.click('[data-tyckfel]');
      ok(/kost: Påhittat fel/.test(await p.inputValue('#fbTxt')), 'sidan som visas vid fel har en knapp som tar med felet'); await ctx.close();
      const u = await open({ login: false, settings: BASE }); await u.page.evaluate(() => { closeSheet(); S.settings.onb = { at: '2026-01-01' }; jagTill('hj') }); await u.page.click('#view [data-kontakt]'); ok(await u.page.locator('#kontTxt').count() === 1, 'utan konto: Kontakt går att öppna från Inställningar'); await u.page.click('[data-kontaktut]'); ok(!await u.page.locator('#sheet.open').count(), 'utan konto: Stäng leder tillbaka'); await u.ctx.close() })(),
    (async () => { // Listan för den som sköter appen
      const { page: p, ctx, net, errs } = await open({ settings: BASE }); net.utv = true; const nu = new Date().toISOString(); net.fbLista = [{ id: 'k1', user_id: null, typ: 'fel', text: 'Jag har <i>glömt</i>', svar: 'ny@example.com', version: 'v1', enhet: 'iPhone', skapad: nu }, { id: 'k2', user_id: null, typ: 'fel', text: 'x', svar: 'javascript:alert(1)', version: 'v1', enhet: '', skapad: nu }];
      await p.waitForTimeout(400); await p.evaluate(() => showFeedback()); await p.waitForTimeout(250); await bild(p, 'lista');
      ok(/utan inloggning/.test(await p.innerText('#fbLista')) && /<i>glömt/.test(await p.innerText('#fbLista')) && await p.locator('#fbLista a').count() === 1 && await p.locator('#fbLista a').getAttribute('href') === 'mailto:ny@example.com?subject=JuztMove', 'listan visar vem man svarar och bara riktiga adresser blir länkar');
      ok(await p.locator('[data-fbradera]').count() === 2 && await p.locator('[data-fbvisa]').count() === 0, 'meddelanden utan konto går att radera'); ok(!errs.length, 'lista: inga JS-fel ' + errs.join('|')); await ctx.close() })()
  ]);
  await browser.close(); srv.close(); const fel = out.filter(r => !r[0]); fel.forEach(r => console.log('FEL ' + r[1])); console.log(`${out.length - fel.length} av ${out.length} godkända`); process.exit(fel.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
