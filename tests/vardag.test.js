// Tester för valbar vardagsrörelse: kryssrutorna vid start, nedtonat läge, av, och att sparad data och gamla dagar inte ändras.
// Kör: python src/build.py && node tests/vardag.test.js   (SKARM=mapp sparar skärmbilder)
const { chromium } = require('playwright');
const { serve, makeOpen } = require('./ai-harness.js');
const BASE = { onb: { preset: true }, strength: 3, cardio: 2, stepGoal: 8000, moveGoal: 6, theme: 'auto', sound: false, mode: 'gen', level: 2, equip: 'gym', minutes: 45, aiOffer: 'nej', goals: ['styrka'], goal: 'styrka' };
const out = [], ok = (c, m) => out.push([!!c, m]);

(async () => {
  const srv = await serve(), browser = await chromium.launch(), open = makeOpen(browser, `http://localhost:${srv.address().port}/`);
  const bild = async (page, n) => { if (process.env.SKARM) await page.screenshot({ path: `${process.env.SKARM}/${n}.png` }); };
  const start = async o => { const r = await open(o); const page = r.page; await page.waitForTimeout(900); return { ...r, page }; };
  const nasta = async page => { await page.click('[data-obnext]'); await page.waitForTimeout(60); };
  const rubrik = page => page.textContent('#sheetBody h1');

  // 1. Befintlig användare: inget ändras förrän man väljer
  {
    const { page, errs } = await start({ settings: BASE });
    ok(await page.isVisible('#h-move') && await page.isVisible('#h-golv'), 'utan val: rörelsepauser och golv visas som förut');
    ok(await page.isVisible('#h-vask'), 'frågan om vardagsrörelse visas');
    ok(await page.evaluate(() => S.settings.vardag === undefined && S.settings.moveGoal === 6), 'inget sparas innan man valt');
    await bild(page, 'fraga');
    // Gårdagen: bara promenad. Räknas inte som hel med det gamla läget, och ska inte göra det efter bytet heller.
    await page.evaluate(() => { const y = dkey(addDays(new Date(), -1)); S.days[y] = { steps: 0, walk: true, mob: false, moves: [] } });
    const fore = await page.evaluate(() => JSON.stringify(okCounters()));
    await page.click('[data-vardag="lite"]'); await page.waitForTimeout(150);
    ok(await page.evaluate(() => JSON.stringify(okCounters())) === fore, 'tidigare dagar räknas som förut efter bytet');
    ok(!await page.$('#h-move') && !await page.$('#h-golv') && !await page.$('#h-vask'), 'nedtonat: stora korten och frågan är borta');
    ok(await page.evaluate(() => { const h = document.querySelector('.hero'), v = document.querySelector('[data-vlite]'); return !!h && !!v && !!(h.compareDocumentPosition(v) & 4) }), 'dagens pass ligger före påminnelsen');
    ok(/av 5 pass/.test(await page.textContent('.wkpill')), 'veckan räknas i pass');
    await bild(page, 'lite');
    await page.click('[data-vlite] [data-move]'); await page.waitForTimeout(100);
    ok(await page.evaluate(() => movesToday().length === 1 && !dayFloor(today()).ok), 'en paus loggas, dagen är inte hel än');
    await page.click('[data-vlite] [data-move]'); await page.waitForTimeout(100);
    ok(await page.evaluate(() => dayFloor(today()).ok), 'två pauser gör en lugn dag hel');
    await page.click('[data-vldet] summary'); await page.fill('#stepsIn', '4200'); await page.click('[data-vlite] [data-setsteps]'); await page.waitForTimeout(100);
    ok(await page.evaluate(() => day().steps) === 4200 && await page.isVisible('#stepsIn'), 'steg sparas och fältet ligger kvar öppet');
    for (const t of ['vecka', 'bibliotek', 'framsteg', 'jag']) {
      await page.click(`.tab[data-tab="${t}"]`); await page.waitForTimeout(150);
      ok(!/Sidan kunde inte visas/.test(await page.textContent('#view')), `nedtonat: ${t} ritas`);
      if (t === 'vecka') { ok(/av 5 pass den här veckan/.test(await page.textContent('#view')), 'Vecka leder med passen'); await bild(page, 'vecka') }
    }
    await page.click('details[data-sec="v"] summary'); await bild(page, 'jag');
    await page.click('[data-set="vardag"][data-val="av"]'); await page.waitForTimeout(150);
    ok(!await page.$('[data-setstep="moveGoal"]') && !await page.$('[data-setstep="stepGoal"]'), 'av: mål för pauser och steg döljs');
    await page.click('.tab[data-tab="idag"]'); await page.waitForTimeout(150);
    ok(!await page.$('[data-vlite]') && !await page.$('#h-move'), 'av: ingen vardagsrörelse på Idag');
    await page.evaluate(() => go('jag')); await page.click('[data-set="vardag"][data-val="full"]'); await page.evaluate(() => go('idag')); await page.waitForTimeout(150);
    ok(await page.isVisible('#h-move') && await page.evaluate(() => S.settings.moveGoal === 6 && S.settings.stepGoal === 8000 && movesToday().length === 2 && day().steps === 4200), 'tillbaka till stor del: mål och loggar är kvar');
    ok(!errs.length, 'inga JS-fel ' + errs.join(' | '));
  }
  // 2. Ny användare: styrka och löpning, liten påminnelse
  {
    const { page, errs } = await start({ settings: {} });
    ok(/Träning på ditt sätt/.test(await rubrik(page)), 'introduktionen visas');
    await nasta(page); await nasta(page);
    ok(/Vad är viktigast/.test(await rubrik(page)) && await page.isDisabled('[data-obnext]'), 'kryssrutorna visas, minst en krävs');
    await page.click('[data-ob="delar"][data-val="s"]'); await page.click('[data-ob="delar"][data-val="r"]');
    ok(await page.getAttribute('[data-ob="paminn"][data-val="1"]', 'aria-pressed') === 'true', 'liten påminnelse är förvald');
    await bild(page, 'start');
    const sedda = [];
    for (let i = 0; i < 12; i++) { await nasta(page); const h = await rubrik(page); sedda.push(h); if (/Ditt schema/.test(h)) break; }
    ok(!sedda.some(h => /Hur mycket går du|Hur ser din vardag ut/.test(h)), 'frågorna om steg och vardag hoppas över');
    ok(sedda.some(h => /styrketräning/.test(h)) && sedda.some(h => /löpning/.test(h)), 'frågorna om styrka och löpning ställs');
    await bild(page, 'schema'); await nasta(page); await page.waitForTimeout(200);
    ok(await page.evaluate(() => S.settings.vardag === 'lite' && S.settings.strength > 0 && S.settings.cardio > 0 && !!S.settings.onb && S.settings.stepGoal > 0 && S.settings.moveGoal > 0), 'valen sparas');
    ok(!await page.$('#sheet.open') && await page.isVisible('[data-vlite]') && !await page.$('#h-vask'), 'man landar på Idag i nedtonat läge utan ny fråga');
    ok(!errs.length, 'inga JS-fel ' + errs.join(' | '));
  }
  // 3. Bara styrka, utan påminnelse. Bara vardagsrörelse.
  for (const [val, av] of [['s', 1], ['v', 0]]) {
    const { page, errs } = await start({ settings: {} });
    await nasta(page); await nasta(page); await page.click(`[data-ob="delar"][data-val="${val}"]`);
    if (av) await page.click('[data-ob="paminn"][data-val="0"]');
    const sedda = []; for (let i = 0; i < 12; i++) { await nasta(page); const h = await rubrik(page); sedda.push(h); if (/Ditt schema/.test(h)) break; }
    await nasta(page); await page.waitForTimeout(200);
    const st = await page.evaluate(() => ({ v: S.settings.vardag, s: S.settings.strength, c: S.settings.cardio }));
    if (av) ok(st.v === 'av' && st.s > 0 && st.c === 0 && !sedda.some(h => /löpning|Styrka eller/.test(h)), 'bara styrka: inga löppass, vardagsrörelse av');
    else ok(st.v === 'full' && st.s === 0 && st.c === 0 && await page.isVisible('[data-fmnow]'), 'bara vardagsrörelse: inga pass, första rörelsepausen erbjuds');
    ok(!errs.length, 'inga JS-fel ' + errs.join(' | '));
  }
  // 4. Gör om frågorna: förifyllt, och målen för steg och pauser rörs inte i nedtonat läge
  {
    const { page, errs } = await start({ settings: { ...BASE, vardag: 'lite', vardagVald: 1 } });
    await page.evaluate(() => showOnboarding()); await nasta(page);
    ok(await page.getAttribute('[data-ob="delar"][data-val="s"]', 'aria-pressed') === 'true' && await page.getAttribute('[data-ob="delar"][data-val="v"]', 'aria-pressed') === 'false', 'gör om: nuvarande delar är förifyllda');
    for (let i = 0; i < 12; i++) { await nasta(page); if (/Ditt schema/.test(await rubrik(page))) break; }
    await nasta(page); await page.waitForTimeout(150);
    ok(await page.evaluate(() => S.settings.stepGoal === 8000 && S.settings.moveGoal === 6 && S.settings.strength === 3 && S.settings.cardio === 2), 'gör om: mål och antal pass är kvar');
    ok(!errs.length, 'inga JS-fel ' + errs.join(' | '));
  }
  // 5. Alla dagstyper och mörkt läge
  for (const v of ['lite', 'av']) {
    const { page, errs } = await start({ settings: { ...BASE, vardag: v, vardagVald: 1 }, scheme: 'dark' });
    for (const p of ['s', 'r', 'm', 'v']) {
      await page.evaluate(p => { setPlan(today(), p); go('idag') }, p); await page.waitForTimeout(80);
      const t = await page.textContent('#view');
      ok(!/Sidan kunde inte|undefined|NaN|lång promenad|Dagens golv/.test(t) && await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${v}: dagstyp ${p} ritas rätt`);
      if (v === 'lite' && p === 'm') await bild(page, 'mork');
    }
    for (const o of [-1, 1, 2]) { await page.evaluate(o => { dayOff = o; render() }, o); ok(!/Sidan kunde inte|undefined/.test(await page.textContent('#view')), `${v}: dag ${o} ritas`) }
    ok(!errs.length, 'inga JS-fel ' + errs.join(' | '));
  }
  out.forEach(([c, m]) => console.log((c ? 'OK   ' : 'FEL  ') + m));
  const f = out.filter(x => !x[0]).length; console.log(f ? `${f} fel av ${out.length}` : `Alla ${out.length} klara`);
  await browser.close(); srv.close(); process.exit(f ? 1 : 0);
})().catch(e => { out.forEach(([c, m]) => console.log((c ? 'OK   ' : 'FEL  ') + m)); console.error(e); process.exit(1) });
