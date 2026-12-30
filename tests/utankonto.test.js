// Tester för läget utan konto: texten på välkomstsidan, Idag och Inställningar, och att det man gjort följer med till ett nytt konto. All data är påhittad.
// Kör: python src/build.py && node tests/utankonto.test.js
const { chromium } = require('playwright');
const { serve, makeOpen, USER, CORS } = require('./ai-harness.js');
const BASE = { onb: { at: '2026-01-01' }, skipLogin: true, strength: 2, cardio: 2, stepGoal: 8000, moveGoal: 6, theme: 'auto', sound: false, mode: 'gen', level: 1, equip: 'gym', minutes: 45, aiOffer: 'nej', goals: ['balans'], goal: 'balans', vardag: 'av', runLevel: '5k', runPref: 'ute', issues: [] };
const out = [], ok = (c, m) => out.push([!!c, m]), BILD = process.env.BILD;

(async () => {
  const srv = await serve(), browser = await chromium.launch(), open = makeOpen(browser, `http://localhost:${srv.address().port}/`);
  const bild = async (p, n) => { if (BILD) { await p.waitForTimeout(700); await p.screenshot({ path: `${BILD}/${n}.png` }) } };
  const idag = new Date().toLocaleDateString('sv-SE'), LOG = [{ type: 'annat', date: idag, ts: Date.now() - 1e6, title: 'Simning', min: 30 }];
  const ruta = p => p.locator('#view [data-utankonto]');
  for (const [locale, scheme, re] of [['sv-SE', 'light', /testar utan konto[\s\S]*bara på den här telefonen[\s\S]*försvinner[\s\S]*på riktigt/], ['en-GB', 'dark', /without an account[\s\S]*this phone only[\s\S]*disappears[\s\S]*for real/]]) {
    const n = locale.slice(0, 2), lang = n === 'en' ? 'en' : 'sv';
    { const { page: p, errs, ctx } = await open({ login: false, locale, scheme }); // Välkomstsidan
      ok((lang === 'sv' ? /Utan konto sparas allt bara/ : /Without an account, everything/).test(await p.innerText('#sheetBody')), n + ': välkomstsidan säger vad utan konto betyder'); await bild(p, 'valkommen-' + n);
      ok(!errs.length, n + ': välkommen utan JS-fel ' + errs.join('|')); await ctx.close() }
    { const { page: p, errs, ctx, net } = await open({ login: false, locale, scheme, local: { settings: { ...BASE, lang }, days: {}, log: LOG } });
      await p.evaluate(l => localStorage.setItem('rs-lang', l), lang); await p.reload(); await p.waitForTimeout(900);
      ok(await p.locator('.backupcard').count() === 0, n + ': inget dubbelt kort om säkerhetskopia');
      ok(await ruta(p).count() === 1 && re.test(await ruta(p).innerText()), n + ': rutan på Idag'); await bild(p, 'idag-' + n);
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), n + ': inget sticker ut i sidled');
      await p.evaluate(() => { go('jag'); document.querySelectorAll('details').forEach(d => d.open = true) });
      ok(re.test(await p.innerText('#view')) && await p.locator('#view [data-lgmode="signup"]').count() === 1 && await p.locator('#view [data-login]').count() >= 1, n + ': Inställningar förklarar och har båda knapparna');
      await p.locator('#view [data-lgmode="signup"]').scrollIntoViewIfNeeded(); await bild(p, 'installningar-' + n);
      await p.evaluate(() => go('kost')); ok(await ruta(p).count() === 0, n + ': rutan finns bara på Idag');
      // Skapa konto: träningen följer med och rutan försvinner
      await p.evaluate(() => go('idag')); await ruta(p).locator('button').click();
      ok(await p.locator('#lgEmail').count() === 1 && await p.locator('#sheetBody [data-close]').count() === 1, n + ': knappen öppnar Skapa konto och det går att stänga');
      await ctx.route(/auth\/v1\/signup/, r => r.request().method() === 'OPTIONS' ? r.fallback() : r.fulfill({ headers: CORS, json: { access_token: 'eyJ.a.b', refresh_token: 'r', expires_in: 3600, user: USER } }));
      await p.fill('#lgEmail', USER.email); await p.fill('#lgPw', 'Hemligt1'); await p.click('[data-lggo]'); await p.waitForTimeout(2500);
      ok(net.writes.some(w => /Simning/.test(w)) && await p.evaluate(() => S.log.length) === 1, n + ': det man gjort följer med till kontot'); ok(await ruta(p).count() === 0, n + ': rutan är borta med konto');
      ok(!errs.length, n + ': inga JS-fel ' + errs.join('|')); await ctx.close() }
  }
  { const { page: p, ctx } = await open({ settings: BASE }); ok(await ruta(p).count() === 0, 'inloggad: ingen ruta'); await ctx.close() }
  { const { page: p, ctx } = await open({ login: false, local: { settings: BASE, days: {}, log: LOG, uid: USER.id } }); ok(await ruta(p).count() === 0 && await p.locator('.backupcard').count() === 1, 'utloggad med konto: ingen ruta, kortet om säkerhetskopia finns kvar'); await ctx.close() }
  await browser.close(); srv.close(); const f = out.filter(x => !x[0]); out.forEach(([c, m]) => { if (!c) console.log('FEL', m) }); console.log(`${out.length - f.length} av ${out.length} gröna`); process.exit(f.length ? 1 : 0);
})();
