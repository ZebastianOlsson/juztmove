// Under passet: byten föreslår den mest lika övningen, statiska övningar mäts i sekunder, ett set till på varje övning. All data är påhittad.
// Kör: python src/build.py && node tests/passfel.test.js   (SKARM=mapp sparar skärmbilder)
const { chromium } = require('playwright');
const { serve, makeOpen } = require('./ai-harness.js');
const SET = { onb: { preset: true }, strength: 3, cardio: 2, stepGoal: 8000, moveGoal: 6, theme: 'dark', sound: false, mode: 'gen', level: 2, equip: 'gym', minutes: 60, aiOffer: 'nej', goals: ['kondition'], goal: 'kondition', vardag: 'lite', runLevel: '10k', runPref: 'band', v10: 12, issues: [], runStyle: 'intervaller', runGoalNej: 1 };
const out = [], ok = (c, m) => out.push([!!c, m]);
(async () => {
  const srv = await serve(), browser = await chromium.launch(), open = makeOpen(browser, `http://localhost:${srv.address().port}/`);
  const { page: p, errs } = await open({ settings: SET });
  const R = await p.evaluate(() => {
    const out = [], ok = (c, m) => out.push([!!c, m]), N = new Set(EXDB.map(e => e.n));
    EXDB.forEach(e => { const L = String(SWAP_LIKA[e.n] || '').split('|'); ok(L.length > 1, `minst två byten: ${e.n}`); L.forEach(n => ok(N.has(n) && n !== e.n, `bytet finns: ${e.n} → ${n}`)); ok(new Set(L).size === L.length, `inga dubbletter: ${e.n}`) });
    ok(Object.keys(SWAP_LIKA).every(n => N.has(n)), 'inga lösa namn i listan');
    const P = n => EXDB.find(e => e.n === n).p;
    ['gym', 'hantlar', 'kropp'].forEach(q => { S.settings.equip = q; EXDB.filter(equipOk).forEach(e => { const n = subFor(e.n, new Set([e.n])); if (P(e.n) !== 'stretch' && P(e.n) !== 'stepdown' && P(e.n) !== 'iso') ok(!n || P(n) !== 'stretch', `${q}: stretch ersätter inte ${e.n}, fick ${n}`); ok(!n || equipOk(EXDB.find(x => x.n === n)), `${q}: rätt utrustning ${e.n} → ${n}`) }) });
    S.settings.equip = 'gym';
    ok(/rodd/i.test(subFor('Skivstångsrodd', new Set())) && /rodd/i.test(subFor('Barbell Row', new Set())), 'rodd byts mot rodd, även med engelskt namn');
    ok(!subList('Barbell Bench Press', new Set(), {}).includes('Bänkpress'), 'samma övning på svenska föreslås inte som byte');
    ok(subFor('Dead bug', new Set(['Bird dog'])) === 'Hollow hold', 'det som redan är i passet hoppas över');
    /* Tid och reps */
    const rad = (n, r, sw) => tidRad([n, '', '3 × ' + r + '; sista setet tungt', 'straight', '', '', '', 0, 3, [r, r, r], sw ? { sw } : null]);
    ok(rad('Hollow hold', '20', [['Dead bug', 'Hollow hold']])[9][0] === '30 s', 'reps blir sekunder'); ok(rad('Crunch', '45 s', [['Planka', 'Crunch']])[9][0] === '12', 'sekunder blir reps');
    ok(rad('Hollow hold', '20', [['Dead bug', 'Hollow hold']])[2] === '3 × 30 s; sista setet tungt', 'texten följer med');
    ok(rad('Plank', '60')[9][0] === '60 s' && rad('Planka', '45 s')[9][0] === '45 s', 'tal på planka är sekunder'); ok(rad('Mountain climbers', '20')[9][0] === '20' && rad("Farmer's walk", '20')[9][0] === '20' && rad('Dead bug', '20')[9][0] === '20', 'rörliga övningar rörs inte');
    ok(rad('Hollow hold / Crunch', '12/10', [['Dead bug', 'Hollow hold']])[9][0] === '30 s/10', 'bara den bytta delen i ett superset'); ok(rad('Hollow hold', 'max', [['Dead bug', 'Hollow hold']])[9][0] === 'max', 'max rörs inte');
    /* Figur */
    ok(exAnimKey('Standing Cable Crunch') === 'standcrunch' && /^Stå med/.test(howTo('Standing Cable Crunch')), 'stående kabelcrunch står'); ok(exAnimKey('Kneeling Cable Crunch') === 'cablecrunch' && exAnimKey('Cable Crunch') === 'cablecrunch' && exAnimKey('Kabelcrunch på knä') === 'cablecrunch', 'på knä är kvar');
    const r = (n, reps, s = 'straight') => [n, '', `${reps.length} × ${reps[0]}`, s, '', '30 s', '', 0, reps.length, reps];
    regW({ i: 'tst', p: 'GEN', t: 'Test', g: ['Bål'], x: [r('Bänkpress', ['8', '8', '8']), r('Dead bug', ['20', '20', '20']), r('Standing Cable Crunch', ['12', '12', '12']), r('Hantelcurl / Triceps pressdown med rep', ['12/10', '12/10'], 'superset'), r('Kabelcurl', ['6+12', '6+12'], 'dropset')] });
    startWorkout('tst'); return out });
  out.push(...R);
  const ex = i => p.locator('#sheetBody .ex').nth(i), bild = async (i, n) => { if (!process.env.SKARM) return; await ex(i).evaluate(e => { const s = document.querySelector('#sheet'); s.scrollTop += e.getBoundingClientRect().top - 60 }); await p.waitForTimeout(2600); await p.screenshot({ path: `${process.env.SKARM}/${n}.png` }) };
  /* Byt Dead bug mot Hollow hold och ångra */
  await ex(1).locator('.exmer summary').click(); await ex(1).locator('[data-once]').click();
  const forst = await p.locator('#swList [data-swpick]').evaluateAll(L => L.map(b => b.dataset.swpick)); ok(forst[0] === 'Bird dog' && forst[1] === 'Hollow hold', 'förslagen för Dead bug: ' + forst.slice(0, 3)); await bild(0, 'x').catch(() => {});
  if (process.env.SKARM) await p.screenshot({ path: process.env.SKARM + '/byt.png' });
  await p.locator('#swList [data-swpick="Hollow hold"]').click();
  ok(/3 × 30 s/.test(await ex(1).textContent()) && await ex(1).locator('.h.wide').textContent() === 'Tid', 'Hollow hold visar tid'); ok(await ex(1).locator('[data-rp]').first().getAttribute('placeholder') === '30 s', 'fältet föreslår 30 s');
  await ex(1).locator('[data-addset]').click(); ok(await ex(1).locator('[data-rp]').count() === 4 && /4 × 30 s/.test(await ex(1).textContent()), 'ett fjärde set'); await bild(1, 'hollow');
  await ex(1).locator('[data-kgon]').click(); ok((await ex(1).locator('.h').allTextContents()).includes('Tid'), 'rubriken är Tid även med vikt');
  await ex(1).locator('[data-unonce]').click(); ok(/4 × 20(?! s)/.test(await ex(1).textContent()), 'ångra ger reps igen, setet är kvar');
  /* Ett set till på alla sorter, med ångra */
  for (const [i, sel] of [[0, '[data-kg]'], [2, '[data-kg]'], [3, '[data-skg]'], [4, '[data-kg]']]) { const a = await ex(i).locator(sel).count(), k = await ex(i).locator('[data-ok]').count(); await ex(i).locator('[data-addset]').click();
    ok(await ex(i).locator('[data-ok]').count() === k + 1 && await ex(i).locator(sel).count() > a, `set tillagt på övning ${i + 1}`); await p.click('.toastbtn'); ok(await ex(i).locator('[data-ok]').count() === k, `ångra tar bort det på övning ${i + 1}`) }
  await bild(2, 'crunch');
  await ex(0).locator('[data-addset]').click(); await ex(0).locator('[data-kg]').nth(3).fill('60'); await ex(0).locator('[data-ok]').nth(3).click(); await p.reload(); await p.waitForTimeout(500);
  ok(await p.evaluate(() => active && active.sets[0].length === 4 && active.sets[0][3][0] === '60'), 'setet finns kvar efter omladdning');
  await p.evaluate(() => { renderActive(); finishWorkout() }); const l = await p.evaluate(() => S.log[S.log.length - 1]); ok(l && l.ex[0].n === 'Bänkpress' && l.ex[0].sets.some(s => s[0] === '60' && s[1] === '8'), 'setet sparas i loggen ' + JSON.stringify(l && l.ex[0]));
  ok(!errs.length, 'inga JS-fel ' + errs.join('|'));
  await browser.close(); srv.close();
  const bad = out.filter(x => !x[0]); bad.forEach(([, m]) => console.log('FEL ' + m)); console.log(`${out.length - bad.length}/${out.length}`); process.exit(bad.length ? 1 : 0);
})().catch(e => { out.filter(x => !x[0]).forEach(x => console.log('FEL ' + x[1])); console.error(e); process.exit(1) });
