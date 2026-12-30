// Det en helt ny användare möter: tomma sidor utan nollor, dagar före starten och hjälp med första vikten. All data är påhittad.
// Kör: python src/build.py && node tests/nystart.test.js
const { chromium } = require('playwright');
const { serve, makeOpen } = require('./ai-harness.js');
const out = [], ok = (c, m) => out.push([!!c, m]);
(async () => {
  const srv = await serve(), browser = await chromium.launch(), open = makeOpen(browser, `http://localhost:${srv.address().port}/`);
  const d = new Date(), at = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const B = { onb: { at }, strength: 2, cardio: 1, stepGoal: 8000, moveGoal: 6, theme: 'auto', sound: false, mode: 'gen', level: 1, equip: 'gym', minutes: 45, goals: ['balans'], goal: 'balans', vardag: 'lite', vardagVald: 1, runLevel: '5k', runPref: 'auto', issues: [] };
  const logg = [{ ts: 1, date: '2026-01-05', type: 'styrka', title: 'Test', min: 40, vol: 100, ex: [{ n: 'Benpress', sets: [['20', '10', 1]] }] }];
  await Promise.all([['ny', []], ['van', logg]].map(async ([n, log]) => {
    const { page: p, errs } = await open({ settings: B, log }), ny = n === 'ny';
    const R = await p.evaluate(() => { const t = () => document.querySelector('#view').innerText, ut = {}; go('framsteg'); ut.fram = t();
      ut.fore = foreStart(dkey(addDays(new Date(), -1)));
      showMobility(mobRoutines()[0].id); ut.ord = document.querySelector('#sheet h1').className; closeSheet();
      startWorkout(genCurrent().i); ut.vikt = !!document.querySelector('[data-forstavikt]'); return ut });
    ok(/Milstolpar/.test(R.fram) && /Den här veckan/.test(R.fram) !== ny, n + ': Framsteg visar siffror först när något är gjort');
    ok(R.fore === ny, n + ': dagen före starten ' + R.fore);
    ok(R.vikt === ny, n + ': råd om första vikten ' + R.vikt);
    ok(R.ord === 'h1sm', n + ': rutinens namn ryms på en rad');
    ok(!errs.length, n + ': inga JS-fel ' + errs.join('|')) }));
  await browser.close(); srv.close();
  const fel = out.filter(r => !r[0]); fel.forEach(r => console.log('FEL ' + r[1])); console.log(`${out.length - fel.length} av ${out.length} godkända`); process.exit(fel.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
