// Tester för vikt per hantel: gissning, val per övning, loggning, totalvikt för gamla och nya pass, superset, redigering och Annan träning.
// All data är påhittad. Kör: python src/build.py && node tests/hantlar.test.js   (SKARM=mapp sparar skärmbilder)
const { chromium } = require('playwright');
const { serve, makeOpen } = require('./ai-harness.js');
const S0 = { onb: { preset: true }, strength: 3, cardio: 1, stepGoal: 8000, moveGoal: 6, theme: 'auto', sound: false, mode: 'gen', level: 2, equip: 'gym', minutes: 45, aiOffer: 'nej', goals: ['muskler'], goal: 'muskler', vardag: 'lite', vardagVald: 1, backupAt: Date.now() };
const out = [], ok = (c, m) => out.push([!!c, m]);
const dag = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
(async () => {
  const srv = await serve(), browser = await chromium.launch(), open = makeOpen(browser, `http://localhost:${srv.address().port}/`);
  const bild = async (page, n) => { if (process.env.SKARM) await page.screenshot({ path: `${process.env.SKARM}/${n}.png` }) };
  const gammal = { type: 'styrka', date: dag(1), ts: 1000, title: 'Gammalt pass', min: 40, vol: 700, ex: [{ n: 'Hantelpress på bänk', sets: [['10', '10'], ['10', '10']], t: ['10', '10'] }, { n: 'Bänkpress', sets: [['50', '10']], t: ['10'] }] };
  const starta = page => page.evaluate(() => { setPlan(today(), 's'); go('idag'); document.querySelector('[data-start]').click();
    const r = (n, k) => [n, '', '2 × ' + k, 'straight', null, '90 s', '', 0, 2, [k, k]];
    active.w = { ...activeW(), x: [r('Hantelpress på bänk', '10'), r('Gobletknäböj', '10'), r('Gående utfall', '10'), r('Bänkpress', '10'), r('Sidolyft med hantlar / Skivstångscurl', '10/10'), r('Min egen grej', '10')] };
    active.sets = active.w.x.map(() => [['', '', false], ['', '', false]]); active.pre = active.sets.map(s => s.map(() => false)); active.preKg = active.sets.map(s => s.map(() => null)); active.spreOn = {}; active.spreKg = {}; rerenderActiveKeep() });
  for (const scheme of ['light', 'dark']) {
    const { page, errs, net, ctx } = await open({ scheme, settings: S0, log: [gammal] });
    if (scheme === 'light') {
      const g = await page.evaluate(() => { const o = {}; EXDB.forEach(e => (o[hantGiss(e.n)] = o[hantGiss(e.n)] || []).push(e.n)); return o }); if (process.env.VISA) console.log('2:', g[2].join(', '), '\n1:', g[1].join(', '), '\nh, 0:', await page.evaluate(() => EXDB.filter(e => e.eq.includes('h') && !hantGiss(e.n)).map(e => e.n).join(', ')));
      const e = await page.evaluate(() => ['Dumbbell Bench Press', 'One Arm Dumbbell Row', 'Cable Lateral Raise', 'Barbell Lunge', 'Seated Dumbbell Overhead Press', 'Machine Fly', 'Bänkpress', 'Hammer Curl'].map(hantGiss).join());
      ok(e === '2,1,0,0,2,0,0,2', 'gissningen på fria namn: ' + e);
      ok(await page.evaluate(() => logVol(S.log[0])) === 900 && await page.evaluate(() => S.log[0].vol) === 700, 'gammalt pass: båda hantlarna räknas, sparad siffra orörd');
    }
    await starta(page);
    const v = await page.evaluate(() => [...document.querySelectorAll('.ex')].map(e => ({ h: e.querySelectorAll('.sets .h')[1].textContent, tva: e.querySelectorAll('.tva').length, sel: [...e.querySelectorAll('[data-hant]')].map(s => s.value).join(), ja: !!e.querySelector('[data-hantja]') })));
    ok(JSON.stringify(v.map(x => [x.h, x.tva, x.sel, x.ja])) === JSON.stringify([['Kg per hantel', 2, '2', false], ['Kg', 0, '1', false], ['Kg per hantel', 2, '2', false], ['Kg', 0, '', false], ['Kg', 2, '2', false], ['Kg', 0, '', true]]), scheme + ': rubriker och val ' + JSON.stringify(v));
    ok(/Öka 2 kg per hantel/.test(await page.textContent('.ex')) && /10×10.*\(kg per hantel\)/.test(await page.textContent('.ex')), 'förslag och förra gången säger per hantel');
    await page.fill('[data-kg="0:0"]', '12,5'); await page.fill('[data-kg="2:0"]', '40'); await bild(page, 'aktivt-' + scheme);
    await page.selectOption('[data-hant="Gående utfall"]', '0');
    ok(await page.inputValue('[data-kg="0:0"]') === '12,5' && await page.evaluate(() => !document.querySelectorAll('.ex')[2].querySelector('.tva') && S.settings.hantlar['Gående utfall'] === 0), 'byte till stång sparas, ifyllda vikter finns kvar');
    await page.click('[data-hantja]'); ok(await page.evaluate(() => document.querySelectorAll('.ex')[5].querySelectorAll('.tva').length) === 2, 'egen övning kan sättas till hantlar');
    if (scheme === 'light') { await page.setViewportSize({ width: 320, height: 700 }); await bild(page, 'aktivt-320'); ok(await page.evaluate(() => { const i = document.querySelector('[data-kg="0:0"]'); return i.scrollWidth <= i.clientWidth && document.documentElement.scrollWidth <= 320 }), '320 px: 12,5 får plats'); await page.setViewportSize({ width: 390, height: 844 }) }
    await page.fill('[data-kg="1:0"]', '20'); await page.fill('[data-skg="4:0:0"]', '8'); await page.fill('[data-skg="4:0:1"]', '30');
    await page.evaluate(() => finishWorkout()); await page.waitForTimeout(400);
    const L = await page.evaluate(() => { const l = S.log[S.log.length - 1]; return { ts: l.ts, vol: l.vol, tot: logVol(l), h: l.ex.map(e => e.parts ? e.parts.map(p => p.h).join('/') : e.h).join(), kg: l.ex[0].sets[0][0] } });
    ok(L.kg === '12.5' && L.h === '2,1,0,2/0', 'loggen: vikt per hantel och antal hantlar ' + JSON.stringify(L));
    ok(L.vol === 125 + 200 + 400 + 80 + 300 && L.tot === L.vol + 125 + 80, 'total: två hantlar dubbelt, en hantel och stång enkelt');
    ok(await page.evaluate(() => { setHantlar('Hantelpress på bänk', 1); const a = logVol(S.log[S.log.length - 1]); setHantlar('Hantelpress på bänk', 2); return a }) === L.tot, 'senare byte ändrar inte ett loggat pass');
    await page.evaluate(ts => showStrengthLog(ts), L.ts); await page.waitForTimeout(200); await bild(page, 'logg-' + scheme); ok(/Kg per hantel/.test(await page.textContent('#sheetBody')) && /1\s310 kg totalt/.test(await page.textContent('#sheetBody')), 'läsvyn');
    await page.evaluate(ts => editStrengthLog(ts), L.ts); await page.waitForTimeout(200); await bild(page, 'redigera-' + scheme);
    await page.fill('[data-sekg="0:0"]', '15'); await page.click('[data-sesave]'); await page.waitForTimeout(200);
    ok(await page.evaluate(() => { const l = S.log[S.log.length - 1]; return l.ex[0].h === 2 && l.ex[0].sets[0][0] === '15' && logVol(l) === 1360 }), 'redigering behåller antal hantlar och räknar om');
    await page.evaluate(() => { const l = S.log[S.log.length - 1]; editStrengthLog(l.ts); SE.ex[0].n = 'Bänkpress'; seSave() }); ok(await page.evaluate(() => S.log[S.log.length - 1].ex[0].h) === 0, 'byte av övning i loggen byter också hantlar');
    await page.evaluate(() => { for (const t of ['idag', 'kost', 'vecka', 'bibliotek', 'framsteg', 'jag']) go(t); showExercise('Hantelpress på bänk') }); ok(/kg per hantel/.test(await page.textContent('#sheetBody')), 'övningssidan');
    await page.waitForTimeout(1500); ok(net.writes.some(w => /"hantlar"/.test(w)) && net.writes.some(w => /"h":2/.test(w)), 'val och logg sparas i molnet');
    { const n = await page.evaluate(() => { active = null; const k = today(); oth = { k, act: 'styrka', title: '', custom: '', min: '', kmh: '', inc: '', grp: '', own: null, open: false, ex: [{ n: 'Hantelcurl', sets: [['', '']] }] }; renderOtherLog(); return document.querySelectorAll('.othex .tva').length });
      await page.fill('[data-othkg="0:0"]', '12'); await page.fill('[data-othrp="0:0"]', '10'); await page.selectOption('[data-hant="Hantelcurl"]', '1'); const kvar = await page.inputValue('[data-othkg="0:0"]'); await page.selectOption('[data-hant="Hantelcurl"]', '2');
      const l = await page.evaluate(() => { saveOtherLog(); const l = S.log[S.log.length - 1]; return [l.type, l.ex[0].h, l.vol, logVol(l)].join() }); ok(n === 1 && kvar === '12' && l === 'annat,2,120,240', 'Annan träning: per hantel ' + l) }
    ok(!errs.length, scheme + ': inga JS-fel ' + errs.join('; ')); await ctx.close();
  }
  await browser.close(); srv.close(); out.forEach(([c, m]) => console.log(c ? 'ok  ' : 'FEL ', m)); const f = out.filter(x => !x[0]).length; console.log(`${out.length - f}/${out.length}`); process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
