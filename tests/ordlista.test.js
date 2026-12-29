// Ordförklaringar: tryck på ett understruket träningsord visar en kort text, på svenska och engelska.
// Kör: python src/build.py && node tests/ordlista.test.js   (SKARM=mapp sparar skärmbilder, VISA=1 listar träffar i texterna)
const { chromium } = require('playwright');
const { serve, makeOpen } = require('./ai-harness.js');
const S0 = { onb: { preset: true }, strength: 3, cardio: 2, stepGoal: 8000, moveGoal: 6, theme: 'auto', sound: false, mode: 'gen', level: 3, equip: 'gym', minutes: 45, aiOffer: 'nej', goals: ['muskler'], goal: 'muskler', vardag: 'lite', vardagVald: 1, runLevel: '10k', backupAt: Date.now() };
const out = [], ok = (c, m) => out.push([!!c, m]);
(async () => {
  const srv = await serve(), browser = await chromium.launch(), open = makeOpen(browser, `http://localhost:${srv.address().port}/`);
  const bild = async (p, n) => { if (process.env.SKARM) await p.screenshot({ path: `${process.env.SKARM}/${n}.png` }) };
  const ruta = p => p.evaluate(() => { const R = document.querySelector('#ordRuta'), b = R.getBoundingClientRect(); return { syns: !R.hidden, t: R.textContent, inne: b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight } });
  const starta = p => p.evaluate(() => { setPlan(today(), 's'); go('idag'); startWorkout(genCurrent().i);
    const r = (n, k, sch, tempo, note) => [n, '', '', sch, tempo || null, '60 s', note || '', 0, 3, [k, k, k]];
    active.w = { ...activeW(), x: [r('Bänkpress', '8', 'straight'), r('Pull-ups / Inverterad rodd under bord eller stång', '6/6', 'superset', '4:2:1:2'), r('Hantelcurl', '10+10', 'drop', '', 'RPE 8, rest-pause on last set <b>x</b>'), r('Latsdrag', '10', 'fst7'), r('Benpress', '10', 'failure'), r('Sidolyft med hantlar / Skivstångscurl / Planka', '8/8/8', 'giant'), r('Benspark', '12', 'okänt')] };
    active.sets = active.w.x.map(() => [0, 1, 2].map(() => ['', '', false])); active.pre = active.sets.map(s => s.map(() => false)); active.preKg = active.sets.map(s => s.map(() => null)); active.spreOn = {}; active.spreKg = {}; rerenderActiveKeep() });
  await Promise.all([['sv', 'dark'], ['sv', 'light'], ['en', 'light']].map(async ([lang, scheme]) => {
    const { page: p, errs, ctx } = await open({ scheme, settings: { ...S0, lang } }), T = `${lang} ${scheme}: `, en = lang === 'en';
    p.setDefaultTimeout(5000); await starta(p); await p.waitForTimeout(200);
    const fore = await p.evaluate(() => JSON.stringify(active.sets));
    await p.tap('#sheetBody [data-ord="superset"]'); let r = await ruta(p);
    ok(r.syns && r.inne && (en ? /Two exercises back to back/ : /Två övningar direkt efter varandra/).test(r.t), T + 'superset förklaras ' + JSON.stringify(r)); await bild(p, `superset-${lang}-${scheme}`);
    await p.tap('#sheetBody [data-ord="superset"]'); ok(!(await ruta(p)).syns, T + 'andra trycket stänger');
    for (const k of ['drop', 'fst7', 'failure', 'giant', 'tempo', 'sr', 'srSup', 'srDrop', 'rpe', 'restpause']) {
      await p.locator(`#sheetBody [data-ord="${k}"]`).first().scrollIntoViewIfNeeded(); await p.waitForTimeout(60); await p.locator(`#sheetBody [data-ord="${k}"]`).first().tap(); r = await ruta(p); ok(r.syns && r.inne && r.t.length > 30, T + k + ' ' + r.t.slice(0, 40)) }
    await p.locator('#sheetBody .ex h1, #sheetBody h1').first().evaluate(e => e.click()); ok(!(await ruta(p)).syns, T + 'tryck utanför stänger');
    ok(await p.evaluate(() => /<b>x<\/b>/.test(document.querySelector('#sheetBody').textContent) && ![...document.querySelectorAll('#sheetBody .note b')].length), T + 'anteckningen är escapad');
    ok(await p.evaluate(() => { const e = document.querySelectorAll('#sheetBody .ex')[6]; return !e.querySelector('[data-ord="okänt"]') && /okänt/.test(e.textContent) }), T + 'okänt upplägg visas utan knapp');
    await p.locator('#sheetBody [data-ord="tempo"]').first().tap(); await p.evaluate(() => { document.querySelector('#sheet').scrollTop += 300 }); await p.waitForTimeout(80); ok(!(await ruta(p)).syns, T + 'rullning stänger');
    await p.evaluate(() => { document.querySelector('#sheetBody [data-ord="superset"]').click(); rerenderActiveKeep() }); ok(!(await ruta(p)).syns, T + 'omritning stänger');
    ok(await p.evaluate(() => JSON.stringify(active.sets)) === fore, T + 'inget i passet ändras');
    // Ingen ordknapp ligger inuti en annan knapp eller summary, på någon sida
    const inuti = async n => ok(await p.evaluate(() => ![...document.querySelectorAll('[data-ord]')].some(b => b.parentElement.closest('button,summary,a,label'))), T + 'inga knappar i knappar: ' + n);
    await inuti('pågående pass'); await p.evaluate(() => { active = null; closeSheet(); showWorkout(genCurrent().i) }); await inuti('passet'); await bild(p, `pass-${lang}-${scheme}`);
    await p.evaluate(() => { closeSheet(); go('idag') }); await inuti('Idag styrka'); await bild(p, `idag-${lang}-${scheme}`);
    await p.evaluate(() => { setPlan(today(), 'r'); go('idag') }); await inuti('Idag löpning');
    await p.locator('#view .rundel summary').click();
    for (const k of ['kmfart', 'anstrang']) { await p.locator(`#view [data-ord="${k}"]`).first().tap(); r = await ruta(p); ok(r.syns && r.inne, T + 'löpning ' + r.t.slice(0, 40)) }
    await bild(p, `lop-${lang}-${scheme}`);
    ok(await p.evaluate(() => !!document.querySelector('#view .pill.ord')), T + 'löppassets typ går att trycka på');
    ok(await p.evaluate(() => RUNS.concat(RUNS_5K, RUNS_NYB).every(r => ORD[ORD_LOP[passTypeLabel(r)]])), T + 'alla typer av löppass har en förklaring');
    ok(await p.evaluate(() => Object.keys(SCHEME_SV).every(k => ORD[k])), T + 'alla upplägg har en förklaring');
    ok(await p.evaluate(() => ordTxt('Supersets, sedan superset')) === await p.evaluate(() => ordKnapp('superset', 'Supersets') + ', sedan superset'), T + 'varje ord blir tryckbart en gång');
    ok(await p.evaluate(() => ![...'planksteg scorecard superseta'.split(' ')].some(x => /data-ord/.test(ordTxt(x)))), T + 'bara hela ord');
    await p.evaluate(() => showExercise('Pull-ups')); await p.locator('#sheetBody [data-ord="over"]').tap(); ok((await ruta(p)).syns, T + 'övningssidan'); await bild(p, `ovning-${lang}-${scheme}`);
    if (en) ok(await p.evaluate(() => !Object.values(ORD).some(o => /[åäö]/i.test(tx(o[0]) + o[1]))), T + 'alla förklaringar finns på engelska');
    if (process.env.VISA) console.log(await p.evaluate(() => Object.keys(EN ? HOWTO_EN : HOWTO).map(n => [n, (ordTxt(howTo(n)).match(/data-ord="\w+"[^>]*>[^<]+/g) || []).map(x => x.replace(/data-ord="(\w+)"[^>]*>/, '$1:')).join(', ')]).filter(x => x[1]).map(x => x.join(' → ')).join('\n')));
    ok(!errs.length, T + 'inga JS-fel ' + errs.join('; ')); await ctx.close();
  }));
  await browser.close(); srv.close(); out.forEach(([c, m]) => console.log(c ? 'ok  ' : 'FEL ', m)); const f = out.filter(x => !x[0]).length; console.log(`${out.length - f}/${out.length}`); process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
