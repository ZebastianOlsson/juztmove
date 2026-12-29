// Etapp B: AI anpassar passen. Mockad Supabase och mockad serverfunktion, 390 px, ljust och mörkt läge.
// Kör: python src/build.py && node tests/ai-b.test.js
const path = require('path');
const { chromium } = require('playwright');
const { serve, makeOpen, USER } = require('./ai-harness');
const SHOTS = process.env.AI_SHOTS || '';
const STEP = +(process.env.AI_STEP || 9);

const BASE = { onb: { preset: true }, strength: 3, cardio: 2, stepGoal: 8000, moveGoal: 6, theme: 'auto', sound: false, mode: 'gen', level: 2, equip: 'gym', minutes: 45 };
const AI_ON = { ...BASE, ai: { on: true, consentAt: 1 }, aiOffer: 'ja', stats: { on: true, consentAt: 1 } };
const OLD_LOG = [{ type: 'styrka', date: '2026-11-02', title: 'Helkropp A', ex: [{ n: 'Bänkpress', sets: [['60', '8'], ['60', '8']] }], vol: 960, min: 40, ts: 1762000000000 },
  { type: 'löpning', date: '2026-11-04', title: 'Löppass', min: 30, km: 5, avg: 10, rpe: 6, ts: 1762200000000 }];
const LIB = { programs: [{ k: 'DP', n: 'Mitt program' }], workouts: [
  { i: 'dp-a', p: 'DP', t: 'Pass A', g: ['Bröst', 'Rygg'], s: 1, wk: 1, d: 1, x: [['Bänkpress', '', '3 × 8', 'straight', '3:1:1:0', '90 s', '', 0, 3, ['8', '8', '8']], ['Sittande kabelrodd', '', '3 × 10', 'straight', '', '90 s', '', 0, 3, ['10', '10', '10']], ['Egen maskinpress', '', '3 × 12', 'straight', '2:0:1:0', '60 s', '', 0, 3, ['12', '12', '12']]] },
  { i: 'dp-b', p: 'DP', t: 'Pass B', g: ['Ben'], s: 1, wk: 1, d: 2, x: [['Knäböj med skivstång', '', '3 × 6', 'straight', '', '2 min', '', 0, 3, ['6', '6', '6']], ['Benpress', '', '3 × 10', 'straight', '', '90 s', '', 0, 3, ['10', '10', '10']]] }] };

/* Ett giltigt pass ur listan appen skickade: n övningar ur gruppen g. */
function passSvar(U, { g = 'Ben', n = 4, upp = '3×10', vila = '60 s', darfor = 'Ben i fokus, som du bad om.', extra = {} } = {}) {
  const ov = U.ovningar.filter(o => o.g === g && !o.tempo && !/plank|häng|sida/i.test(o.n)).slice(0, n).map(o => ({ namn: o.n, upplagg: upp, vila, tempo: null }));
  return { body: { resultat: { tolkbart: true, titel: 'Benpass', fokus: 'Ben', grupper: [g], ovningar: ov, darfor, ...extra }, kvot: { anvant: 2, max: 40 } } };
}

/* Ett giltigt schemapass: en övning per stor muskelgrupp, 5 × 4×10 med 60 s vila ≈ 43 min (45 min ±15 %). */
const STORA = ['Ben', 'Rygg', 'Bröst', 'Axlar', 'Armar'];
function schemaSvar(U, timed, { darfor = 'Mer rygg den här veckan – det är ditt mål.', byt = null, n = 5, upp = '4×10' } = {}) {
  const used = new Set(), ov = [];
  for (const g of STORA.slice(0, n)) { const o = U.ovningar.find(o => o.g === g && !o.tempo && !timed.has(o.n) && !used.has(o.n)); if (o) { used.add(o.n); ov.push({ namn: o.n, upplagg: upp, vila: '60 s', tempo: null }) } }
  if (byt) byt(ov);
  return { body: { resultat: { tolkbart: true, titel: 'Helkropp med extra rygg', fokus: U.fokus, grupper: [], ovningar: ov, darfor }, kvot: { anvant: 3, max: 40 } } };
}
const RESET = () => { const st = S.settings; st.genAiTry = null; st.genCur = null; st.genSeen = null; st.genPeek = null; st.genOrig = null; st.aiRad = null; setPlan(today(), 'm'); go('idag'); render() };

(async () => {
  const srv = await serve(), browser = await chromium.launch(), out = [], ok = (c, m) => out.push([!!c, m]);
  const open = makeOpen(browser, `http://localhost:${srv.address().port}/`);
  const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }) };
  const sheetText = p => p.evaluate(() => document.getElementById('sheetBody').textContent.replace(/\s+/g, ' '));
  const stickyText = p => p.evaluate(() => (document.querySelector('.sticky') || {}).textContent || '');
  const allErrs = [];

  // ================= Steg 1 =================
  // --- utan AI-hjälp: inga nya fält, inga anrop, passen byggs som i dag ---
  for (const scheme of ['light', 'dark']) {
    const { ctx, page, net, errs } = await open({ scheme, settings: { ...BASE, aiOffer: 'nej' }, log: OLD_LOG });
    const g0 = await page.evaluate(() => { const w = genCurrent(); return { ai: !!w.ai, p: w.p, n: w.x.length } });
    ok(!g0.ai && g0.p === 'GEN' && g0.n > 0, `utan AI (${scheme}): dagens pass byggs av generatorn`);
    await page.evaluate(() => showSwap()); await page.waitForTimeout(100);
    ok(!(await page.$('[data-aitxt="pass"]')) && !(await page.$('.aioffer')), `utan AI (${scheme}): inget fält i Byt pass`);
    await page.evaluate(() => { closeSheet(); go('jag'); setOpen.add('s'); setOpen.add('r'); render() }); await page.waitForTimeout(100);
    ok(!(await page.$('[data-aibox="mal"]')), `utan AI (${scheme}): inget målfält under Jag`);
    await page.evaluate(() => { go('bibliotek'); passTab = 'find'; render() }).catch(() => {}); await page.waitForTimeout(100);
    ok(!(await page.$('[data-aitxt="pass"]')), `utan AI (${scheme}): inget fält under Hitta pass`);
    ok(net.aiCalls.length === 0, `utan AI (${scheme}): inga anrop`);
    ok(await page.evaluate(() => !('mal' in S.settings)), `utan AI (${scheme}): inga nya fält i inställningarna`);
    allErrs.push(...errs); await ctx.close();
  }

  // --- 1.1 mål med egna ord ---
  {
    const { ctx, page, net, errs } = await open({ settings: AI_ON });
    await page.evaluate(() => { go('jag'); setOpen.add('s'); render() }); await page.waitForTimeout(100);
    ok(await page.$('details[data-sec="s"] [data-aitxt="mal"]'), 'Jag → Styrka: fältet "Beskriv ditt mål med egna ord"');
    ok(/klara 10 km under 50 min i maj/.test(await page.getAttribute('details[data-sec="s"] [data-aitxt="mal"]', 'placeholder')), 'målfältet har exempel');
    await page.fill('details[data-sec="s"] [data-aitxt="mal"]', 'klara 10 km under 50 min i maj');
    net.ai = (upp, U) => upp === 'tolka_mal' ? { body: { resultat: { tolkbart: true, prioritet: ['lopning_fart', 'lopning_distans'], mal_datum: '2027-05-31', mening: 'Du vill klara 10 km under 50 minuter i maj.' }, kvot: { anvant: 1, max: 40 } } } : null;
    await page.click('details[data-sec="s"] [data-aigo="mal"]'); await page.waitForTimeout(400);
    const call = net.userCalls[0];
    ok(call && call.body.uppgift === 'tolka_mal' && call.body.underlag.text === 'klara 10 km under 50 min i maj' && Object.keys(call.body.underlag).sort().join() === 'datum,text', 'tolka_mal: bara text och datum skickas');
    ok(/Så här tolkar appen ditt mål/.test(await sheetText(page)) && await page.inputValue('#malMening') === 'Du vill klara 10 km under 50 minuter i maj.' && await page.inputValue('#malDatum') === '2027-05-31', 'tolkningen visas för godkännande');
    ok(await page.evaluate(() => !S.settings.mal), 'inget sparat innan godkännande');
    await shot(page, 'b1-mal-ljust');
    await page.click('[data-malprio="kondition"]');
    await page.click('[data-malsave]'); await page.waitForTimeout(200);
    const mal = await page.evaluate(() => S.settings.mal);
    ok(mal && mal.text === 'klara 10 km under 50 min i maj' && mal.tolkat.prioritet.join() === 'lopning_fart,lopning_distans,kondition' && mal.tolkat.mal_datum === '2027-05-31' && mal.at > 0, 'målet sparas som settings.mal = {text, tolkat, at} med ändringen');
    ok(await page.evaluate(() => evLoad('rs-ev').some(e => e.h === 'ai_forslag' && e.f1 === 'andrat' && e.f2 === 'mal')), 'händelse: målförslag godkänt ändrat');
    ok(await page.evaluate(() => goalsOf().length >= 1), 'det vanliga målvalet finns kvar');
    ok(/Du vill klara 10 km/.test(await page.textContent('details[data-sec="s"] [data-aibox="mal"]')), 'målet visas under Jag');
    // Siffra som inte står i texten: meningen ersätts med användarens egna ord
    await page.evaluate(() => { S.settings.mal = null; malEdit = false; render() });
    await page.fill('details[data-sec="s"] [data-aitxt="mal"]', 'starkare rygg och bättre hållning');
    net.ai = { body: { resultat: { tolkbart: true, prioritet: ['rygg', 'hallning'], mal_datum: null, mening: 'Du vill lyfta 100 kg i marklyft.' } } };
    await page.click('details[data-sec="s"] [data-aigo="mal"]'); await page.waitForTimeout(400);
    ok(await page.inputValue('#malMening') === 'starkare rygg och bättre hållning', 'en siffra som inte står i texten visas aldrig – meningen blir dina egna ord');
    await page.click('.sticky [data-close]'); await page.waitForTimeout(150);
    ok(await page.evaluate(() => !S.settings.mal && evLoad('rs-ev').some(e => e.h === 'ai_forslag' && e.f1 === 'forkastat' && e.f2 === 'mal')), 'Avbryt: inget sparas, händelse förkastat');
    ok(await page.inputValue('details[data-sec="s"] [data-aitxt="mal"]') === 'starkare rygg och bättre hållning', 'texten finns kvar efter Avbryt');
    allErrs.push(...errs); await ctx.close();
  }

  // --- 1.2 passbyggare ---
  for (const scheme of ['light', 'dark']) {
    const { ctx, page, net, errs } = await open({ scheme, settings: { ...AI_ON, mal: { text: 'starkare ben', tolkat: { prioritet: ['ben'], mal_datum: null, mening: 'Du vill få starkare ben.' }, at: 1 } }, log: OLD_LOG });
    const before = await page.evaluate(() => { const w = genCurrent(); return { id: w.i, split: S.settings.splitIdx || 0, seq: JSON.stringify(seqInit()) } });
    await page.evaluate(() => showSwap()); await page.waitForTimeout(100);
    ok(!!(await page.$('[data-aitxt="pass"]')) && /Beskriv passet du vill ha/.test(await sheetText(page)), `Byt pass (${scheme}): fältet "Beskriv passet du vill ha"`);
    net.ai = (upp, U) => upp === 'bygg_pass' ? passSvar(U) : null;
    await page.fill('[data-aitxt="pass"]', 'ben, 30 min, gym');
    await page.click('[data-aigo="pass"]'); await page.waitForTimeout(500);
    const U = net.userCalls[0] && net.userCalls[0].body.underlag;
    ok(U && U.text === 'ben, 30 min, gym' && U.minuter === 30 && U.niva === 2 && U.ovningar.length > 20 && U.upplagg.includes('3×10') && U.vila.includes('60 s'), 'bygg_pass: text, längd, nivå, tillåtna övningar och upplägg skickas');
    ok(U && U.mal === 'Du vill få starkare ben.' && U.mal_prio.join() === 'ben' && Array.isArray(U.senaste7) && Array.isArray(U.kanslor), 'bygg_pass: tolkat mål och appens egna uträkningar skickas');
    ok(U && !JSON.stringify(net.userCalls[0].body).includes(USER.email) && !JSON.stringify(net.userCalls[0].body).includes(USER.id), 'bygg_pass: ingen e-post eller användar-id');
    ok(U && U.ovningar.every(o => o.u === '' || /^[ghk]+$/.test(o.u)), 'tillåtna övningar är filtrerade på utrustning (gym)');
    const st = await sheetText(page);
    ok(/Byggt efter din beskrivning/.test(st) && /Därför ser det ut så här: Ben i fokus, som du bad om\./.test(st), `passet visas med etikett och därför-rad (${scheme})`);
    ok(/Avbryt/.test(await stickyText(page)) && /Bygg om/.test(await stickyText(page)) && /Starta/.test(await stickyText(page)), 'knapparna Starta, Bygg om och Avbryt');
    const w = await page.evaluate(() => Object.values(WBYID).find(w => w.ai && w.ai.kalla === 'beskrivning'));
    ok(w && w.x.length === 4 && w.x.every(e => e[8] === 3 && e[5] === '60 s' && !e[4]) && Math.abs(await page.evaluate(w => estMinutes(w), w) - 30) <= 4.5, 'passet följer reglerna: 4 övningar, 3 set, ingen tempo, ±15 % av 30 min');
    await shot(page, 'b1-pass-' + scheme);
    // Bygg om: ny tolkning av samma text
    await page.click('[data-airebuild]'); await page.waitForTimeout(500);
    ok(net.userCalls.length === 2 && net.userCalls[1].body.underlag.text === 'ben, 30 min, gym' && /Byggt efter din beskrivning/.test(await sheetText(page)), 'Bygg om tolkar samma text igen');
    await page.click('[data-aistart]'); await page.waitForTimeout(300);
    const after = await page.evaluate(() => ({ act: active && active.wid, split: S.settings.splitIdx || 0, gen: S.settings.genCur && S.settings.genCur.i, seq: JSON.stringify(seqInit()) }));
    ok(/^ai-/.test(after.act || ''), 'Starta startar passet');
    ok(after.split === before.split && after.gen === before.id && after.seq === before.seq, 'kön, schemat och dagens pass är oförändrade');
    const ev = await page.evaluate(() => evLoad('rs-ev').filter(e => e.h === 'ai_forslag'));
    ok(ev.some(e => e.f1 === 'forkastat' && e.f3 === 'beskrivning') && ev.some(e => e.f1 === 'oforandrat' && e.f2 === 'styrka' && e.f3 === 'beskrivning'), 'händelser: förkastat vid Bygg om, godkänt oförändrat vid Starta');
    allErrs.push(...errs); await ctx.close();
  }

  // --- regler: övning utanför listan, påhittat tempo, fel längd, dubblett → generatorn tyst ---
  {
    const { ctx, page, net, errs } = await open({ settings: AI_ON });
    const cases = [
      ['övning utanför listan', U => { const r = passSvar(U); r.body.resultat.ovningar[0].namn = 'Påhittad maskin'; return r }],
      ['påhittat tempo', U => { const r = passSvar(U); r.body.resultat.ovningar[1].tempo = '3:0:1:0'; return r }],
      ['för kort pass', U => passSvar(U, { n: 2, upp: '2×8', vila: '30 s' })],
      ['dubblett', U => { const r = passSvar(U); r.body.resultat.ovningar[2] = { ...r.body.resultat.ovningar[0] }; return r }],
      ['för många set för nivån', U => passSvar(U, { n: 3, upp: '5×5' })],
      ['fokus inte täckt', U => { const r = passSvar(U); r.body.resultat.grupper = ['Ben', 'Rygg']; return r }],
      ['siffra i därför-raden som inte finns', U => passSvar(U, { darfor: 'Du har tränat ben 17 gånger i år.' })],
      ['vård i därför-raden', U => passSvar(U, { darfor: 'Prata med en fysioterapeut om knät.' })],
    ];
    for (const [name, f] of cases) {
      net.ai = (upp, U) => upp === 'bygg_pass' ? f(U) : null;
      await page.evaluate(() => { closeSheet(); showSwap() }); await page.fill('[data-aitxt="pass"]', 'ben, 30 min, gym');
      await page.click('[data-aigo="pass"]'); await page.waitForTimeout(450);
      const r = await page.evaluate(() => { const t = document.getElementById('sheetBody').textContent; return { gen: /Eget pass/.test(t), ai: /Byggt efter din beskrivning|Därför ser det ut så här/.test(t), msg: (document.querySelector('.aimsg') || {}).textContent || '' } });
      ok(r.gen && !r.ai && !r.msg.trim(), `${name}: underkänns, generatorns pass visas tyst`);
    }
    // Svaret som servern skulle underkänna – också underkänt i appen
    ok(await page.evaluate(() => { const U = aiPassUnderlag('ben', null, 30); return aiPassRows({ tolkbart: true, grupper: [], darfor: 'x', ovningar: [{ namn: 'Bänkpress', upplagg: '3×10', vila: '9 min', tempo: null }, { namn: 'Benpress', upplagg: '3×10', vila: '60 s', tempo: null }] }, U, []) === null }), 'vila utanför listan underkänns');
    // Otolkbart: lugn rad, texten kvar
    net.ai = { body: { resultat: { tolkbart: false, titel: '', fokus: '', grupper: [], ovningar: [], darfor: '' } } };
    await page.evaluate(() => { closeSheet(); showSwap() }); await page.fill('[data-aitxt="pass"]', 'blå');
    await page.click('[data-aigo="pass"]'); await page.waitForTimeout(400);
    ok(/gick inte att göra ett pass av/.test(await page.textContent('.aimsg')) && await page.inputValue('[data-aitxt="pass"]') === 'blå', 'otolkbar beskrivning: lugn rad, texten finns kvar');
    allErrs.push(...errs); await ctx.close();
  }

  // --- fel: kvot slut, serverfel, inget nät, funktionen saknas ---
  {
    const { ctx, page, net, errs } = await open({ settings: AI_ON });
    const g0 = await page.evaluate(() => genCurrent().i);
    for (const [name, resp, re] of [['kvot slut', { status: 429, body: { fel: 'kvot_slut', kvot: { anvant: 40, max: 40 } } }, /slut – nya finns på måndag/],
      ['serverfel', { status: 502, body: { fel: 'serverfel' } }, /fungerade inte just nu/], ['inget nät', { abort: true }, /Ingen anslutning/], ['funktionen saknas', { status: 404, raw: 'x' }, /går inte att nå/]]) {
      net.ai = resp;
      await page.evaluate(() => { closeSheet(); showSwap() }); await page.fill('[data-aitxt="pass"]', 'ben 30 min');
      await page.click('[data-aigo="pass"]'); await page.waitForTimeout(350);
      ok(re.test(await page.textContent('.aimsg')) && await page.inputValue('[data-aitxt="pass"]') === 'ben 30 min' && !!(await page.$('[data-swgen]')) && await page.evaluate(g => genCurrent().i === g, g0), `${name}: lugn rad, texten och de vanliga valen finns kvar`);
      await page.evaluate(() => { closeSheet(); go('jag'); setOpen.add('s'); render() });
      await page.fill('details[data-sec="s"] [data-aitxt="mal"]', 'starkare rygg');
      await page.click('details[data-sec="s"] [data-aigo="mal"]'); await page.waitForTimeout(350);
      ok(re.test(await page.textContent('details[data-sec="s"] .aimsg')) && await page.evaluate(() => !S.settings.mal), `${name}: målet – lugn rad, inget sparas`);
      await page.evaluate(() => go('idag'));
    }
    await shot(page, 'b1-fel-ljust');
    allErrs.push(...errs); await ctx.close();
  }

  // --- Hitta pass, programläget och tempo från programmet ---
  {
    const { ctx, page, net, errs } = await open({ scheme: 'dark', settings: { ...AI_ON, mode: 'program', lastProg: 'dp-a' }, lib: LIB });
    await page.evaluate(() => { go('bibliotek'); passTab = 'find'; render() }).catch(() => {}); await page.waitForTimeout(150);
    ok(!!(await page.$('[data-aitxt="pass"]')), 'Pass → Hitta pass: fältet finns');
    let U = null;
    net.ai = (upp, u) => { U = u; const a = u.ovningar.find(o => o.n === 'Bänkpress'), b = u.ovningar.find(o => o.n === 'Egen maskinpress'), c = u.ovningar.find(o => o.n === 'Hantelflyes' || o.g === 'Bröst' && !o.tempo && o.n !== 'Bänkpress');
      return { body: { resultat: { tolkbart: true, titel: 'Bröstpass', fokus: 'Bröst', grupper: ['Bröst'], ovningar: [{ namn: a.n, upplagg: '3×8', vila: '90 s', tempo: a.tempo }, { namn: b.n, upplagg: '3×12', vila: '60 s', tempo: b.tempo }, { namn: c.n, upplagg: '3×12', vila: '60 s', tempo: null }], darfor: 'Bröst, som du bad om.' } } } };
    await page.fill('[data-aitxt="pass"]', 'bröst 20 min'); await page.click('[data-aigo="pass"]'); await page.waitForTimeout(500);
    ok(U && U.ovningar.find(o => o.n === 'Bänkpress').tempo === '3:1:1:0' && U.ovningar.find(o => o.n === 'Egen maskinpress') && U.ovningar.filter(o => o.tempo).length === 2, 'programmets övningar och tempo skickas, banken utan tempo');
    const w = await page.evaluate(() => Object.values(WBYID).find(w => w.ai));
    ok(w && w.x[0][4] === '3:1:1:0' && w.x[2][4] === '' && /Byggt efter din beskrivning/.test(await sheetText(page)), 'tempo följer bara med från programmet');
    ok(await page.evaluate(() => S.settings.mode === 'program' && S.settings.lastProg === 'dp-a' && !Object.values(WBYID).some(w => w.p === 'DP' && w.ai)), 'programmet ändras inte');
    await shot(page, 'b1-hitta-morkt');
    allErrs.push(...errs); await ctx.close();
  }


  // ================= Steg 2 =================
  if (STEP >= 2) {
    // --- 2.1 AI-pass i schemat: byggs i bakgrunden och är klart nästa gång ---
    for (const scheme of ['light', 'dark']) {
      const { ctx, page, net, errs } = await open({ scheme, settings: { ...AI_ON, mal: { text: 'starkare rygg', tolkat: { prioritet: ['rygg'], mal_datum: null, mening: 'Du vill få en starkare rygg.' }, at: 1 } }, log: OLD_LOG });
      const timed = new Set(await page.evaluate(() => EXDB.filter(e => e.t).map(e => e.n)));
      net.ai = (upp, U) => upp === 'bygg_pass' ? schemaSvar(U, timed) : upp === 'forklara' ? { body: { resultat: { text: 'Ett vanligt pass i din vecka.' } } } : null;
      await page.waitForTimeout(300); net.bg.length = 0; net.aiCalls.length = 0; net.userCalls.length = 0; await page.evaluate(RESET); await page.waitForTimeout(600);
      const bg = net.bg.filter(c => c.body.uppgift === 'bygg_pass'), U = bg[0] && bg[0].body.underlag;
      const f = await page.evaluate(() => nextFocus());
      ok(bg.length === 1 && U.text === '' && U.fokus === f && U.minuter === 45 && Array.isArray(U.historik) && Array.isArray(U.ofta) && Array.isArray(U.ej_valda) && U.mal === 'Du vill få en starkare rygg.', `schemat (${scheme}): nästa pass byggs i bakgrunden med fokus, längd, historik och mål`);
      ok(U && !JSON.stringify(bg[0].body).includes(USER.email) && !JSON.stringify(bg[0].body).includes(USER.id), 'schemat: ingen e-post eller användar-id');
      const c = await page.evaluate(() => { const w = S.settings.genCur; return w && { ai: w.ai && w.ai.kalla, f: w.focus, n: w.x.length, est: estMinutes(w), why: w.why } });
      ok(c && c.ai === 'schema' && c.f === f && c.n === 5 && Math.abs(c.est - 45) <= 6.75 && !c.why, `schemat: AI-passet sparas i genCur (${c && c.n} övningar, ${c && c.est} min)`);
      await page.evaluate(() => { go('vecka'); go('idag'); render() }); await page.waitForTimeout(300);
      ok(net.bg.filter(c => c.body.uppgift === 'bygg_pass').length === 1, 'schemat: högst ett bakgrundsanrop per pass');
      // Nästa gång: styrkedag
      await page.evaluate(() => { setPlan(today(), 's'); render() }); await page.waitForTimeout(200);
      const hero = await page.evaluate(() => { const h = document.querySelector('.hero.pass'); return h && { t: h.textContent.replace(/\s+/g, ' '), why: [...h.querySelectorAll('.why1')].map(x => x.textContent) } });
      ok(hero && /Helkropp med extra rygg/.test(hero.t) && /byggt med AI-hjälp/.test(hero.t) && hero.why.length === 1 && hero.why[0] === 'Mer rygg den här veckan – det är ditt mål.', `Idag (${scheme}): AI-passet visas med därför-raden i stället för de vanliga orsaksraderna`);
      await page.evaluate(() => { const h = document.querySelector('.hero.pass,.hero.run'); if (h) h.scrollIntoView() }); await shot(page, 'b2-idag-' + scheme);
      const id = await page.evaluate(() => S.settings.genCur.i);
      await page.evaluate(id => showWorkout(id), id); await page.waitForTimeout(150);
      const st = await sheetText(page);
      ok(/Ditt schema · byggt med AI-hjälp/.test(st) && /Därför ser det ut så här: Mer rygg den här veckan/.test(st) && !(await page.$('[data-airebuild]')), 'passvyn: etikett och därför-rad, inga knappar för beskrivning');
      await shot(page, 'b2-passvy-' + scheme);
      // Byt: Det vanliga passet i stället
      await page.evaluate(() => { closeSheet(); showSwap() }); await page.waitForTimeout(100);
      ok(/Det vanliga passet i stället/.test(await sheetText(page)), 'Byt pass: "Det vanliga passet i stället" finns');
      await page.click('[data-swplain]'); await page.waitForTimeout(150);
      const p2 = await page.evaluate(() => { const w = S.settings.genCur; return { ai: !!w.ai, f: w.focus, p: w.p, ev: evLoad(EV_K).filter(e => e.h === 'ai_forslag').map(e => [e.f1, e.f2, e.f3].join()) } });
      ok(!p2.ai && p2.f === f && p2.p === 'GEN' && p2.ev.includes('forkastat,styrka,schema'), 'det vanliga passet: generatorns pass med samma fokus, förslaget loggas som förkastat');
      ok(!/aiwhy/.test(await page.evaluate(() => document.querySelector('.hero.pass').innerHTML)), 'det vanliga passet: ingen därför-rad');
      // Tillbaka till schemat → AI-passet igen, kör det och spara: loggas och nästa byggs
      await page.evaluate(() => swapBack()); await page.waitForTimeout(150);
      const back = await page.evaluate(() => S.settings.genCur.ai && S.settings.genCur.ai.kalla);
      ok(back === 'schema', 'Tillbaka till mitt schema: AI-passet kommer tillbaka');
      const before = await page.evaluate(() => S.settings.splitIdx || 0);
      await page.evaluate(id => { startWorkout(id); active.sets.forEach(a => a.forEach(s => { s[0] = '20'; s[1] = '10'; s[2] = true })); finishWorkout() }, id);
      await page.waitForTimeout(700);
      const fin = await page.evaluate(() => { const L = S.log[S.log.length - 1]; return { ai: L.wobj && L.wobj.ai && L.wobj.ai.kalla, split: S.settings.splitIdx, ev: evLoad(EV_K).filter(e => e.h === 'ai_forslag').map(e => [e.f1, e.f2, e.f3].join()), cur: S.settings.genCur && S.settings.genCur.ai && S.settings.genCur.focus, nf: nextFocus(), lt: S.settings.lastTheme } });
      const bg2 = net.bg.filter(c => c.body.uppgift === 'bygg_pass');
      ok(fin.ai === 'schema' && fin.split === before + 1 && fin.ev.includes('oforandrat,styrka,schema'), 'sparat AI-pass: loggen har passet, schemat går vidare och förslaget loggas som godkänt');
      ok(bg2.length === 2 && bg2[1].body.underlag.fokus === fin.nf && fin.cur === fin.nf, 'när passet sparas byggs nästa pass i bakgrunden');
      allErrs.push(...errs); await ctx.close();
    }

    // --- utan färdigt pass: generatorns pass direkt, inget byts under tiden ---
    {
      let calls = 0;
      const { ctx, page, net, errs } = await open({ settings: AI_ON, log: OLD_LOG });
      const timed = new Set(await page.evaluate(() => EXDB.filter(e => e.t).map(e => e.n)));
      net.ai = (upp, U) => { calls++; return upp === 'bygg_pass' ? schemaSvar(U, timed) : null };
      await page.waitForTimeout(300); net.bg.length = 0; net.aiCalls.length = 0; net.userCalls.length = 0; 
      await page.evaluate(() => { const st = S.settings; st.genAiTry = null; st.genCur = null; st.genSeen = null; st.genPeek = null; setPlan(today(), 's'); go('idag'); render() });
      const t0 = await page.evaluate(() => ({ i: S.settings.genCur.i, ai: !!S.settings.genCur.ai, hero: !!document.querySelector('.hero.pass [data-start]') }));
      await page.waitForTimeout(600);
      const t1 = await page.evaluate(() => S.settings.genCur.i);
      ok(!t0.ai && t0.hero && t1 === t0.i && net.bg.filter(c => c.body.uppgift === 'bygg_pass').length === 0, 'inget färdigt AI-pass: generatorns pass visas direkt och byts inte ut');
      // Regelbrott i bakgrunden → inget AI-pass, generatorn gäller
      const brott = [
        ['övning utanför listan', U => schemaSvar(U, timed, { byt: ov => { ov[0].namn = 'Påhittad maskin' } })],
        ['påhittat tempo', U => schemaSvar(U, timed, { byt: ov => { ov[1].tempo = '3:1:1:0' } })],
        ['för kort', U => schemaSvar(U, timed, { n: 2 })],
        ['för många set', U => schemaSvar(U, timed, { upp: '5×10' })],
        ['siffra som inte finns', U => schemaSvar(U, timed, { darfor: 'Du har kört 99 pass.' })],
      ];
      for (const [name, fn] of brott) {
        net.ai = (upp, U) => upp === 'bygg_pass' ? fn(U) : null;
        await page.evaluate(RESET); await page.waitForTimeout(500);
        const r = await page.evaluate(() => { setPlan(today(), 's'); render(); const w = S.settings.genCur; return { ai: !!(w && w.ai), aiwhy: !!document.querySelector('.aiwhy'), msg: !!document.querySelector('.aimsg:not([hidden])') } });
        ok(!r.ai && !r.aiwhy && !r.msg, `schemat, ${name}: underkänns tyst och generatorns pass visas`);
      }
      // Fel: kvot slut, serverfel, inget nät, funktionen saknas
      for (const [name, resp] of [['kvot slut', { status: 429, body: { fel: 'kvot_slut', kvot: { anvant: 40, max: 40 } } }], ['serverfel', { status: 502, body: { fel: 'serverfel' } }], ['inget nät', { abort: true }], ['funktionen saknas', { status: 404, raw: 'x' }]]) {
        net.ai = resp;
        await page.evaluate(RESET); await page.waitForTimeout(400);
        const r = await page.evaluate(() => { setPlan(today(), 's'); render(); const w = S.settings.genCur; return { ai: !!(w && w.ai), start: !!document.querySelector('.hero.pass [data-start]'), t: document.getElementById('view').textContent } });
        ok(!r.ai && r.start && !/fungerade inte|slut – nya|Ingen anslutning|går inte att nå/.test(r.t), `schemat, ${name}: inget felmeddelande, passet fungerar som utan AI`);
      }
      allErrs.push(...errs); await ctx.close();
    }

    // --- 2.2 Löpning: därför-rad, fart och längd oförändrade ---
    {
      const runInfo = p => p.evaluate(() => { setPlan(today(), 'r'); go('idag'); render(); const r = rankRuns()[0], h = document.querySelector('.hero.run'); return { id: r.id, min: r.min, v10: v10(), note: h.querySelector('.note.num').textContent, t: h.querySelector('h2').textContent } });
      const a = await open({ settings: BASE, log: OLD_LOG });
      const off = await runInfo(a.page); await a.page.waitForTimeout(300);
      ok(a.net.aiCalls.length === 0 && !(await a.page.$('[data-airad]')), 'löpning utan AI: ingen rad, inga anrop');
      allErrs.push(...a.errs); await a.ctx.close();
      for (const scheme of ['light', 'dark']) {
        const { ctx, page, net, errs } = await open({ scheme, settings: AI_ON, log: OLD_LOG, ai: (upp, U) => upp === 'forklara' ? { body: { resultat: { text: 'Ett jämnt pass i din vecka – förra löppasset var 6/10.' } } } : null });
        await page.waitForTimeout(300); await page.evaluate(() => { S.settings.aiRad = null }); net.bg.length = 0; net.aiCalls.length = 0; net.userCalls.length = 0; 
        const on = await runInfo(page); await page.waitForTimeout(500);
        const F = net.bg.filter(c => c.body.uppgift === 'forklara' && c.body.underlag.sammanhang === 'lopning');
        ok(on.id === off.id && on.min === off.min && on.v10 === off.v10 && on.note === off.note && on.t === off.t, `löpning med AI (${scheme}): samma pass, längd och fart som utan AI`);
        ok(F.length === 1 && /^Dagens pass: /.test(F[0].body.underlag.fakta[0]) && F[0].body.underlag.fakta.some(x => /Förra löppasset/.test(x)), 'löpning: forklara får appens egna uppgifter');
        const line = await page.evaluate(() => { const e = document.querySelector('[data-airad="lopning"]'); return e && !e.hidden ? e.textContent.replace(/\s+/g, ' ').trim() : '' });
        ok(line === 'Därför: Ett jämnt pass i din vecka – förra löppasset var 6/10.', `löpning: därför-raden visas (${line})`);
        await page.evaluate(() => render()); await page.waitForTimeout(300);
        ok(net.bg.filter(c => c.body.uppgift === 'forklara').length === 1, 'löpning: ett anrop per pass');
        await page.evaluate(() => { const h = document.querySelector('.hero.pass,.hero.run'); if (h) h.scrollIntoView() }); await shot(page, 'b2-lop-' + scheme);
        // Siffra som inte finns i underlaget → ingen rad
        net.ai = (upp) => upp === 'forklara' ? { body: { resultat: { text: 'Spring på 13 km/h idag.' } } } : null;
        await page.evaluate(() => { S.settings.aiRad = null; render() }); await page.waitForTimeout(400);
        ok(await page.evaluate(() => { const e = document.querySelector('[data-airad="lopning"]'); return !e || e.hidden }), 'löpning: rad med påhittad siffra visas inte');
        allErrs.push(...errs); await ctx.close();
      }
    }

    // --- 2.3 Programläget: Inför passet, programmet oförändrat ---
    for (const scheme of ['light', 'dark']) {
      const LOG = [...OLD_LOG, { type: 'styrka', date: '2026-11-13', wid: 'dp-a', title: 'Pass A', kand: 'tungt', min: 50, vol: 1440, ts: 1763000000000,
        ex: [{ n: 'Bänkpress', sets: [['60', '8'], ['60', '8'], ['60', '6']], t: ['8', '8', '8'] }, { n: 'Sittande kabelrodd', sets: [['50', '10'], ['50', '10'], ['50', '10']], t: ['10', '10', '10'] }] },
        { type: 'styrka', date: '2026-11-20', wid: 'dp-b', title: 'Pass B', kand: 'lagom', min: 40, vol: 1080, ts: 1763600000000,
        ex: [{ n: 'Knäböj med skivstång', sets: [['60', '6'], ['60', '6'], ['60', '6']], t: ['6', '6', '6'] }] }];
      const { ctx, page, net, errs } = await open({ scheme, settings: { ...AI_ON, mode: 'program', lastProg: 'dp-a' }, lib: LIB, log: LOG,
        ai: (upp) => upp === 'forklara' ? { body: { resultat: { text: 'Förra gången kändes passet tungt, så vikten står still på bänkpressen idag.' } } } : null });
      const s0 = await page.evaluate(() => JSON.stringify({ lp: S.settings.lastProg, m: S.settings.mode, n: programNext().i, x: programNext().x }));
      await page.waitForTimeout(300); net.bg.length = 0; net.aiCalls.length = 0; net.userCalls.length = 0; 
      await page.evaluate(() => { S.settings.aiRad = null; setPlan(today(), 's'); go('idag'); render() }); await page.waitForTimeout(500);
      const F = net.bg.filter(c => c.body.uppgift === 'forklara');
      ok(F.length === 1 && F[0].body.underlag.sammanhang === 'program' && F[0].body.underlag.fakta.some(x => /Förra gången du körde passet: .*dagar sedan, 50 min/.test(x)) && F[0].body.underlag.fakta.some(x => /Det kändes tungt/.test(x)) && F[0].body.underlag.fakta.some(x => /Viktförslag för Bänkpress: /.test(x)), 'program: forklara får förra gången, känslan och viktförslaget');
      ok(!net.aiCalls.some(c => c.body.uppgift === 'bygg_pass'), 'program: AI bygger inga pass');
      const line = await page.evaluate(() => { const e = document.querySelector('.hero.pass [data-airad="program"]'); return e && !e.hidden ? e.textContent.replace(/\s+/g, ' ').trim() : '' });
      ok(/^Inför passet: Förra gången kändes passet tungt/.test(line), `program (${scheme}): raden "Inför passet" visas på Idag`);
      await page.evaluate(() => { const h = document.querySelector('.hero.pass,.hero.run'); if (h) h.scrollIntoView() }); await shot(page, 'b2-prog-' + scheme);
      await page.evaluate(() => showWorkout('dp-a')); await page.waitForTimeout(150);
      ok(/Inför passet: Förra gången kändes passet tungt/.test(await sheetText(page)), 'program: raden visas i passvyn');
      await page.evaluate(() => closeSheet());
      ok(s0 === await page.evaluate(() => JSON.stringify({ lp: S.settings.lastProg, m: S.settings.mode, n: programNext().i, x: programNext().x })), 'program: programmet, platsen och passet är oförändrade');
      allErrs.push(...errs); await ctx.close();
    }
  }


  // ================= Steg 3 =================
  if (STEP >= 3) {
    // --- 3.1 Anteckningar (utan AI) ---
    for (const scheme of ['light', 'dark']) {
      const { ctx, page, net, errs } = await open({ scheme, settings: { ...BASE, aiOffer: 'nej' }, log: OLD_LOG });
      const name = await page.evaluate(() => { const w = genCurrent(); startWorkout(w.i); return w.x[0][0] });
      await page.waitForTimeout(150);
      ok(!!(await page.$('[data-exnote]')) && !!(await page.$('[data-passnote]')), `pågående pass (${scheme}): fält för anteckning per övning och för passet`);
      ok(await page.$eval('[data-exnote]', t => t.maxLength === 200 && parseFloat(getComputedStyle(t).fontSize) >= 16), 'anteckningen: högst 200 tecken och minst 16 px');
      await page.click('.exnote summary');
      await page.fill(`[data-exnote="${name}"]`, 'Sätet på 4, smalt grepp');
      await page.fill('[data-passnote]', 'Fullt på gymmet');
      await page.evaluate(() => { active.sets.forEach(a => a.forEach(s => { s[0] = '20'; s[1] = '10'; s[2] = true })); renderActive() });
      ok(await page.inputValue(`[data-exnote="${name}"]`) === 'Sätet på 4, smalt grepp', 'anteckningen finns kvar när passet ritas om');
      await shot(page, 'b3-anteckning-' + scheme);
      await page.evaluate(() => finishWorkout()); await page.waitForTimeout(400);
      const L = await page.evaluate(() => S.log[S.log.length - 1]);
      ok(L.ex[0].note === 'Sätet på 4, smalt grepp' && L.note === 'Fullt på gymmet' && L.ex.slice(1).every(e => !('note' in e)), 'sparas i loggen som nya fält (bara där det finns text)');
      // Nästa gång samma övning dyker upp
      await page.evaluate(n => { closeSheet(); regW({ i: 't-nasta', p: 'GEN', t: 'Test', g: ['Ben'], x: [[n, '', '3 × 10', 'straight', '', '60 s', '', 0, 3, ['10', '10', '10']]] }); showWorkout('t-nasta') }, name);
      ok(/Förra gången: ”Sätet på 4, smalt grepp”/.test(await sheetText(page)), 'nästa gång: anteckningen visas i passvyn');
      await page.evaluate(() => { closeSheet(); startWorkout('t-nasta') }); await page.waitForTimeout(150);
      ok(/Förra gången: ”Sätet på 4, smalt grepp”/.test(await sheetText(page)) && await page.inputValue('[data-exnote]') === '', 'nästa gång: visas i pågående pass, nytt fält är tomt');
      await page.evaluate(() => { active = null; clearActive(); closeSheet() });
      // Loggat pass: visa och redigera
      await page.evaluate(ts => showStrengthLog(ts), L.ts); await page.waitForTimeout(100);
      ok(/Anteckning: Fullt på gymmet/.test(await sheetText(page)) && /Anteckning: Sätet på 4/.test(await sheetText(page)), 'loggat pass: anteckningarna visas');
      await page.evaluate(ts => editStrengthLog(ts), L.ts); await page.waitForTimeout(100);
      await page.fill('[data-senote="0"]', ''); await page.fill('[data-senote="1"]', 'Tung idag'); await page.fill('#seNote', 'Lugnt på gymmet');
      await page.click('[data-sesave]'); await page.waitForTimeout(200);
      const L2 = await page.evaluate(ts => S.log.find(l => l.ts === ts), L.ts);
      ok(!('note' in L2.ex[0]) && L2.ex[1].note === 'Tung idag' && L2.note === 'Lugnt på gymmet', 'loggat pass: anteckningar kan ändras, läggas till och tas bort');
      // Gammal logg utan anteckningar: redigera och spara ändrar inga fält
      const old = await page.evaluate(() => S.log.find(l => l.date === '2026-11-02').ts);
      await page.evaluate(ts => { closeSheet(); editStrengthLog(ts) }, old); await page.click('[data-sesave]'); await page.waitForTimeout(150);
      ok(await page.evaluate(ts => { const l = S.log.find(x => x.ts === ts); return !('note' in l) && l.ex.every(e => !('note' in e)) }, old), 'gammal logg: inga nya fält när den sparas utan anteckning');
      ok(net.aiCalls.length === 0, 'anteckningar utan AI: inga anrop');
      allErrs.push(...errs); await ctx.close();
    }
    // Med AI: anteckningarna följer med i underlaget
    {
      const LOG = [...OLD_LOG, { type: 'styrka', date: await (async () => { const d = new Date(); d.setDate(d.getDate() - 3); return d.toISOString().slice(0, 10) })(), title: 'Ben', ts: 1765000000000, vol: 600, min: 30,
        ex: [{ n: 'Benpress', sets: [['100', '10']], note: 'Fötterna högt på plattan' }] }];
      const { ctx, page, net, errs } = await open({ settings: AI_ON, log: LOG });
      const A = await page.evaluate(() => aiPassUnderlag('ben', null, 30).anteckningar);
      ok(Array.isArray(A) && A.some(a => a.n === 'Benpress' && a.text === 'Fötterna högt på plattan'), 'med AI: senaste anteckningarna skickas till bygg_pass');
      allErrs.push(...errs); await ctx.close();
    }

    // --- 3.2 Foto blir program ---
    {
      const a = await open({ settings: { ...BASE, aiOffer: 'nej' }, lib: LIB });
      await a.page.evaluate(() => { go('bibliotek'); passTab = 'plan'; render() }); await a.page.waitForTimeout(100);
      ok(!(await a.page.$('[data-aiimg]')), 'utan AI: ingen bildinläsning under Ditt upplägg');
      allErrs.push(...a.errs); await a.ctx.close();
    }
    const SVAR = { body: { resultat: { lasbart: true, pass: [
      { ovningar: [{ namn: 'Bänkpress', namn_i_bilden: 'Bench press', set: 4, reps: '8', vila: '90 s', tempo: '3:1:1:0' }, { namn: null, namn_i_bilden: 'Kabelcross högt', set: null, reps: '12', vila: null, tempo: null }] },
      { ovningar: [{ namn: 'Knäböj med skivstång', namn_i_bilden: 'Squat', set: 5, reps: '5', vila: '3 min', tempo: null }] }] }, kvot: { anvant: 6, max: 40 } } };
    for (const scheme of ['light', 'dark']) {
      const { ctx, page, net, errs } = await open({ scheme, settings: { ...AI_ON, mode: 'program', lastProg: 'dp-a' }, lib: LIB, log: OLD_LOG, ai: (upp) => upp === 'tolka_program' ? SVAR : null });
      const png = Buffer.from((await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 2400; c.height = 1200; const g = c.getContext('2d'); g.fillStyle = '#eee'; g.fillRect(0, 0, 2400, 1200); g.fillStyle = '#111'; g.font = '80px sans-serif'; g.fillText('Bench press 4x8', 100, 200); return c.toDataURL('image/png') })).split(',')[1], 'base64');
      const upload = async () => { await page.evaluate(() => { closeSheet(); go('bibliotek'); passTab = 'plan'; render() }); await page.setInputFiles('[data-aiimg]', { name: 'program.png', mimeType: 'image/png', buffer: png }); await page.waitForTimeout(900) };
      const s0 = await page.evaluate(() => JSON.stringify({ lp: S.settings.lastProg, m: S.settings.mode, seq: DP_SEQ.map(w => w.i) }));
      await page.waitForTimeout(300); net.bg.length = 0; net.aiCalls.length = 0; net.userCalls.length = 0;
      await upload();
      const call = net.userCalls.find(c => c.body.uppgift === 'tolka_program'), B = call && call.body.underlag;
      ok(B && B.bild.media_type === 'image/jpeg' && B.bild.data.length < 1300000 && B.ovningar.includes('Bänkpress') && B.ovningar.includes('Egen maskinpress') && B.datum, `bild (${scheme}): skickas som JPEG med övningslistan`);
      const dim = B && await page.evaluate(async d => { const i = new Image(); i.src = 'data:image/jpeg;base64,' + d; await i.decode(); return [i.naturalWidth, i.naturalHeight] }, B.bild.data);
      ok(dim && dim[0] === 1600 && dim[1] === 800, `bilden skalas ner i webbläsaren (${dim})`);
      ok(B && !JSON.stringify(call.body).includes(USER.email) && !JSON.stringify(call.body).includes(USER.id), 'bild: ingen e-post eller användar-id');
      const st = await sheetText(page);
      ok(!!(await page.$('#sheetBody img.aiimg')) && /Kolla passet innan du sparar/.test(st) && /I bilden: Bench press/.test(st), 'granskning: bilden överst och tolkningen under');
      const titles = await page.$$eval('[data-imgt]', x => x.map(i => i.value));
      ok(titles.length === 2 && titles.every(t => /^Pass [AB]( – |$)/.test(t)), `neutrala titlar som appen föreslår (${titles.join(' | ')})`);
      ok(await page.$eval('[data-imgf="0:1:set"]', i => i.classList.contains('fill') && i.placeholder === 'fyll i') && await page.inputValue('[data-imgf="0:0:tempo"]') === '3:1:1:0' && await page.inputValue('[data-imgf="0:1:tempo"]') === '', 'oläsbart markeras "fyll i", tempo bara där det står');
      await page.evaluate(() => { const h = document.querySelector('#sheetBody img.aiimg'); if (h) h.scrollIntoView() }); await shot(page, 'b3-bild-' + scheme);
      // Avbryt: ingenting sparas
      await page.click('.sticky [data-close]'); await page.waitForTimeout(150);
      const evs = () => page.evaluate(() => evLoad(EV_K).filter(e => e.h === 'ai_forslag').map(e => [e.f1, e.f2, e.f3].join()));
      ok(net.libWrites.length === 0 && await page.evaluate(() => !Object.values(WBYID).some(w => w.p === 'EGEN')) && (await evs()).includes('forkastat,program,bild'), 'Avbryt: ingenting sparas, förslaget loggas som förkastat');
      // Igen: ändra och spara
      await upload();
      await page.click('[data-imgsave]'); await page.waitForTimeout(150);
      ok(net.libWrites.length === 0 && !!(await page.$('[data-imgsave]')), 'tomma set stoppar sparandet');
      await page.fill('[data-imgf="0:1:set"]', '3'); await page.fill('[data-imgt="1"]', 'Benpass');
      await page.click('[data-imgadd="1"]'); await page.fill('[data-imgf="1:1:n"]', 'Benpress'); await page.fill('[data-imgf="1:1:set"]', '3'); await page.fill('[data-imgf="1:1:reps"]', '10');
      await page.click('[data-imgrm="0:1"]'); await page.click('[data-imgadd="0"]');
      await page.fill('[data-imgf="0:1:n"]', 'Kabelcross högt'); await page.fill('[data-imgf="0:1:set"]', '3'); await page.fill('[data-imgf="0:1:reps"]', '12');
      await page.click('[data-imgsave]'); await page.waitForTimeout(400);
      const lib = net.lib, E = lib && lib.workouts.filter(w => w.p === 'EGEN');
      ok(net.libWrites.length === 1 && lib.programs.some(p => p.k === 'EGEN') && lib.workouts.filter(w => w.p === 'DP').length === 2 && E.length === 2, 'sparat i det privata biblioteket, det egna programmet finns kvar');
      ok(E && E[0].x[0][0] === 'Bänkpress' && E[0].x[0][4] === '3:1:1:0' && E[0].x[0][8] === 4 && E[0].x[0][5] === '90 s' && E[0].x[1][0] === 'Kabelcross högt' && E[0].x[1][4] === '' && E[1].t === 'Benpass' && E[1].x.length === 2 && E[1].x[0][5] === '3 min', 'raderna blir pass: namn, set, reps, vila och tempo som granskat');
      ok((await evs()).includes('andrat,program,bild') && /Passen är sparade/.test(await sheetText(page)), 'sparat: loggas som ändrat, valen visas');
      const id0 = E && E[0].i;
      await page.click(`[data-imgprog="${id0}"]`); await page.waitForTimeout(400);
      const dp = net.lib.workouts.filter(w => w.p === 'DP');
      ok(net.libWrites.length === 2 && dp.length === 3 && dp[2].x[0][0] === 'Bänkpress' && await page.evaluate(() => DP_SEQ[DP_SEQ.length - 1].x[0][0] === 'Bänkpress' && S.settings.lastProg === 'dp-a'), 'Lägg till i mitt program: sist i programmet, platsen oförändrad');
      ok(s0 !== await page.evaluate(() => JSON.stringify({ lp: S.settings.lastProg, m: S.settings.mode, seq: DP_SEQ.map(w => w.i) })) && await page.evaluate(() => S.settings.mode === 'program' && programNext().i === 'dp-b'), 'programmets ordning och nästa pass oförändrade');
      await page.click(`[data-start="${id0}"]`); await page.waitForTimeout(200);
      ok(await page.evaluate(id => !!active && active.wid === id, id0), 'Starta: det inlästa passet startar direkt');
      await page.evaluate(() => { active = null; clearActive(); closeSheet() });
      allErrs.push(...errs); await ctx.close();
    }
    // Oläsbar bild, kvot slut och serverfel: inget sparas, lugn rad
    {
      const { ctx, page, net, errs } = await open({ settings: AI_ON, log: OLD_LOG });
      const png = Buffer.from((await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 300; c.height = 300; return c.toDataURL('image/png') })).split(',')[1], 'base64');
      for (const [name, resp, re] of [['oläsbar bild', { body: { resultat: { lasbart: false, pass: [] } } }, /gick inte att läsa något träningspass/], ['kvot slut', { status: 429, body: { fel: 'kvot_slut', kvot: { anvant: 40, max: 40 } } }, /slut – nya finns på måndag/],
        ['serverfel', { status: 502, body: { fel: 'serverfel' } }, /fungerade inte just nu/], ['inget nät', { abort: true }, /Ingen anslutning/]]) {
        net.ai = (upp) => upp === 'tolka_program' ? resp : null;
        await page.evaluate(() => { closeSheet(); go('bibliotek'); passTab = 'plan'; render() });
        await page.setInputFiles('[data-aiimg]', { name: 'x.png', mimeType: 'image/png', buffer: png }); await page.waitForTimeout(600);
        ok(re.test(await page.textContent('[data-aiimgbox] .aimsg')) && !(await page.evaluate(() => $('#sheet').classList.contains('open'))) && net.libWrites.length === 0, `bild, ${name}: lugn rad, inget sparas`);
      }
      // Schemaläget utan bibliotek fortsätter som förut efter första inlästa passet
      net.ai = (upp) => upp === 'tolka_program' ? SVAR : null;
      await page.evaluate(() => { S.settings.mode = 'program'; closeSheet(); go('bibliotek'); passTab = 'plan'; render() });
      const gen0 = await page.evaluate(() => S.settings.mode === 'program' && !WORKOUTS.length);
      await page.setInputFiles('[data-aiimg]', { name: 'x.png', mimeType: 'image/png', buffer: png }); await page.waitForTimeout(600);
      await page.fill('[data-imgf="0:1:set"]', '3'); await page.click('[data-imgsave]'); await page.waitForTimeout(400);
      ok(gen0 && net.libWrites.length === 1 && net.lib.programs.length === 1 && await page.evaluate(() => S.settings.mode === 'gen' && genCurrent().p === 'GEN'), 'utan bibliotek: schemaläget gäller som förut efter första inlästa passet');
      allErrs.push(...errs); await ctx.close();
    }
  }

  // --- befintlig användare med äldre data och eget program ---
  for (const scheme of ['light', 'dark']) {
    const old = { ...BASE, mode: 'program', lastProg: 'dp-a', goals: ['styrka'], goal: 'styrka' };
    const { ctx, page, net, errs } = await open({ scheme, settings: old, log: OLD_LOG, lib: LIB });
    const snap = () => page.evaluate(() => JSON.stringify({ m: S.settings.mode, lp: S.settings.lastProg, g: S.settings.goals, mal: 'mal' in S.settings, ai: 'ai' in S.settings, l: S.log }));
    const s0 = await snap();
    for (const t of ['idag', 'kost', 'vecka', 'bibliotek', 'framsteg', 'jag', 'idag']) { await page.evaluate(t => go(t), t); await page.waitForTimeout(100) }
    ok(s0 === await snap() && net.aiCalls.length === 0, `befintlig användare med eget program (${scheme}): inget ändras, inga anrop`);
    allErrs.push(...errs); await ctx.close();
  }

  ok(allErrs.length === 0, 'inga JS-fel' + (allErrs.length ? ': ' + allErrs.slice(0, 4).join(' | ') : ''));
  await browser.close(); srv.close();
  let fail = 0; out.forEach(([c, m]) => { console.log((c ? 'OK  ' : 'FEL ') + m); if (!c) fail++ });
  console.log(fail ? `${fail} FEL av ${out.length}` : `ALLA OK (${out.length} kontroller)`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
