// Tester för Nytt i appen under Inställningar: listan med uppdateringar, datum, äldre bakom en knapp, båda språken.
// Kör: python src/build.py && node tests/nytt.test.js   (SKARM=mapp sparar skärmbilder)
const { chromium } = require('playwright');
const { serve, makeOpen } = require('./ai-harness.js');
const BASE = { onb: { preset: true }, strength: 3, cardio: 2, stepGoal: 8000, moveGoal: 6, sound: false, mode: 'gen', level: 2, equip: 'gym', minutes: 45, aiOffer: 'nej', goals: ['styrka'], goal: 'styrka', vardag: 'lite', vardagVald: 1, runLevel: '10k', runPref: 'band', issues: [] };
const out = [], ok = (c, m) => out.push([!!c, m]);
(async () => {
  const srv = await serve(), browser = await chromium.launch(), open = makeOpen(browser, `http://localhost:${srv.address().port}/`);
  for (const [lang, scheme, halsaPa] of [['sv', 'light', true], ['sv', 'dark'], ['en', 'light']]) {
    const n = lang + ' ' + scheme, { ctx, page: p, errs } = await open({ settings: { ...BASE, lang, halsaPa }, scheme });
    await p.waitForTimeout(500); await p.evaluate(() => go('jag'));
    const D = p.locator('#view details[data-sec="nytt"]'), rader = () => D.locator('.nytt li').evaluateAll(L => L.filter(x => x.checkVisibility()).length);
    ok(await D.count() === 1 && await rader() === 0, `${n}: delen finns och är hopfälld`);
    await D.locator('summary').first().click(); await p.waitForTimeout(100);
    const N = await p.evaluate(() => ({ d: NYTT.map(x => x[0]), alla: NYTT.flatMap(x => x[1]).length - 2 * !halsaPa(), nya: NYTT.slice(0, NYTT_VISA).flatMap(x => x[1]).length - !halsaPa(), txt: NYTT.map(x => nyttDatum(x[0])).join() }));
    ok(N.d.every((k, i) => /^\d{4}-\d\d(-\d\d)?$/.test(k) && (!i || k < N.d[i - 1])), `${n}: nyast först, varje datum en gång`);
    ok(!/Invalid/.test(N.txt), `${n}: datumen går att läsa ${N.txt}`);
    ok(await rader() === N.nya, `${n}: bara de senaste syns från början`);
    if (process.env.SKARM) await D.screenshot({ path: `${process.env.SKARM}/nytt-${lang}-${scheme}.png` });
    await D.locator('[data-nyttmer]>summary').click(); await p.waitForTimeout(100);
    ok(await rader() === N.alla, `${n}: alla ${N.alla} syns efter Visa äldre`);
    if (process.env.SKARM) await D.screenshot({ path: `${process.env.SKARM}/nytt-alla-${lang}-${scheme}.png` });
    const t = await D.innerText(); ok(/Min hälsa|My health/.test(t) === !!halsaPa, `${n}: Min hälsa nämns bara när kontot har den`); ok(lang === 'sv' ? /Nytt i appen/.test(t) : /What’s new/.test(t) && !/[åäö]/i.test(t), `${n}: rätt språk`);
    await p.setViewportSize({ width: 320, height: 700 }); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${n}: ryms på 320 px`);
    ok(!errs.length, `${n}: inga JS-fel ${errs.join('|')}`); await ctx.close();
  }
  await browser.close(); srv.close();
  const fel = out.filter(r => !r[0]); fel.forEach(r => console.log('FEL ' + r[1])); console.log(`${out.length - fel.length} av ${out.length} godkända`); process.exit(fel.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
