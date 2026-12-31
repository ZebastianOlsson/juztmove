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
    await p.waitForTimeout(500); await p.evaluate(() => jagTill('nytt'));
    const D = p.locator('#view [data-sec="nytt"]'), rader = () => D.locator('.nytt li').evaluateAll(L => L.filter(x => x.checkVisibility()).length);
    ok(await D.count() === 1, `${n}: delen finns på hjälpsidan`);
    const N = await p.evaluate(() => ({ d: NYTT.map(x => x[0]), alla: NYTT.flatMap(x => x[1]).length - 2 * !halsaPa(), nya: NYTT.slice(0, NYTT_VISA).flatMap(x => x[1]).filter(x => typeof x === 'string' || x[1]()).length, txt: NYTT.map(x => nyttDatum(x[0])).join() }));
    ok(N.d.every((k, i) => /^\d{4}-\d\d(-\d\d)?$/.test(k) && (!i || k < N.d[i - 1])), `${n}: nyast först, varje datum en gång`);
    ok(!/Invalid/.test(N.txt), `${n}: datumen går att läsa ${N.txt}`);
    ok(await rader() === N.nya, `${n}: bara de senaste syns från början`);
    if (process.env.SKARM) await D.screenshot({ path: `${process.env.SKARM}/nytt-${lang}-${scheme}.png` });
    await D.locator('[data-nyttmer]>summary').click(); await p.waitForTimeout(100);
    ok(await rader() === N.alla, `${n}: alla ${N.alla} syns efter Visa äldre`);
    if (process.env.SKARM) await D.screenshot({ path: `${process.env.SKARM}/nytt-alla-${lang}-${scheme}.png` });
    const t = await D.innerText(); ok(/Min hälsa|My health/.test(t) === !!halsaPa, `${n}: Min hälsa nämns bara när kontot har den`); ok(lang === 'sv' ? /Nytt i appen/.test(t) : /What’s new/.test(t) && !/[åäö]/i.test(t), `${n}: rätt språk`);
    await p.setViewportSize({ width: 320, height: 700 }); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${n}: ryms på 320 px`);
    /* Versionen: senaste, inget nät, ny version, ny version under ett pass */
    const V = D.locator('[data-verlage]'), sok = async () => { await V.locator('[data-versok]').click(); await p.waitForTimeout(700); return V.innerText() };
    let v = 'x', nät = true; await p.route('**/version.json*', r => nät ? r.fulfill({ json: { v } }) : r.abort());
    v = await p.evaluate(() => VERSION); ok((await V.innerText()).includes(v), `${n}: versionen visas`);
    ok(/senaste versionen|latest version/.test(await sok()), `${n}: säger att man har den senaste`);
    nät = false; ok(/gick inte|Couldn’t/.test(await sok()) && await V.locator('[data-versok]').isEnabled(), `${n}: säger till när det inte går att söka`); nät = true;
    v = 'nyare'; ok(/ny version finns|new version/.test(await sok()) && await V.locator('[data-reload]').isVisible() && await p.locator('.updnote').count() === 0, `${n}: Ladda om vid versionen, inte dubbelt`);
    if (process.env.SKARM) await D.screenshot({ path: `${process.env.SKARM}/ny-version-${lang}-${scheme}.png` });
    await p.evaluate(() => go('idag')); ok(await p.locator('.updnote [data-reload]').isVisible(), `${n}: raden syns på Idag`);
    await p.evaluate(() => { active = { x: 1 }; jagTill('nytt') }); ok(await V.locator('button').count() === 0 && /passet är klart|session is done/.test(await V.innerText()), `${n}: ingen omladdning under ett pass`); await p.evaluate(() => { active = null; newVer = false; verLage = ''; verAt = 0; go('idag') });
    await p.evaluate(() => checkVersion()); ok(await p.locator('.updnote').isVisible(), `${n}: appen hittar den nya versionen själv`);
    await p.evaluate(() => jagTill('nytt')); await Promise.all([p.waitForNavigation(), V.locator('[data-reload]').click()]);
    ok(!errs.length, `${n}: inga JS-fel ${errs.join('|')}`); await ctx.close();
  }
  await browser.close(); srv.close();
  const fel = out.filter(r => !r[0]); fel.forEach(r => console.log('FEL ' + r[1])); console.log(`${out.length - fel.length} av ${out.length} godkända`); process.exit(fel.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
