// Tester för det som kom ur granskningen 31 december: Dagsform i kortet, styrka runt lopp, Prova nästa steg, Större text, Träningsveckor och kalenderfilen. All data är påhittad.
// Kör: python src/build.py && node tests/granskning2.test.js   (SKARM=mapp sparar skärmbilder)
const { chromium } = require('playwright');
const { serve, makeOpen } = require('./ai-harness.js');
const BASE = { onb: { at: '2026-01-01' }, strength: 3, cardio: 2, stepGoal: 8000, moveGoal: 6, sound: false, mode: 'gen', level: 2, equip: 'gym', minutes: 45, aiOffer: 'nej', goals: ['balans'], goal: 'balans', vardag: 'av', runLevel: '10k', runPref: 'ute', issues: [], statistik: false };
const D = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE') };
const LOG = [2, 5, 9, 16, 30].map(n => ({ type: 'styrka', date: D(-n), ts: Date.now() - n * 864e5, title: 'Helkropp A', min: 40, ex: [{ n: 'Bänkpress', sets: [['60', '8']], t: ['8'] }] }));
const out = [], ok = (c, m) => out.push([!!c, m]);
(async () => {
  const srv = await serve(), browser = await chromium.launch(), open = makeOpen(browser, `http://localhost:${srv.address().port}/`);
  const bild = async (p, n) => { if (process.env.SKARM) { await p.waitForTimeout(150); await p.screenshot({ path: `${process.env.SKARM}/${n}.png` }) } };
  const kor = async (lang, f) => { const { page: p, errs } = await open({ settings: { ...BASE, lang }, log: LOG }); p.setDefaultTimeout(6000); await p.setViewportSize({ width: 390, height: 844 }); try { await f(p, lang === 'en') } catch (e) { ok(false, lang + ' ' + e.message.split('\n')[0]) } ok(!errs.length, `${lang}: inga JS-fel ${errs.join('|').slice(0, 300)}`); await p.context().close() };
  const dag = (p, typ, st = {}, d = {}) => p.evaluate(([typ, st, d]) => { closeSheet(); Object.assign(S.settings, st); const q = seqInit(), i = weekTemplate().indexOf(typ); q.pos = i; q.res = dkey(addDays(new Date(), -1)); const x = day(); for (const k of ['plan', 'did', 'low', 'form', 'loppVanlig']) delete x[k]; Object.assign(x, d); go('idag') }, [typ, st, d]);
  await Promise.all([
    ...['sv', 'en'].map(l => kor(l, async (p, en) => { // Dagsform
      for (const typ of ['s', 'r']) {
        await dag(p, typ); const y = await p.evaluate(() => { const a = document.querySelector('.hero [data-start],.hero [data-runstart]').getBoundingClientRect(), m = document.querySelector('.tabs,nav.tabbar,#tabs')?.getBoundingClientRect(); return { b: a.bottom, m: m ? m.top : 760 } });
        ok(y.b < Math.min(y.m, 760), `${l} ${typ}: Starta passet syns utan att rulla (${Math.round(y.b)} av ${Math.round(y.m)})`); await bild(p, `idag-${typ}-${l}`);
      }
      await dag(p, 's'); ok(!await p.isVisible('[data-form="s:0"]'), `${l}: frågorna är hopfällda`); await p.click('.formrad>summary'); await p.click('[data-form="s:0"]'); ok(await p.isVisible('[data-form="k:0"]'), `${l}: raden står kvar öppen mellan svaren`);
      await bild(p, `dagsform-${l}`); await p.click('[data-form="k:0"]'); await p.click('.formrad [data-low]'); ok(await p.evaluate(() => day().low === true), `${l}: lättare pass`);
    })),
    ...['sv', 'en'].map(l => kor(l, async (p, en) => { // Lopp
      const L = n => ({ runLopp: { datum: D(n), km: 10 }, runGoal: 'fart', dagsform: false });
      await dag(p, 's', L(5)); await p.evaluate(() => { S.settings.genCur = genWorkout('Helkropp A'); regW(S.settings.genCur); render() }); let R = await p.evaluate(() => { const g = genCurrent(), w = loppLatt(g), ben = e => ['Ben', 'Vader'].includes(muscleOf(e[0].split(' / ')[0])); return { not: !!document.querySelector('.hero [data-lopplatt]'), latt: w !== g, ben: w.x.every((e, i) => !ben(e) || g.x[i][8] <= 2 || e[8] < g.x[i][8]), annat: w.x.every((e, i) => ben(e) || e[8] === g.x[i][8]), orig: g.x.map(e => e[8]).join() } });
      ok(R.not && R.latt && R.ben && R.annat, `${l}: färre set för benen veckan före, resten orört ${JSON.stringify(R)}`); ok(await p.evaluate(() => document.querySelector('.hero [data-start]').getBoundingClientRect().bottom) < 765, `${l}: Starta passet syns även inför loppet`); await bild(p, `lopp-fore-${l}`);
      await p.click('.hero [data-open]'); await p.waitForTimeout(150); ok(await p.isVisible('#sheet [data-lopplatt]'), `${l}: förklaringen finns på passets sida`); await bild(p, `lopp-pass-${l}`);
      await p.click('#sheet [data-loppvanlig]'); await p.waitForTimeout(150); R = await p.evaluate(() => ({ not: !!document.querySelector('#sheet [data-lopplatt]'), id: document.querySelector('.sticky [data-start]').dataset.start })); ok(!R.not && !/-latt$/.test(R.id), `${l}: Kör som vanligt ger det vanliga passet`);
      await p.evaluate(() => closeSheet()); ok(!await p.$('.hero [data-lopplatt]') && await p.isVisible('[data-loppater]'), `${l}: Idag visar vanliga passet och vägen tillbaka`); await p.click('[data-loppater]'); ok(await p.isVisible('.hero [data-lopplatt]'), `${l}: tillbaka till färre set`);
      await dag(p, 's', L(12)); ok(!await p.$('[data-lopplatt]'), `${l}: inget ändras tolv dagar före`);
      for (const n of [1, 2]) for (const t of ['s', 'r']) { await dag(p, t, L(-n)); ok(await p.isVisible('[data-loppvila]') && await p.evaluate(() => plannedFor(new Date())) === 'v', `${l}: vila dag ${n} efter loppet (${t})`) }
      await bild(p, `lopp-efter-${l}`); await dag(p, 's', L(-1)); R = await p.evaluate(() => { const f = o => plannedFor(addDays(new Date(), o)), s = S.settings.runLopp; const med = [...Array(9)].map((_, i) => f(i)); S.settings.runLopp = null; const utan = [...Array(9)].map((_, i) => f(i)); S.settings.runLopp = s; return { med, utan } });
      const V = R.med.filter((x, i) => !(x === 'v')).join(''); ok(R.med[0] === 'v' && R.utan.join('').startsWith(V), `${l}: passen väntar i samma ordning ${R.med.join('')} / ${R.utan.join('')}`);
      await p.click('[data-loppvila] [data-loppvanlig]'); ok(await p.isVisible('.hero [data-start]') && !await p.$('[data-loppvila]'), `${l}: Kör som vanligt efter loppet`);
      await dag(p, 's', L(-3)); R = await p.evaluate(() => { const q = seqInit(); q.res = dkey(addDays(new Date(), -4)); render(); const pos = q.pos; autoAdvance(); return { w: waitingInfo(), pos: q.pos === pos, t: plannedFor(new Date()) } }); ok(!R.w && R.pos && R.t === 's', `${l}: dag tre är som vanligt, utan rad om att passet väntat ${JSON.stringify(R)}`);
      for (const t of ['vecka', 'idag', 'jag']) { await p.evaluate(t => go(t), t); ok(!/undefined|NaN|\{0\}/.test(await p.innerText('#view')), `${l}: ${t} är hel`) }
    })),
    ...['sv', 'en'].map(l => kor(l, async (p, en) => { // Nybörjare
      const lagg = R => p.evaluate(R => { S.log = S.log.filter(l => l.type !== 'löpning'); S.settings.runStegAt = 1; S.settings.runStep = 0; S.settings.nybFraga = null; R.forEach((rpe, i) => S.log.push({ type: 'löpning', date: dkey(addDays(new Date(), -20 + i * 2)), ts: 1000 + i, rid: 'r-n0', rpe, min: 28, km: 2 })) }, R);
      await lagg([7, 7, 7]); await dag(p, 'r', { runLevel: 'nyb', dagsform: false }); ok(!await p.$('[data-nybfraga]'), `${l}: ingen fråga efter tre pass`);
      await lagg([7, 7, 7, 7]); await dag(p, 'r'); ok(await p.isVisible('[data-nybfraga]'), `${l}: frågan kommer efter fyra pass`); await bild(p, `nasta-steg-${l}`);
      await p.click('[data-nybprova=""]'); ok(!await p.$('[data-nybfraga]') && await p.evaluate(() => S.settings.runStep === 0), `${l}: Stanna här behåller steget`);
      await p.evaluate(() => { for (let i = 0; i < 4; i++) S.log.push({ type: 'löpning', date: dkey(addDays(new Date(), -5 + i)), ts: 2000 + i, rid: 'r-n0', rpe: 7, min: 28 }); render() }); ok(await p.isVisible('[data-nybfraga]'), `${l}: frågan kommer igen efter fyra till`);
      await p.click('[data-nybprova="1"]'); ok(await p.evaluate(() => RUNS_NYB[nybPos()].id) === 'r-n1', `${l}: nästa steg`); await p.click('.toastbtn'); ok(await p.evaluate(() => RUNS_NYB[nybPos()].id) === 'r-n0', `${l}: går att ångra`);
      await lagg([7, 7, 7, 8]); await dag(p, 'r'); ok(!await p.$('[data-nybfraga]'), `${l}: ingen fråga när senaste passet var tungt`);
    })),
    ...['sv', 'en'].map(l => kor(l, async (p, en) => { // Större text, veckor
      const fs = () => p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.dayline')).fontSize)); await dag(p, 's'); const f0 = await fs(); await p.evaluate(() => jagTill('u')); await p.click('[data-settog="stortext"]'); await bild(p, `stor-installning-${l}`);
      await p.evaluate(() => go('idag')); ok(Math.abs(await fs() / f0 - 1.2) < .02, `${l}: texten blir 20 % större`);
      for (const w of [390, 375]) { await p.setViewportSize({ width: w, height: 812 }); for (const t of ['idag', 'kost', 'vecka', 'pt', 'framsteg', 'jag']) { await p.evaluate(t => go(t), t); const o = await p.evaluate(() => ({ b: document.documentElement.scrollWidth - innerWidth, f: [...document.querySelectorAll('#view *')].filter(e => { const q = e.getBoundingClientRect(); return q.width && q.right > innerWidth + 1 && !e.closest('svg,.chips,.heat,[style*="overflow"]') }).slice(0, 3).map(e => e.className + ':' + e.textContent.trim().slice(0, 20)) })); ok(o.b <= 0 && !o.f.length, `${l} ${w}: ${t} ryms med större text ${o.f}`); if (w === 390) await bild(p, `stor-${t}-${l}`) } }
      await p.evaluate(() => jagTill('u')); await p.click('[data-settog="stortext"]'); await p.evaluate(() => go('idag')); ok(await fs() === f0, `${l}: går att slå av`); await p.setViewportSize({ width: 390, height: 844 });
      let R = await p.evaluate(() => traningsVeckor()); ok(R && R.av >= 5 && R.n >= 3 && R.v.length === R.av, `${l}: veckor sedan start ${JSON.stringify(R)}`);
      await p.evaluate(() => { for (const n of [80, 120]) S.log.push({ type: 'styrka', date: dkey(addDays(new Date(), -n)), ts: 5000 + n, title: 'Helkropp A', min: 30, ex: [] }); go('framsteg') }); R = await p.evaluate(() => traningsVeckor()); ok(R.av === 12, `${l}: högst tolv veckor`); ok(/12/.test(await p.innerText('[data-tveckor]')), `${l}: kortet visas`); await p.locator('[data-tveckor]').scrollIntoViewIfNeeded(); await bild(p, `veckor-${l}`);
    })),
    ...['sv', 'en'].map(l => kor(l, async (p, en) => { // Kalender
      await p.evaluate(() => go('vecka')); ok(await p.isVisible('[data-kalkort] [data-kal]'), `${l}: kalendern finns på Plan för alla`);
      const R = await p.evaluate(() => { kalSatt({ tid: '06:30', pam: 30 }); return { t: kalFil(), n: kalPass().length } }); const E = R.t.split('BEGIN:VEVENT').length - 1;
      ok(R.n > 0 && E === R.n && /DTSTART:\d{8}T063000\r\n/.test(R.t) && /TRIGGER:-PT30M/.test(R.t) && R.t.startsWith('BEGIN:VCALENDAR\r\n') && R.t.endsWith('END:VCALENDAR\r\n'), `${l}: kalenderfilen har ${E} pass med tid och påminnelse`); ok(R.t.split('\r\n').every(r => Buffer.byteLength(r) <= 75), `${l}: raderna är högst 75 byte`); ok(!en || !/[åäö]/.test(R.t), `${l}: rätt språk i filen`);
      await p.evaluate(() => showKal()); ok(await p.isVisible('[data-kaltid]'), `${l}: sidan öppnas`); await bild(p, `kalender-${l}`); await p.click('[data-kalpam=""]'); ok(!/VALARM/.test(await p.evaluate(() => kalFil())), `${l}: utan påminnelse`);
      const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-kalklar]')]); ok(dl.suggestedFilename() === 'juztmove.ics', `${l}: filen laddas ner på dator`);
      await p.evaluate(() => { window.__o = []; showKal(); document.addEventListener('click', e => { const a = e.target.closest('[data-kallagg]'); if (a) { e.preventDefault(); __o.push(a.href) } }) });
      ok(await p.getAttribute('[data-kalapp=""]', 'aria-pressed') === 'true', `${l}: Apple eller filen är förvald`);
      for (const [app, re, tid] of [['google', /^https:\/\/calendar\.google\.com\/calendar\/render\?action=TEMPLATE&text=[^&]+&dates=\d{8}T071500\/\d{8}T\d{6}&ctz=/, '07:15'], ['outlook', /^https:\/\/outlook\.live\.com\/calendar\/0\/deeplink\/compose\?.*startdt=\d{4}-\d\d-\d\dT08%3A20%3A00&enddt=[^&]+&subject=[^&]+$/, '08:20']]) {
        await p.click(`[data-kalapp="${app}"]`); await bild(p, `kalender-${app}-${l}`); ok(await p.locator('[data-kallagg]').count() === R.n && !await p.$('[data-kalpam]') && !await p.$('[data-kalklar]'), `${l}: ${app} har en knapp per pass och ingen egen påminnelse`);
        await p.fill('[data-kaltid]', tid); await p.locator('[data-kaltid]').dispatchEvent('change'); await p.locator('[data-kallagg]').first().click();
        const u = await p.evaluate(() => __o.pop()); ok(re.test(u), `${l}: ${app} får rätt pass och den nya tiden ${u}`); ok(await p.locator('[data-kallagg]').first().textContent() === (en ? 'Opened' : 'Öppnad'), `${l}: ${app} visar vilka som är öppnade`) }
      ok(await p.evaluate(() => { S.settings.kal.app = 'okänd'; return kalNu().app === '' }), `${l}: okänt val blir förval`); await p.evaluate(() => closeSheet());
    }))
  ]);
  await browser.close(); srv.close(); const fel = out.filter(x => !x[0]); fel.forEach(x => console.log('FEL', x[1])); console.log(`${out.length - fel.length}/${out.length} OK`); process.exit(fel.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
