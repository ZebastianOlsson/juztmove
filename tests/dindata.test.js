// Tester för Din data: vad som sparas och inte sparas, från Skapa konto och från Inställningar. All data är påhittad.
// Kör: python src/build.py && node tests/dindata.test.js   (SKARM=mapp sparar skärmbilder)
const { chromium } = require('playwright');
const { serve, makeOpen } = require('./ai-harness.js');
const BASE = { onb: { preset: true }, strength: 2, cardio: 1, stepGoal: 8000, moveGoal: 6, sound: false, mode: 'gen', level: 1, equip: 'gym', minutes: 45, goals: ['balans'], goal: 'balans', vardag: 'av', runLevel: '5k' };
const out = [], ok = (c, m) => out.push([!!c, m]);
(async () => {
  const srv = await serve(), browser = await chromium.launch(), open = makeOpen(browser, `http://localhost:${srv.address().port}/`);
  const bild = async (p, n) => { if (process.env.SKARM) { await p.waitForTimeout(250); await p.screenshot({ path: `${process.env.SKARM}/${n}.png` }) } };
  const ryms = async p => { await p.setViewportSize({ width: 320, height: 700 }); const r = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('#sheet').scrollWidth <= innerWidth); await p.setViewportSize({ width: 390, height: 844 }); return r };
  for (const [locale, scheme] of [['sv-SE', 'light'], ['en-GB', 'dark']]) { // Nytt konto
    const en = locale !== 'sv-SE', { page: p, ctx, errs } = await open({ login: false, locale, scheme });
    await p.locator('[data-lgmode="signup"]').first().click(); await p.fill('#lgEmail', 'ny@example.com'); await p.fill('#lgPw', 'hemligt1');
    ok(await p.evaluate(() => !!(document.querySelector('[data-dinkort]').compareDocumentPosition(document.querySelector('[data-lggo]')) & 4)), locale + ': texten står före Skapa konto'); await bild(p, 'skapa-' + locale);
    ok(!await p.locator('.dindata h4').first().isVisible(), locale + ': listan är hopfälld från början'); await p.click('.dindata>summary'); await bild(p, 'dindata-' + locale); const t = await p.innerText('.dindata');
    ok(await p.inputValue('#lgEmail') === 'ny@example.com' && await p.inputValue('#lgPw') === 'hemligt1', locale + ': det ifyllda ligger kvar när listan fälls ut');
    ok((en ? /What is saved[\s\S]*What isn’t saved[\s\S]*Only if you say yes/ : /Det här sparas[\s\S]*Det här sparas inte[\s\S]*Bara om du säger ja/).test(t) && !(en && /[åäö]/i.test(t)) && !/Min hälsa|My health/.test(t), locale + ': sidan är hel och på rätt språk');
    ok(await ryms(p), locale + ': ryms på 320 px');
    await p.click('.dindata [data-kontakt]'); await p.click('[data-kontaktut]'); ok(await p.inputValue('#lgEmail') === 'ny@example.com' && await p.locator('[data-dinkort]').count() === 1, locale + ': tillbaka från Kontakt');
    await p.click('.login [data-lgmode="login"]'); ok(await p.locator('[data-dinkort]').count() === 0, locale + ': visas inte vid Logga in');
    ok(!errs.length, locale + ': inga JS-fel ' + errs.join('|')); await ctx.close() }
  for (const halsaPa of [false, true]) { // Inställningar
    const { page: p, ctx, errs } = await open({ settings: { ...BASE, halsaPa } }); await p.waitForTimeout(400); await p.evaluate(() => jagTill('data')); if (!halsaPa) await bild(p, 'installningar');
    await p.click('#view .dindata>summary'); ok(/Min hälsa/.test(await p.innerText('#view .dindata')) === halsaPa, 'Min hälsa nämns bara när kontot har den');
    await p.evaluate(() => render()); ok(await p.locator('#view .dindata[open]').count() === 1, 'listan är öppen även när sidan ritas om');
    await p.click('#view .dindata [data-kontakt]'); ok(await p.locator('#fbTxt').count() === 1, 'inloggad: Skicka ett meddelande till admin öppnas');
    ok(!errs.length, 'inställningar: inga JS-fel ' + errs.join('|')); await ctx.close() }
  { /* Det sidan lovar: inga platsanrop, AI, krets och statistik av från början */
    const { page: p, ctx } = await open({ settings: BASE }); ok(await p.evaluate(() => !aiOn() && !ptPa() && !ptSparPa() && !statsOn()), 'AI och statistik är av från början');
    const src = require('fs').readFileSync(require('path').join(__dirname, '../src/index.src.html'), 'utf8'); ok(!/navigator\.geolocation|watchPosition/.test(src), 'appen använder inte platsen: ändra Din data om det ändras'); await ctx.close() }
  await browser.close(); srv.close(); const fel = out.filter(r => !r[0]); fel.forEach(r => console.log('FEL ' + r[1])); console.log(`${out.length - fel.length} av ${out.length} godkända`); process.exit(fel.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
