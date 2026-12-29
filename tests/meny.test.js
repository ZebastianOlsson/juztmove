// Tester för menyn längst ner: sex knappar, rubrik som matchar knappen och det viktigaste överst. All data är påhittad.
// Kör: python src/build.py && node tests/meny.test.js   (SKARM=mapp sparar skärmbilder)
const { chromium } = require('playwright');
const { serve, makeOpen } = require('./ai-harness.js');
const BASE = { onb: { preset: true }, strength: 3, cardio: 2, stepGoal: 8000, moveGoal: 6, theme: 'auto', sound: false, mode: 'gen', level: 2, equip: 'gym', minutes: 45, aiOffer: 'nej', goals: ['styrka'], goal: 'styrka', vardag: 'lite', vardagVald: 1, runLevel: '10k', runPref: 'band', v10: 12, runGoal: 'fart', issues: [] };
const out = [], ok = (c, m) => out.push([!!c, m]);
const FLIK = [['idag', 'Idag', 'Today'], ['kost', 'Kost', 'Food'], ['vecka', 'Plan', 'Plan'], ['pt', 'PT', 'PT'], ['framsteg', 'Framsteg', 'Progress'], ['jag', 'Inställningar', 'Settings']];
(async () => {
  const srv = await serve(), browser = await chromium.launch(), open = makeOpen(browser, `http://localhost:${srv.address().port}/`);
  await Promise.all([['sv', 'light'], ['sv', 'dark'], ['en', 'light']].map(async ([lang, scheme]) => {
    const n = lang + ' ' + scheme, { page: p, errs } = await open({ settings: { ...BASE, lang }, scheme, locale: lang === 'en' ? 'en-GB' : 'sv-SE', local: null });
    await p.evaluate(l => { if (l === 'en' && !EN) { localStorage.setItem('rs-lang', 'en'); location.reload() } }, lang); await p.waitForTimeout(700);
    ok(await p.locator('.tab').count() === 6, n + ': sex knappar');
    await p.evaluate(() => { day().plan = 'r'; vanaSet('protein', true); go('idag') });
    for (const [k, sv, en] of FLIK) { const namn = lang === 'en' ? en : sv;
      await p.click(`.tab[data-tab="${k}"]`); await p.waitForTimeout(150);
      const R = await p.evaluate(() => ({ h: document.querySelector('#view h1').textContent, t: document.querySelector('.tab[aria-current="page"]').textContent.trim(), d: (document.querySelector('#view .dayline') || {}).textContent, b: document.documentElement.scrollWidth <= innerWidth }));
      ok(R.h === namn && R.t === namn, `${n}: rubriken är samma som knappen (${R.h}, ${R.t})`); ok((R.d || '').length > 10, `${n}: ${namn} har en förklarande rad`); ok(R.b, `${n}: ${namn} ryms på bredden`);
      if (process.env.SKARM) await p.screenshot({ path: `${process.env.SKARM}/${lang}-${scheme}-${k}.png` }) }
    await p.click('.tab[data-tab="idag"]');
    ok(await p.evaluate(() => { const b = document.querySelector('.hero [data-runstart]').getBoundingClientRect(), m = document.querySelector('.tabs .in').getBoundingClientRect(); return b.bottom <= m.top }), n + ': Starta passet syns utan att scrolla');
    await p.click('.tab[data-tab="kost"]'); await p.click('[data-kostvanor] [data-vana]'); await p.waitForTimeout(100);
    ok(await p.evaluate(() => vanaGjord('protein', today()) && document.querySelector('[data-kostvanor] [data-vana]').getAttribute('aria-pressed') === 'true'), n + ': kostvanan bockas av på Kost');
    await p.evaluate(() => go('idag')); ok(await p.getAttribute('[data-vanor] [data-vana]', 'aria-pressed') === 'true', n + ': och syns som klar på Idag');
    for (const w of [375, 320]) { await p.setViewportSize({ width: w, height: 700 }); ok(await p.evaluate(() => [...document.querySelectorAll('.tab')].every(t => { const r = document.createRange(); r.selectNodeContents(t); const a = r.getBoundingClientRect(), b = t.getBoundingClientRect(); return a.left >= b.left && a.right <= b.right })), `${n}: knapparna ryms på ${w} px`) }
    ok(!errs.length, n + ': inga JS-fel ' + errs.join('|')) }));
  await browser.close(); srv.close();
  const fel = out.filter(r => !r[0]); fel.forEach(r => console.log('FEL ' + r[1])); console.log(`${out.length - fel.length} av ${out.length} godkända`); process.exit(fel.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
