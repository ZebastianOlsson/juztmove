// Tester för Mina övningar: genomgång av namnen i det egna programmet, eget val av figur och sökning på två språk. Programmet är påhittat.
// Kör: python src/build.py && node tests/minaovningar.test.js   (SKARM=mapp sparar skärmbilder)
const { chromium } = require('playwright');
const { serve, makeOpen } = require('./ai-harness.js');
const BASE = { onb: { preset: true }, strength: 3, cardio: 1, stepGoal: 8000, moveGoal: 6, theme: 'auto', sound: false, mode: 'program', level: 2, equip: 'gym', minutes: 45, aiOffer: 'nej', goals: ['styrka'], goal: 'styrka', vardag: 'av', backupAt: Date.now() };
const x = n => [n, '', '3 × 10', 'straight', '', '90 s', '', 0, 3, ['10', '10', '10']];
const LIB = { v: 1, programs: [{ k: 'DP', n: 'Testprogram' }], workouts: [1, 2, 3].map(d => ({ i: 'd' + d, p: 'DP', s: 1, wk: 1, d, t: 'Test', g: ['Armar'], x: [x('Seated Hammer Curl'), x('Hittepåövning'), x('Side Bend / Dumbbell Arnold Press'), x('Bänkpress')] })) };
const out = [], ok = (c, m) => out.push([!!c, m]);
(async () => {
  const srv = await serve(), browser = await chromium.launch(), open = makeOpen(browser, `http://localhost:${srv.address().port}/`);
  for (const scheme of ['light', 'dark']) {
    const { page: p, errs, net } = await open({ scheme, settings: BASE, lib: LIB });
    const bild = async n => { if (process.env.SKARM) await p.screenshot({ path: `${process.env.SKARM}/${n}-${scheme}.png` }) };
    const hel = async n => { ok(!/undefined|NaN|null/.test(await p.textContent('body')) || !/undefined|NaN/.test(await p.evaluate(() => document.querySelector('#sheetBody').innerText + document.querySelector('#view').innerText)), n + ': inga trasiga texter'); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('#sheet').scrollWidth <= innerWidth), n + ': ingen sidscroll') };
    await p.evaluate(() => { go('bibliotek'); passTab = 'ex'; render() }); await bild('ovningar'); await hel('övningar');
    await p.click('[data-mina]'); await p.waitForTimeout(200); await bild('mina'); await hel('mina');
    const rader = () => p.$$eval('#sheet [data-figval]', A => A.map(a => a.dataset.figval));
    ok((await rader()).join() === 'Hittepåövning,Dumbbell Arnold Press,Seated Hammer Curl,Side Bend', 'egna namn listas, de utan figur först, supersets delas: ' + await rader());
    await p.click('[data-figval="Hittepåövning"]'); await p.waitForTimeout(150); await hel('välj'); await p.fill('#figQ', 'hammer curl'); await p.waitForTimeout(100); await bild('valj');
    ok(await p.getAttribute('#figList [data-figpick]', 'data-figpick') === 'Hammercurl', 'engelsk sökning ger rätt övning först');
    await p.click('#figList [data-figpick="Hammercurl"]'); await p.waitForTimeout(200);
    ok(await p.evaluate(() => S.settings.exFig['Hittepåövning'] === 'Hammercurl' && sheetCtx.t === 'mina'), 'valet sparas och listan visas igen'); ok(/Du valde: Hammercurl/.test(await p.textContent('#sheet')), 'valet syns i listan');
    await p.waitForTimeout(1100); ok(net.writes.some(w => w.includes('exFig')), 'valet synkas');
    await p.click('[data-figval="Hittepåövning"]'); await p.click('[data-figauto]'); ok(await p.evaluate(() => !('Hittepåövning' in S.settings.exFig)), 'appens val går att få tillbaka');
    await p.evaluate(() => closeSheet());
    // Från ett pågående pass: ifyllda vikter ligger kvar och man kommer tillbaka till passet
    await p.evaluate(() => { showWorkout('d1'); document.querySelector('[data-start]').click() }); await p.waitForTimeout(300);
    ok(await p.evaluate(() => !!active && sheetCtx.t === 'active'), 'passet startar'); await p.fill('[data-kg="0:0"]', '12,5');
    await p.click('.ex >> nth=1 >> .exmer summary'); await bild('pass'); await p.click('[data-figval="Hittepåövning"]'); await p.waitForTimeout(150); await p.click('[data-figpick=""]'); await p.waitForTimeout(250);
    ok(await p.evaluate(() => sheetCtx.t === 'active' && !!document.querySelector('.sticky')) && await p.inputValue('[data-kg="0:0"]') === '12,5', 'tillbaka i passet med vikten kvar');
    ok(!errs.length, 'inga JS-fel ' + errs.join('|'));
  }
  await browser.close(); srv.close();
  const fel = out.filter(r => !r[0]); fel.forEach(r => console.log('FEL ' + r[1])); console.log(`${out.length - fel.length} av ${out.length} godkända`); process.exit(fel.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
