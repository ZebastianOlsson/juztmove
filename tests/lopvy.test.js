// Tester för visningen av löppass: fartprofil, grupperad segmentlista, sammanfattning och passvyn.
// Kör: python src/build.py && node tests/lopvy.test.js
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');

function serve() {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png' };
  const srv = http.createServer((q, s) => {
    const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html'));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); }
    s.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
  });
  return new Promise(r => srv.listen(0, () => r(srv)));
}

(async () => {
  const srv = await serve(), browser = await chromium.launch(), out = [], ok = (c, m) => out.push([!!c, m]), errs = [];
  const ctx = await browser.newContext({ locale: 'sv-SE', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => { const real = Date.now.bind(Date); let off = 0; Date.now = () => real() + off; window.__adv = ms => { off += ms } });
  await ctx.route(/supabase\.co/, r => r.fulfill({ json: [] }));
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.goto(`http://localhost:${srv.address().port}/`); await page.waitForTimeout(400);

  const unit = await page.evaluate(() => {
    const o = [], ok = (c, m) => o.push([!!c, m]);
    S.settings.v10 = 12; S.settings.comebackUntil = null; S.settings.runPref = 'band'; S.settings.noSteep = false;
    const R = id => RUNS.find(r => r.id === id);
    // Intensitet
    const k = runSegs(R('r-6x3')).map(x => x.kind);
    ok(k[0] === 'easy' && k[1] === 'hard' && k[2] === 'easy' && k[k.length - 1] === 'cool', `intensitet: uppvärmning dämpad, hårt accent, nedvarvning grå (${k.slice(0, 3).join(',')}…${k[k.length - 1]})`);
    // Gruppering
    let g = runGroups(runSegs(R('r-6x3')));
    ok(g.length === 3 && g[1].k === 6 && g[1].segs.length === 11, `6 × 3 min grupperas: ${g.map(x => x.seg ? 1 : x.k + '×').join(' | ')} (sista varvet utan jogg räknas)`);
    const html = runListHTML(runSegs(R('r-6x3')), true);
    ok(/6 × \(3 min 12,0 \/ 1,5 min 8,4\)/.test(html), 'etikett "6 × (3 min 12,0 / 1,5 min 8,4)"');
    ok(/<details class="rgrp">/.test(html) && (html.match(/class="rseg k-/g) || []).length === 2 + 1 + 11, 'gruppen kan fällas ut och innehåller alla 11 delar');
    g = runGroups(runSegs(R('r-10x1')));
    ok(g[1].k === 10 && g[1].segs.length === 20, '10 × (1 min / 1 min)');
    ok(runGroups(runSegs(R('r-pyr'))).every(x => x.seg), 'pyramid: inga upprepningar, en rad per del');
    ok(runGroups(runSegs(R('r-prog'))).every(x => x.seg), 'progressivt: olika farter grupperas inte');
    g = runGroups(runSegs(R('r-backe')));
    ok(g[1].k === 5 && /5 × \(2 min [\d,]+ · 5,5 % \/ 2 min [\d,]+ · 1 %\)/.test(runListHTML(runSegs(R('r-backe')), true)), 'backe: lutningen syns i gruppen när den skiljer sig');
    // Sammanfattning
    const sm = runSummaryHTML(R('r-6x3'), runSegs(R('r-6x3'))).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const km = runSegs(R('r-6x3')).reduce((a, x) => a + x.kmh * x.sec / 3600, 0);
    ok(/41 min totalt/.test(sm) && sm.includes('≈ ' + fmtK(km) + ' km') && /18 min hårt/.test(sm) && /7\/10 ansträngning/.test(sm), `sammanfattning: ${sm.trim()}`);
    // Fartprofil
    const pf = runProfileHTML(runSegs(R('r-6x3')), { band: true });
    ok((pf.match(/<rect class="rp-/g) || []).length === 13 && /rp-hard/.test(pf) && /rp-cool/.test(pf), 'profil: en stapel per del, färg efter intensitet');
    const hs = [...pf.matchAll(/class="rp-(\w+)"[^>]*height="([\d.]+)"/g)].map(m => [m[1], +m[2]]);
    ok(hs.find(x => x[0] === 'hard')[1] > hs.find(x => x[0] === 'easy')[1] && hs.find(x => x[0] === 'easy')[1] > hs.find(x => x[0] === 'cool')[1], 'profil: höjd efter fart (hårt > jogg > nedvarvning)');
    const pb = runProfileHTML(runSegs(R('r-backe')), { band: true });
    ok((pb.match(/% <\/span>|% <\/span>|%<\/span>/g) || []).length >= 2 && /polyline/.test(pb), 'profil: lutningen som linje och siffror där den ändras');
    ok(!/polyline/.test(runProfileHTML(runSegs(R('r-lugn')), { band: false })), 'utomhus: ingen lutning');
    const live = runProfileHTML(runSegs(R('r-6x3')), { live: true, el: 1215, band: true });
    ok(/id="rpMark" style="left:50\.00%"/.test(live) && /id="rpClipR"[^>]*width="500\.0"/.test(live), 'tidslinje: markör och fyllt avklarat vid 50 %');
    return o;
  });
  out.push(...unit);

  // Passvyn
  await page.evaluate(() => { S.settings.v10 = 12; startRun('r-6x3') }); await page.click('[data-runplay]');
  const txt = s => page.textContent(s);
  ok(await page.textContent('[data-runplay]') === 'Paus', 'knappen heter Paus medan passet går');
  ok(/8,4/.test(await txt('.rv-big')) && /1 %/.test(await txt('.rv-inc')) && /Uppvärmning/.test(await txt('.rv-name')), 'stort: fart och nedräkning, mindre: lutning och delnamn');
  ok(/Nästa/.test(await txt('#runNext')) && /12,0/.test(await txt('#runNext')) && /om 10:00/.test(await txt('#runNextIn')), `Nästa: fart, lutning och när ("${(await txt('#runNextIn')).trim()}")`);
  await page.evaluate(() => window.__adv((10 * 60 - 9) * 1000)); await page.waitForTimeout(350);
  let cls = await page.getAttribute('#runNext', 'class');
  ok(/soon/.test(cls) && !/now/.test(cls), 'sista 10 s: Nästa markeras');
  await page.evaluate(() => window.__adv(5000)); await page.waitForTimeout(350);
  cls = await page.getAttribute('#runNext', 'class');
  ok(/now/.test(cls) && /Byt fart nu/.test(await txt('#runNext')) && /byt nu/.test(await txt('#runNextIn')), 'sista 5 s: "Byt fart nu"');
  const mk = await page.evaluate(() => parseFloat(document.getElementById('rpMark').style.left));
  ok(mk > 24 && mk < 25, `tidslinjens markör följer passet (${mk.toFixed(1)} %)`);
  await page.evaluate(() => window.__adv(5000)); await page.waitForTimeout(350);
  ok(/Del 2 av 13/.test(await txt('#sheetBody')) && /12,0/.test(await txt('.rv-big')) && !/soon/.test(await page.getAttribute('#runNext', 'class')), 'ny del: hård fart stort, markeringen nollställd');
  await page.click('[data-adj="0.5"]'); await page.click('[data-adj="0.5"]');
  ok(/13,0/.test(await txt('.rv-big')) && /justerat \+1,0/.test(await txt('.rv-inc')), '+0,5 två gånger: 13,0 km/h, justeringen visas');
  await page.evaluate(() => window.__adv(60000)); await page.waitForTimeout(300);
  const act = await page.evaluate(() => runActual(runState, runR(), Date.now()));
  ok(act[1] && act[1].kmh === 13 && act[1].adj === 1, `faktisk fart loggas per del: ${act.map(a => a.kmh + ' km/h' + (a.adj ? ' (' + a.adj + ')' : '')).join(', ')}`);
  await page.click('[data-runskip]'); await page.waitForTimeout(100);
  ok(await page.isVisible('[data-skipmode="drop"]'), 'Hoppa till nästa: frågar om resten när mycket tid är kvar');
  await page.click('[data-skipmode="drop"]'); await page.waitForTimeout(200);
  ok(/Del 3 av 13/.test(await txt('#sheetBody')), 'hoppar till nästa del');
  // Utforska tidslinjen: ren funktion för position → del och "om X:XX"
  const exp = await page.evaluate(() => {
    const o = [], ok = (c, m) => o.push([!!c, m]);
    S.settings.v10 = 11.5;
    const r = RUNS.find(x => x.id === 'r-10x1'), segs = runSegs(r);            // 8 min uppv., 10 × (1+1), 4 min nedv. = 32 min
    const T = segs[segs.length - 1].to;
    ok(rpSegAt(segs, 0) === 0 && rpSegAt(segs, -0.3) === 0, 'x = 0 och vänster om grafen → första delen');
    ok(rpSegAt(segs, 1) === segs.length - 1 && rpSegAt(segs, 1.4) === segs.length - 1, 'x = 1 och höger om grafen → sista delen');
    ok(rpSegAt(segs, 480 / T) === 1 && rpSegAt(segs, 479.9 / T) === 0, 'kant mellan del 1 och 2 (8:00) → del 2');
    ok(rpSegAt(segs, (14 * 60 + 30) / T) === 7 && segs[7].name === 'Snabbt 4/10', 'mitt i 14:00–15:00 → "Snabbt 4/10"');
    const st = runNew(r, 0); runSkip(st, 0, 'drop');                          // del 1 får längd 0 (hoppad före start)
    const s2 = runSegs(r, st);
    ok(rpSegAt(s2, 0) === 1, 'del med längd 0 hoppas över');
    let inf = rpInfo(segs, 7, 11 * 60 + 11, true);
    ok(inf.name === 'Snabbt 4/10' && inf.speed === '11,5 km/h · 1 %' && inf.time === '14:00–15:00' && inf.len === '1 min', `bubblan: ${inf.name} · ${inf.speed} · ${inf.time} · ${inf.len}`);
    ok(inf.when === 'om 2:49', `"om X:XX" från elapsed 11:11 → ${inf.when}`);
    ok(rpInfo(segs, 7, 11 * 60 + 11.4, true).when === 'om 2:49' && rpInfo(segs, 7, 13 * 60 + 59.5, true).when === 'om 0:01', 'om X:XX avrundas uppåt till hela sekunder');
    ok(rpInfo(segs, 7, 14 * 60 + 20, true).when === 'pågår nu' && rpInfo(segs, 7, 15 * 60, true).when === 'avklarat', 'pågår nu / avklarat');
    ok(inf.chg === '+3,5 km/h', `ändring mot förra delen: ${inf.chg}`);
    ok(rpInfo(segs, 8, 0, true).chg === '−3,5 km/h' && rpInfo(segs, 0, 0, true).chg === 'första delen', 'minskning och första delen');
    const b = RUNS.find(x => x.id === 'r-backe'), bs = runSegs(b);
    ok(/lutning → 5,5 %/.test(rpInfo(bs, 1, 0, true).chg) && /lutning → 1 %/.test(rpInfo(bs, 2, 0, true).chg), `lutningsändring: "${rpInfo(bs, 1, 0, true).chg}"`);
    ok(/\/km/.test(rpInfo(runSegs(RUNS.find(x => x.id === 'r-tempo')), 1, 0, false).speed), 'utomhus: tempo per km');
    // Höjd från lägsta till högsta fart
    const pf = runProfileHTML(runSegs(RUNS.find(x => x.id === 'r-prog')), { band: true });
    const hs = [...pf.matchAll(/data-i="(\d)"[^>]*height="([\d.]+)"/g)].map(m => +m[2]);
    ok(Math.abs(hs[5] - 16) < 0.01 && Math.abs(Math.max(...hs) - 80) < 0.01 && hs[1] - hs[0] > 5, `höjd från lägsta (5,0 → 16 %) till högsta fart (10,5 → 80 %), 0,5 km/h ger ${(hs[1] - hs[0]).toFixed(1)} %`);
    ok((pf.match(/class="rp-lab/g) || []).length === 6, 'en fartetikett per stapel');
    return o;
  });
  out.push(...exp);
  // I passvyn: dra, tryck, släpp – och passet ändras aldrig
  await page.evaluate(() => { runFinish(Date.now()); closeSheet(); S.settings.v10 = 11.5; startRun('r-10x1') });
  await page.click('[data-runplay]'); await page.evaluate(() => window.__adv((11 * 60 + 11) * 1000)); await page.waitForTimeout(350);
  const snap = () => page.evaluate(() => JSON.stringify(runState) + '|' + localStorage.getItem('rs-run') + '|' + !!wakeL + '|' + runRunning(runState));
  const before = await snap(), B = await (await page.$('.rv-line .rp-bars')).boundingBox();
  const at = f => B.x + B.width * f, y = B.y + B.height * 0.7, T = 32 * 60;
  await page.mouse.move(at((14 * 60 + 30) / T), y); await page.mouse.down(); await page.waitForTimeout(100);
  let tip = await page.textContent('#rpTip');
  ok(/Snabbt 4\/10/.test(tip) && /11,5 km\/h · 1 %/.test(tip) && /14:00–15:00 · 1 min/.test(tip) && /om 2:4\d/.test(tip) && /\+3,5 km\/h/.test(tip), `bubbla vid tryck: "${tip.replace(/\s+/g, ' ')}"`);
  ok(await page.$$eval('.rv-line rect.sel', r => r.length === 2 && r.every(x => x.dataset.i === '7')), 'vald stapel markeras (bara den)');
  for (let k = 1; k <= 10; k++) await page.mouse.move(at((14 * 60 + 30 + k * 60) / T), y);
  tip = await page.textContent('#rpTip');
  ok(/Snabbt 9\/10/.test(tip) || /Lugnt/.test(tip), 'markören följer fingret och snäpper till delen');
  await page.mouse.move(at(-0.2), y); ok(/Uppvärmning/.test(await page.textContent('#rpTip')), 'dra utanför vänster kant → första delen');
  await page.mouse.move(at(1.3), y); ok(/Nedvarvning/.test(await page.textContent('#rpTip')), 'dra utanför höger kant → sista delen');
  const tb = await (await page.$('#rpTip')).boundingBox(), vw = page.viewportSize().width;
  ok(tb.x >= 0 && tb.x + tb.width <= vw && tb.y + tb.height <= B.y, 'bubblan ligger inom skärmen och ovanför grafen');
  await page.mouse.up(); await page.waitForTimeout(200);
  ok(await page.isVisible('#rpTip') && !(await page.getAttribute('#rpTip', 'class')).includes('fade'), 'släppt: bubblan ligger kvar');
  await page.waitForTimeout(3600);
  ok(!(await page.$('#rpTip')) && !(await page.$('.rv-line rect.sel')) && !(await page.$('#rpSelM')), 'efter 3 s: bubblan tonas ut och markeringen försvinner');
  await page.mouse.click(at(0.5), y); await page.waitForTimeout(100);
  ok(await page.isVisible('#rpTip'), 'ett tryck utan att dra visar bubblan');
  const pd = await page.evaluate(() => { const el = document.querySelector('.rv-line .rp-bars'), r = el.getBoundingClientRect(); const o = { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', clientX: r.left + r.width * 0.3, clientY: r.top + 10 };
    const d = new PointerEvent('pointerdown', o); el.dispatchEvent(d); el.dispatchEvent(new PointerEvent('pointermove', { ...o, clientX: r.left + r.width * 0.6 })); el.dispatchEvent(new PointerEvent('pointercancel', o));
    return { prevented: d.defaultPrevented, ta: getComputedStyle(el).touchAction } });
  ok(pd.prevented && pd.ta === 'none', 'touch: pointer events med touch-action: none (sidan scrollar inte)');
  ok(await snap() === before, 'inga ändringar i passet (state, localStorage, wake lock, går/pausad) av pointer-händelser');
  ok(await page.textContent('[data-runplay]') === 'Paus', 'passet går fortfarande');
  await page.evaluate(() => window.__adv(3000)); await page.waitForTimeout(300);
  ok(/0:4[0-9]/.test(await page.textContent('#runT')), `timern fortsätter (${await page.textContent('#runT')})`);
  // Pausat pass: samma sak
  await page.click('[data-runplay]'); const b2 = await snap();
  await page.mouse.move(at(0.4), y); await page.mouse.down(); await page.mouse.move(at(0.8), y, { steps: 5 }); await page.mouse.up();
  ok(await snap() === b2 && await page.textContent('[data-runplay]') === 'Fortsätt', 'pausat pass förblir pausat och oförändrat');
  await page.click('[data-runplay]');
  // Liggande
  await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(200);
  const lay = await page.evaluate(() => { const g = e => document.querySelector(e).getBoundingClientRect(); const st = document.querySelector('.sticky').getBoundingClientRect();
    return { w: g('.rv-line').width, big: parseFloat(getComputedStyle(document.querySelector('.rv-big')).fontSize), lineBottom: g('.rv-line').bottom, sticky: st.top, timeRight: g('#runT').right, mainRight: g('.runmain').right } });
  ok(lay.w > 780, `liggande: tidslinjen i full bredd (${Math.round(lay.w)} px)`);
  ok(lay.lineBottom <= lay.sticky + 1, 'liggande: tidslinjen syns ovanför knapparna');
  ok(lay.timeRight <= lay.mainRight, 'liggande: nedräkningen ryms i kortet');
  ok(lay.big >= 80, `liggande: stora siffror (${lay.big} px)`);
  const LB = await (await page.$('.rv-line .rp-bars')).boundingBox();
  await page.mouse.click(LB.x + LB.width * 0.98, LB.y + LB.height * 0.7); await page.waitForTimeout(100);
  const lt = await (await page.$('#rpTip')).boundingBox();
  ok(/Nedvarvning/.test(await page.textContent('#rpTip')) && lt.x + lt.width <= 844 && lt.y >= 0, 'liggande: bubblan vid högerkanten hålls inom skärmen');
  ok(await page.evaluate(() => [...document.querySelectorAll('.rv-line .rp-lab')].some(l => !l.hidden)), 'liggande: fartetiketter där det får plats');
  // Översikten på Idag
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { runFinish(Date.now()); closeSheet(); S.days[today()] = { ...(S.days[today()] || {}), plan: 'r', moves: [] }; render() }); await page.waitForTimeout(200);
  await page.click('#view .rundel summary'); ok(await page.isVisible('#view .rover .rprof') && await page.isVisible('#view .rover .rsum') && await page.isVisible('#view .rover .rlist'), 'översikt på Idag: profil, sammanfattning och lista');
  for (const tb of ['vecka', 'framsteg', 'jag', 'idag']) { await page.click(`.tab[data-tab="${tb}"]`); await page.waitForTimeout(100); ok(!/kunde inte visas/.test(await page.textContent('#view')), 'flik ' + tb) }

  let fail = 0;
  for (const [c, m] of out) { console.log((c ? 'OK  ' : 'FEL ') + m); if (!c) fail++ }
  if (errs.length) { fail++; console.log('JS-fel: ' + errs.join(' | ')) }
  await browser.close(); srv.close();
  console.log(fail ? `${fail} FEL` : `ALLA OK (${out.length} kontroller)`);
  process.exit(fail ? 1 : 0);
})();
