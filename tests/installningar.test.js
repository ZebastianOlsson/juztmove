// Tester för Inställningar: få knappar på startsidan, varje sida öppnas och går att backa från, och inget val har försvunnit. All data är påhittad.
// Kör: python src/build.py && node tests/installningar.test.js   (SKARM=mapp sparar skärmbilder)
const { chromium } = require('playwright');
const { serve, makeOpen } = require('./ai-harness.js');
const BASE = { onb: { preset: true }, strength: 3, cardio: 2, stepGoal: 8000, moveGoal: 6, theme: 'auto', sound: true, mode: 'gen', level: 2, equip: 'gym', minutes: 45, goals: ['muskler'], goal: 'muskler', vardag: 'full', vardagVald: 1, runLevel: '5k', runPref: 'ute', issues: [], restMode: 'fast' };
/* Alla val som ska gå att nå för ett vanligt konto. */
const VAL = ['strength', 'passLen', 'level', 'equip', 'restMode', 'restFixed', 'autoPrefill', 'kneeFocus', 'cardio', 'runPref', 'runLevel', 'runStyle', 'fiveK', 'coolKmh', 'coolInc', 'comeback', 'mobPref', 'pelvic', 'goalt', 'strMal', 'upplagg', 'runGoal', 'mobMal', 'vardag', 'stepGoal', 'adaptSteps', 'moveGoal', 'weekOk', 'sex', 'heightCm', 'issue', 'ciEvery', 'sound', 'theme', 'ai', 'pt', 'ptSpar', 'stats', 'larNotis'];
const KNAPP = ['[data-uppllista]', '[data-avgrp]', '[data-lang]', '[data-logout]', '[data-libfile]', '[data-export]', '[data-import]', '[data-onb]', '[data-tyck]', '[data-fblista]', '[data-tapcopy]', '[data-evsee]', '.nytt'];
const out = [], ok = (c, m) => out.push([!!c, m]);
(async () => {
  const srv = await serve(), browser = await chromium.launch(), open = makeOpen(browser, `http://localhost:${srv.address().port}/`), SK = process.env.SKARM;
  await Promise.all([['sv', 'light', false], ['sv', 'dark', true], ['en', 'light', true]].map(async ([lang, scheme, halsaPa]) => {
    const n = lang + ' ' + scheme, { ctx, page: p, errs } = await open({ settings: { ...BASE, lang, halsaPa }, scheme });
    await p.waitForTimeout(500); await p.click('.tab[data-tab="jag"]');
    ok(await p.locator('.jagrad').count() === (halsaPa ? 9 : 8), `${n}: ${halsaPa ? 'nio' : 'åtta'} knappar på startsidan`);
    ok(await p.evaluate(() => { const L = [...document.querySelectorAll('.jagrad')]; return L.every(b => b.offsetHeight >= 44) }), `${n}: knapparna är lätta att träffa`);
    if (SK) { await p.setViewportSize({ width: 390, height: 1000 }); await p.screenshot({ path: `${SK}/start-${lang}-${scheme}.png` }) }
    const sidor = await p.evaluate(() => Object.keys(JAG_DEL)), val = new Set(), knapp = new Set();
    for (const k of sidor.filter(k => k !== 'h' || halsaPa)) {
      const R = await p.evaluate(([k, KN]) => { go('jag'); const upp = JAG_UPP[k] || ''; if (upp) document.querySelector(`[data-jagsida="${upp}"]`).click(); document.querySelector(`.jagrad[data-jagsida="${k}"]`).click();
        document.querySelectorAll('#view details').forEach(d => d.open = true); const v = document.querySelector('#view');
        return { sida: jagSida === k, h: v.querySelector('h1').textContent, val: [...v.querySelectorAll('[data-set],[data-setstep],[data-settog],[data-setin]')].map(e => e.dataset.set || e.dataset.setstep || e.dataset.settog || e.dataset.setin), kn: KN.filter(s => v.querySelector(s)), hel: !/undefined|NaN|\[object/.test(v.innerText), txt: v.innerText } }, [k, KNAPP]);
      R.val.forEach(x => val.add(x)); R.kn.forEach(x => knapp.add(x));
      ok(R.sida && R.h && R.hel, `${n}: ${k} öppnas (${R.h})`); if (lang === 'en') ok(!/[åäö]/i.test(R.txt.replace(/Svenska/g, '')), `${n}: ${k} är på engelska ${(R.txt.match(/.*[åäö].*/i) || [''])[0]}`);
      for (const w of [390, 320]) { await p.setViewportSize({ width: w, height: 844 }); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${n}: ${k} ryms på ${w} px`) }
      if (SK) { await p.evaluate(k => { document.querySelectorAll('#view details').forEach(d => d.open = false); setOpen.clear(); jagSida = k; render() }, k); const h = await p.evaluate(() => document.querySelector('#view').scrollHeight + 130); await p.setViewportSize({ width: 390, height: Math.max(844, h) }); await p.waitForTimeout(150); await p.screenshot({ path: `${SK}/${k}-${lang}-${scheme}.png` }) }
      await p.setViewportSize({ width: 390, height: 844 }); await p.click('.top [data-jagsida]');
      ok(await p.evaluate(k => jagSida === (JAG_UPP[k] || ''), k), `${n}: ${k} går att backa från`); }
    ok(VAL.every(v => val.has(v)), `${n}: alla val finns kvar ${VAL.filter(v => !val.has(v)).join()}`);
    ok(KNAPP.every(v => knapp.has(v)), `${n}: alla knappar finns kvar ${KNAPP.filter(v => !knapp.has(v)).join()}`);
    /* Ett val sparas, och sidan och Fler val ligger kvar */
    await p.evaluate(() => { go('idag'); setOpen.clear(); jagTill('s') }); await p.click('[data-sec="smer"]>summary'); await p.click('[data-set="restMode"][data-val="kort"]'); await p.waitForTimeout(150);
    ok(await p.evaluate(() => S.settings.restMode === 'kort' && jagSida === 's' && document.querySelector('[data-sec="smer"]').open), `${n}: valet sparas och sidan ligger kvar`);
    await p.click('.tab[data-tab="idag"]'); await p.click('.tab[data-tab="jag"]'); ok(await p.locator('.jagrad').count() >= 8, `${n}: menyn leder till startsidan`);
    ok(!errs.length, `${n}: inga JS-fel ${errs.join('|')}`); await ctx.close() }));
  await browser.close(); srv.close();
  const fel = out.filter(r => !r[0]); fel.forEach(r => console.log('FEL ' + r[1])); console.log(`${out.length - fel.length} av ${out.length} godkända`); process.exit(fel.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
