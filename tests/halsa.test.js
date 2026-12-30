// Min hälsa: läsa in en undersökning, granska, förslag, kostvanor. Mockad Supabase och mockad serverfunktion, 390 px.
// Alla värden och personuppgifter här är påhittade. Kör: python src/build.py && node tests/halsa.test.js
const path = require('path'), zlib = require('zlib');
const { chromium } = require('playwright');
const { serve, makeOpen } = require('./ai-harness');
const SHOTS = process.env.AI_SHOTS || '';
const BASE = { onb: { preset: true }, strength: 3, cardio: 1, stepGoal: 8000, moveGoal: 6, theme: 'auto', sound: false, mode: 'gen', level: 2, equip: 'gym', minutes: 45, aiOffer: 'nej', ai: { on: true, consentAt: 1 } };
const PA = { ...BASE, halsaPa: true }, SAM = { ...PA, halsaAi: { on: true, consentAt: 1 } };

/* Minimal zip-skrivare (deflate och lagrad). */
function zip(files) {
  const L = [], C = []; let off = 0;
  for (const [n, data, store] of files) {
    const name = Buffer.from(n), raw = Buffer.from(data), z = store ? raw : zlib.deflateRawSync(raw), h = Buffer.alloc(30), c = Buffer.alloc(46), crc = zlib.crc32 ? zlib.crc32(raw) : 0;
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(store ? 0 : 8, 8); h.writeUInt32LE(crc, 14); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(name.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 6); c.writeUInt16LE(store ? 0 : 8, 10); c.writeUInt32LE(crc, 16); c.writeUInt32LE(z.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(off, 42);
    L.push(h, name, z); C.push(c, name); off += 30 + name.length + z.length;
  }
  const cd = Buffer.concat(C), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat([...L, cd, e]);
}
/* Samma zip-filer som i verkligheten: gjorda av ett fristående zip-program, AES-256 respektive den äldre krypteringen. Lösenord: Hemligt-1 */
const LAST = { aes: Buffer.from('UEsDBBQAAQBjAIimm10AAAAATwAAADIAAAAQAAsAZXhwb3J0L2xhYmIuanNvbgGZBwACAEFFAwgA9yhx7raZ9E9PFGTkGcr8a6vA4eqE5+RaKuBJvABf5SwkytxlFkRM/k4icIKrCKPkFO3sKdjdbrOSOf1DhmU1PUF4OMlqrsyzSK228Cc7sVBLAQIUAxQAAQBjAIimm10AAAAATwAAADIAAAAQAAsAAAAAAAAAAACAAQAAAABleHBvcnQvbGFiYi5qc29uAZkHAAIAQUUDCABQSwUGAAAAAAEAAQBJAAAAiAAAAAAA', 'base64'), gammal: Buffer.from('UEsDBAoACQAAAImmm12W8NmLPQAAADEAAAAJABwAbGFiYi5qc29uVVQJAAOBejFrY3oxa3V4CwABBAAAAAAEAAAAAOBLzotJossw7mI0rGNMrgxqbDYyDs/RmpLjjorPYQ8pxlfKavLKP6TlwcMqJtdfq5wd4J8PshFdwnwndoBQSwcIlvDZiz0AAAAxAAAAUEsBAh4DCgAJAAAAiaabXZbw2Ys9AAAAMQAAAAkAGAAAAAAAAQAAAKSBAAAAAGxhYmIuanNvblVUBQADgXoxa3V4CwABBAAAAAAEAAAAAFBLBQYAAAAAAQABAE8AAACQAAAAAAA=', 'base64') };
const LABB = JSON.stringify({ patient: { firstName: 'Testina', lastName: 'Provsson', personnummer: '19800229-1234', email: 'testina@example.com' }, id: 'abc-123',
  results: [{ name: 'Testvärde A', value: 4.25, unit: 'mmol/L', low: 2, high: 3, date: '2025-03-04' }, { name: 'Testvärde A', value: 3.5, unit: 'mmol/L', low: 2, high: 3, date: '2024-03-01' }], ecg: Array.from({ length: 500 }, (_, i) => i) });
const JOURNAL = 'Patient: Testina Provsson\nPnr 800229-1234, tel 070-123 45 67\nTestina rör sig lite på jobbet. Gå gärna efter lunch.';
const EXPORT = zip([['export/labb.json', LABB], ['export/journal.txt', JOURNAL], ['export/bokningar.json', '{"bokning":1}'], ['export/inre.zip', zip([['transkription.txt', 'Samtal om vardagen.']]), true], ['export/okand.bin', 'x']]);
const V = (namn, varde, extra = {}) => ({ namn, varde, text: null, enhet: 'mmol/L', ref_min: 2, ref_max: 3, datum: '2025-03-04', grupp: 'blodfetter', ...extra });
const svar = resultat => ({ body: { resultat, kvot: { anvant: 4, max: 40 } } });
const AI = (u, U) => {
  if (u === 'tolka_undersokning') return U.del === 'matvarden'
    ? svar({ lasbart: true, datum: '2025-03-04', varden: [V('Testvärde A', 4.25), V('Testvärde A', 3.5, { datum: '2024-03-01' }), V('Påhittat', 77.7, { ref_min: null, ref_max: 88 }), V('Testfynd', null, { text: 'normalt', enhet: '', grupp: 'hud', ref_min: null, ref_max: null })], rad: [] })
    : svar({ lasbart: true, datum: '2025-03-04', varden: [], rad: [{ text: 'Gå gärna efter lunch.', omrade: 'vardag' }, { text: 'Kontakta läkare.', omrade: 'vardag' }] });
  if (u === 'foresla_halsa') return svar({ fokus: [{ omrade: 'fetter', darfor: 'Testvärde A är 4,25.' }, { omrade: 'vardagsrorelse', darfor: 'Du blir 99 % piggare.' }],
    andringar: [{ id: 'lopning_upp', fokus: 'fetter', darfor: 'Mer löpning.' }, { id: 'stund_lunch', fokus: 'vardagsrorelse', darfor: 'Rådet att gå efter lunch.' }, { id: 'vana_fisk', fokus: 'fetter', darfor: 'Bra fetter.' }, { id: 'vana_notter', fokus: 'fetter', darfor: 'Bra fetter.' }, { id: 'vana_salt', fokus: 'fetter', darfor: 'x' }, { id: 'hittepa', fokus: 'fetter', darfor: 'x' }] });
  return null;
};
(async () => {
  const srv = await serve(), browser = await chromium.launch(), out = [], ok = (c, m) => out.push([!!c, m]), allErrs = [];
  const open0 = makeOpen(browser, `http://localhost:${srv.address().port}/`), open = async o => { const x = await open0(o); x.page.setDefaultTimeout(4000); return x };
  const shot = async (p, n, full) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: !!full }) };
  const sheet = p => p.evaluate(() => document.getElementById('sheetBody').textContent.replace(/\s+/g, ' '));
  const jag = p => p.evaluate(() => (document.querySelector('details[data-sec="h"]') || { textContent: '' }).textContent.replace(/\s+/g, ' '));
  const W = (p, ms = 250) => p.waitForTimeout(ms);
  const oppnaJag = p => p.evaluate(() => { setOpen.add('h'); ['us', 'forslag', 'integritet', 'o-fetter', 'o-kondition', 'o-vardagsrorelse'].forEach(k => hOpen.add(k)); go('jag'); render() });

  { // Avstängt som förval: inget syns
    const { ctx, page, net, errs } = await open({ settings: BASE });
    await oppnaJag(page); ok(!(await page.$('[data-sec="h"]')), 'av som förval: Min hälsa syns inte');
    await page.evaluate(() => go('idag')); ok(!(await page.$('[data-vanor]')), 'av som förval: inga kostvanor på Idag');
    ok(await page.evaluate(() => !('halsaPa' in S.settings) && !('vanor' in S.settings)), 'av som förval: inga nya fält'); ok(!net.userCalls.length, 'inga anrop');
    allErrs.push(...errs); await ctx.close();
  }
  { // Länken slår på delen
    const { ctx, page, errs } = await open({ settings: BASE, hash: '#min-halsa' }); await W(page, 500);
    ok(await page.evaluate(() => S.settings.halsaPa === true && location.hash === '' && tab === 'jag'), 'länken #min-halsa slår på delen'); ok(/Lägg till undersökning eller egen text/.test(await jag(page)), 'och öppnar Jag → Min hälsa');
    allErrs.push(...errs); await ctx.close();
  }
  for (const scheme of ['light', 'dark']) { // Hela flödet
    const { ctx, page, net, errs } = await open({ scheme, settings: PA, ai: AI }); await oppnaJag(page); await W(page); await shot(page, `jag-tom-${scheme}`);
    await page.click('[data-hstart]'); await page.setInputFiles('[data-hfil]', { name: 'export.zip', mimeType: 'application/zip', buffer: EXPORT }); await W(page, 500);
    const t = await sheet(page); ok(/Mätvärden/.test(t) && /Journal/.test(t) && /Transkriptioner/.test(t) && /Övriga filer/.test(t) && !/Välj vad som.*Bilder/.test(t.split('Visa filerna')[0]), 'zip (även i zip) delas upp i delar');
    ok(/1 fil av okänd typ/.test(t), 'okänd filtyp sägs till om'); ok(!net.userCalls.length, 'inget skickas när filen väljs');
    ok(await page.$eval('[data-hdel="matvarden"]', x => x.checked) && !(await page.$eval('[data-hdel="journal"]', x => x.checked)), 'bara mätvärden är förvalt');
    ok(await page.$eval('[data-hlas]', b => b.disabled), 'utan samtycke går det inte att läsa in');
    await page.check('[data-hdel="journal"]'); await page.check('#sheet [data-hsam]'); await W(page); await shot(page, `valj-${scheme}`, true);
    ok(await page.evaluate(() => S.settings.halsaAi.on), 'eget samtycke sparas');
    await page.click('[data-hlas]'); await W(page, 900);
    ok(net.userCalls.length === 2 && net.userCalls.map(c => c.body.underlag.del).join() === 'matvarden,journal', 'bara valda delar skickas');
    const skickat = JSON.stringify(net.userCalls.map(c => c.body)); ok(!/Testina|Provsson|0229|example\.com|123 45 67|abc-123/i.test(skickat), 'namn, personnummer, e-post och telefon är borttagna'); ok(!/ecg/.test(skickat) && /4\.25/.test(skickat), 'råa mätserier skickas inte, värdena gör det');
    const g = await sheet(page); await shot(page, `granska-${scheme}`, true);
    ok(/Testvärde A/.test(g) && /Referens 2–3/.test(g) && /Testfynd/.test(await page.evaluate(() => document.getElementById('sheetBody').textContent)), 'granskning visar värden och referens');
    const f = await page.$$eval('.hrow input', L => L.map(x => [x.value, x.placeholder])); ok(f.some(x => x[0] === '4,25') && f.some(x => x[0] === '' && x[1] === 'fyll i') && !/88/.test(g), 'siffra som inte finns i filen lämnas tom');
    ok(/Gå gärna efter lunch/.test(g) && !/läkare/i.test(g), 'råd visas, vårdhänvisning sållas bort'); ok(!net.halsaWrites.length, 'inget sparat före Spara');
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= 390 && document.getElementById('sheet').scrollWidth <= 390), 'ryms på 390 px');
    ok(await page.$$eval('.hrow .grow', L => L.every(x => x.offsetWidth >= 90)), 'mätvärdets namn får plats bredvid fältet');
    if (SHOTS) { await page.setViewportSize({ width: 390, height: 1500 }); await shot(page, `granska-hel-${scheme}`); await page.setViewportSize({ width: 390, height: 844 }) }
    ok(await page.$$eval('#sheetBody input[type=text],#sheetBody input[type=date]', L => L.every(x => parseFloat(getComputedStyle(x).fontSize) >= 16 || x.offsetParent === null)), 'fält minst 16 px');
    await page.fill('[data-hv="2"]', '5,5'); await page.click('[data-hspara]'); await W(page, 900);
    ok(net.halsa.us.length === 2 && net.halsa.us.map(u => u.datum).sort().join() === '2024-03-01,2025-03-04', 'två år blir två undersökningar');
    ok(net.halsa.us.find(u => u.datum === '2025-03-04').varden.some(x => x.v === 5.5), 'komma i egen rättning fungerar');
    const P = net.halsa.plan; ok(P && P.fokus.length === 2 && P.fokus[0].d && P.fokus[1].d === '', 'motivering med påhittad siffra visas inte');
    ok(P.andr.map(a => a.id).join() === 'lopning_upp,stund_lunch,vana_fisk,vana_notter', 'bara appens egna ändringar och högst två kostvanor');
    const fu = net.userCalls[2].body.underlag; ok(fu.varden.find(x => x.namn === 'Testvärde A').forra === '3,5 mmol/L (2024)', 'förra mätningen följer med'); 
    ok(await page.evaluate(() => S.settings.cardio === 1 && !S.settings.vanor && !(S.settings.anchors || []).length), 'inget ändras innan man godkänt'); if (SHOTS) { await page.setViewportSize({ width: 390, height: 2300 }); await W(page); await shot(page, `forslag-${scheme}`, true); await page.setViewportSize({ width: 390, height: 844 }) }
    await page.click('[data-hja="lopning_upp"]'); await W(page); ok(await page.evaluate(() => S.settings.cardio === 2 && weekTemplate().filter(x => x === 'r').length === 2), 'godkänt löppass ändrar veckan');
    await page.click('[data-hja="stund_lunch"]'); await W(page); ok(await page.evaluate(() => S.settings.anchors[0].id === 'efterlunch' && S.settings.anchors[0].kind === 'gang'), 'godkänd stund läggs till');
    await page.click('[data-hja="vana_fisk"]'); await W(page); await page.click('[data-hnej="vana_notter"]'); await W(page); ok(!/nötter/i.test(await jag(page)) && !(await page.$('[data-hnytt]')), 'överhoppat förslag försvinner');
    await page.click('[data-hangra="lopning_upp"]'); await W(page); ok(await page.evaluate(() => S.settings.cardio === 1) && !(await page.$('[data-hnytt]')), 'Sluta med det här återställer, och förslaget kommer inte tillbaka');
    await page.evaluate(() => { S.settings.anchors = [{ ...S.settings.anchors[0], time: '13:15' }] }); await page.click('[data-hangra="stund_lunch"]'); await W(page); ok(await page.evaluate(() => S.settings.anchors[0].time === '13:15'), 'Ångra rör inte det man själv ändrat');
    await page.evaluate(() => go('idag')); await W(page); await page.click('[data-vana="fisk"]'); await W(page); await page.evaluate(() => document.querySelector('[data-vanor]').scrollIntoView({ block: 'center' })); await shot(page, `idag-${scheme}`);
    ok(await page.evaluate(() => S.days[today()].vanor.fisk === 1) && /1 av 2 dagar/.test(await page.textContent('[data-vanor]')), 'kostvana bockas av med ett tryck');
    ok(await page.evaluate(() => { const a = dayFloor(today()).ok; const s = JSON.parse(JSON.stringify(S.days[today()])); delete S.days[today()].vanor; const b = dayFloor(today()).ok; S.days[today()] = s; return a === b }), 'kostvanor påverkar inte dagens golv');
    await page.click('[data-vana="fisk"]'); await W(page); ok(await page.evaluate(() => !S.days[today()].vanor.fisk), 'och går att ångra');
    const lokalt = await page.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(S)); ok(!/Testvärde|4\.25|efter lunch\./.test(lokalt), 'hälsovärden ligger inte på telefonen eller i säkerhetskopian');
    ok(!/Testvärde/.test(JSON.stringify(net.ev)) && !net.writes.some(w => /Testvärde/.test(w) && !/"doc":"halsa"/.test(w)), 'och inte i statistik eller andra dokument');
    await oppnaJag(page); await page.click('[data-hvisa]'); await W(page); ok(/3,5 mmol\/L 2024/.test(await sheet(page)), 'undersökningen visar förra värdet'); await shot(page, `visa-${scheme}`, true); await page.click('[data-close]');
    await W(page); await page.click('[data-hrensa]'); ok(net.halsa, 'ett tryck tar inte bort'); await page.click('[data-hrensa]'); await W(page); ok(!net.halsa && await page.evaluate(() => !HALSA.us.length), 'andra trycket tar bort allt');
    allErrs.push(...errs); await ctx.close();
  }
  { // Egen text i stället för fil
    const ART = { id: 'gammal', titel: 'Kontroll', datum: '2025-12-01', ts: 1, varden: [{ n: 'Testvärde B', v: 7, t: null, e: 'x', lo: null, hi: null, g: 'blod' }], rad: [] };
    const svarar = (u, U) => u === 'tolka_undersokning' ? svar({ lasbart: true, datum: null, varden: [V('Testvärde A', 4.4, { datum: null, ref_min: null, ref_max: null })], rad: [{ text: 'AI:ns omskrivning.', omrade: 'vardag' }] }) : AI(u, U);
    const { ctx, page, net, errs } = await open({ settings: PA, halsa: { v: 1, us: [ART], plan: null }, ai: svarar }); await oppnaJag(page); await page.click('[data-hstart]'); await W(page); await shot(page, 'egen-tom');
    ok(!(await page.isVisible('[data-hgodk]')) && await page.$eval('[data-hlas]', b => b.disabled), 'tomt: inget att godkänna och Läs in är avstängd');
    await page.click('[data-hegen]'); await page.keyboard.type('Testvärde A 4,4. Jag heter Test, tel 070-123 45 67.\nJag sover dåligt sedan 2 veckor.');
    ok(await page.evaluate(() => document.activeElement.matches('[data-hegen]')) && await page.isVisible('[data-hgodk]'), 'fältet behåller fokus och samtycket visas');
    ok(await page.$eval('[data-hlas]', b => b.disabled) && !net.userCalls.length, 'egen text kräver också samtycke'); await page.check('#sheet [data-hsam]'); await W(page);
    ok(/2 veckor/.test(await page.inputValue('[data-hegen]')) && !(await page.$eval('[data-hlas]', b => b.disabled)), 'texten finns kvar efter samtycket'); await shot(page, 'egen-ljust');
    await page.fill('[data-hegen]', ''); ok(await page.$eval('[data-hlas]', b => b.disabled), 'tömd text stänger av Läs in'); await page.fill('[data-hegen]', 'Testvärde A 4,4. Ring 070-123 45 67.\nJag sover dåligt sedan 2 veckor.');
    await page.click('[data-hlas]'); await W(page, 600); const u = net.userCalls[0].body.underlag; ok(net.userCalls.length === 1 && u.fil === null && /sover dåligt/.test(u.text) && !/123 45/.test(u.text), 'bara texten skickas, utan telefonnummer');
    const g = await sheet(page); ok(/Jag sover dåligt sedan 2 veckor/.test(g) && !/omskrivning/.test(g), 'egna ord behålls ordagrant'); ok(await page.inputValue('.hrow input') === '4,4', 'värdet i texten läses av'); await shot(page, 'egen-granska');
    await page.click('[data-hspara]'); await W(page, 700); ok(net.halsa.us.length === 2 && net.halsa.us.some(x => x.rad.some(r => /sover dåligt/.test(r.t))), 'egen text sparas');
    const fu = net.userCalls[1].body.underlag; ok(fu.varden.length === 2 && fu.varden.some(x => /7 x \(mätt 2025\)/.test(x.varde)) && fu.rad.some(r => /sover/.test(r)), 'förslagen väger ihop egen text med tidigare undersökning');
    allErrs.push(...errs); await ctx.close();
  }
  { // Översikten: gamla godkännanden döljs, allt utom områdena är hopfällt, lägga till syns direkt
    const x = (id, k, v, f, st, text) => ({ id, k, v, f, st, text, d: '', fore: null }), us = [{ id: 'a', titel: 'T', datum: '2025-03-04', ts: 1, varden: [], rad: [] }];
    const plan = { ts: 1, fokus: [{ o: 'fetter', d: 'Mer omättat fett.' }, { o: 'kondition', d: '' }], andr: [x('lopning_upp', 'cardio', 3, 'kondition', 'ja', 'Löppass per vecka: 2 blir 3'), x('lopning_lugn', 'runStyle', 'lugnt', 'kondition', 'ja', 'Löpningen börjar'), x('vana_rapsolja', 'vana', 'rapsolja', 'fetter', 'ja', 'Kostvana: Olja'), x('vana_fullkorn', 'vana', 'fullkorn', 'jamn_energi', 'ja', 'Kostvana: Fullkorn'), x('stund_lunch', 'stund', { id: 'efterlunch', label: 'efter lunch', time: '12:45', kind: 'gang' }, 'fetter', 'ny', 'Gångpaus varje dag efter lunch'), x('steg_upp', 'stepGoal', 9000, 'fetter', 'ny', 'Stegmål per dag: 8 000 blir 9 000')] };
    const { ctx, page, net, errs } = await open({ settings: { ...SAM, cardio: 2, runStyle: 'lugnt', vanor: [{ id: 'rapsolja', fran: '2025-03-05' }] }, halsa: { v: 1, us, plan } });
    await page.evaluate(() => { setOpen.add('h'); go('jag') }); await W(page); const t = await jag(page);
    ok(/Första löppasset i veckan är lugnt/.test(t) && /Olja i stället för smör/.test(t), 'det som gäller visas under sitt område'); ok(!/2 blir 3|Löppass per vecka|Fullkorn/.test(t), 'godkännanden som inte gäller längre visas inte');
    ok(net.halsa.plan.andr.length === 6 && !net.halsaWrites.length, 'och sparad data rörs inte'); ok(await page.isVisible('[data-hstart]') && !(await page.isVisible('[data-hvisa]')) && !(await page.isVisible('[data-hsam]')), 'lägga till syns direkt, resten är hopfällt');
    ok(/2 nya förslag/.test(t) && await page.$$eval('[data-hja]', L => L.length === 1), 'nya förslag visas ett i taget'); await page.click('[data-hnej]'); await W(page); ok(await page.$('[data-hja="steg_upp"]'), 'nästa förslag kommer fram');
    await page.click('[data-hopen="o-fetter"]>summary'); await W(page); await page.evaluate(() => render()); ok(await page.isVisible('[data-hangra="vana_rapsolja"]'), 'öppnat område ligger kvar öppet när sidan ritas om');
    await page.click('[data-hangra="vana_rapsolja"]'); await W(page); ok(await page.evaluate(() => !S.settings.vanor.length), 'sluta tar bort vanan'); await page.click('#toast .toastbtn'); await W(page); ok(await page.evaluate(() => S.settings.vanor[0].id === 'rapsolja') && /Olja i stället/.test(await jag(page)), 'och går att ångra');
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= 390), 'översikten ryms på 390 px'); allErrs.push(...errs); await ctx.close();
  }
  for (const typ of ['aes', 'gammal']) { // Lösenordsskyddad zip
    const { ctx, page, net, errs } = await open({ settings: SAM, scheme: typ === 'aes' ? 'light' : 'dark', ai: AI }); await oppnaJag(page); await page.click('[data-hstart]');
    await page.setInputFiles('[data-hfil]', { name: 'export.zip', mimeType: 'application/zip', buffer: LAST[typ] }); await W(page, 300); await shot(page, 'last-' + typ);
    ok(await page.isVisible('[data-hlosen]') && !(await page.$('[data-hdel]')), `låst zip (${typ}): appen frågar efter lösenordet`);
    await page.fill('[data-hlosen]', 'fel'); await page.click('[data-hupp]'); await W(page, 300); ok(/Lösenordet stämmer inte/.test(await sheet(page)) && await page.isVisible('[data-hlosen]'), `låst zip (${typ}): fel lösenord går att rätta`);
    await page.fill('[data-hlosen]', 'Hemligt-1'); await page.press('[data-hlosen]', 'Enter'); await W(page, 400); ok(!(await page.$('[data-hlosen]')) && await page.$('[data-hdel="matvarden"]'), `låst zip (${typ}): öppnas med rätt lösenord`);
    await page.click('[data-hlas]'); await W(page, 600); const c = JSON.stringify(net.userCalls.map(x => x.body)); ok(/4\.25/.test(c) && !/Hemligt/.test(c + await page.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(S))), `låst zip (${typ}): innehållet läses, lösenordet skickas och sparas aldrig`);
    allErrs.push(...errs); await ctx.close();
  }
  for (const scheme of ['light', 'dark']) { // Stor export med strukturerade mätvärden och rådata
    const iv = (a, b, l) => ({ Start: { Value: a }, End: { Value: b }, RiskLevel: l }), mt = (MetricName, ts, dims, extra = {}) => ({ MetricName, TimestampStart: ts + 'T08:00:00.000Z', Dimensions: Object.entries(dims).map(([Name, [Value, Unit]]) => ({ Name, Value, DisplayValue: null, Unit })), RiskRanges: [], Annotations: {}, ...extra });
    const M = [mt('bloodwork.ldl', '2025-03-04', { 'source.unverified': [9.9, 'mmol/L'], value: [4.2512, 'mmol/L'] }, { RiskRanges: [{ DimensionName: 'value', Country: 'US', RiskIntervals: [iv(0, 1, 'Normal')] }, { DimensionName: 'value', Country: 'SE', RiskIntervals: [iv(null, 2, 'Optimal'), iv(2, 3, 'Normal'), iv(3, null, 'Risk')] }] }),
      mt('unverified.bloodwork.ldl', '2025-03-04', { value: [8.8, 'mmol/L'] }), mt('bloodwork.crp', '2025-03-04', { value: [7.7, 'mg/L'] }, { Annotations: { suppressedFor: 'x' } }), mt('bloodwork.ldl', '2024-03-04', { value: [3.5, 'mmol/L'] }),
      mt('cardio.brachial_pressure.right', '2025-03-04', { systolic: [111, 'mm Hg'], diastolic: [71, 'mm Hg'] }), ...['iron', 'magnesium', 'calcium', 'albumin', 'alt', 'ast', 'glucose', 'mcv'].map((k, i) => mt('bloodwork.' + k, '2025-03-04', { value: [10 + i, 'umol/L'] })),
      { QuestionnaireType: 'x', ResponseCreatedAt: '2025-03-01', QuestionsAndAnswers: [{ QuestionId: 'sleepQuality', Label: 'Hur sover du?', Answer: { SelectedItems: [{ OptionId: 'quiteBad' }] } }, { QuestionId: 'medications', Label: 'Mediciner', Answer: { Value: 'Hemligpiller' } }] }];
    const samtal = JSON.stringify({ PatientId: 'pid-1', Data: { Transcription: { Text: 'RÅSAMTAL' }, Sections: { Recommendations: ['Testina, gå gärna efter lunch.'] } } });
    const stor = zip([['exp/journal.json', JSON.stringify(M)], ['exp/scan-1/results/memberSummary/a/b.json', samtal], ['exp/billing.json', '{"a":1}'], ['exp/patient.json', '{"FirstName":"Testina"}'], ['exp/visit-summaries.json', '{"s":"Bra besök."}'], ['exp/tom.json', '[]'], ...Array.from({ length: 320 }, (_, i) => [`exp/recording-1/tracks/frame-${i}.jpg`, 'x'.repeat(9)]), ['exp/scan-1/results/signal/a.json', '{"s":[1,2]}']]);
    let nr = 0; const AI2 = (u, U) => u !== 'tolka_undersokning' ? AI(u, U) : svar({ lasbart: true, datum: '2025-03-04', varden: [V('LDL dubblett', 4.3)], rad: [{ text: nr++ ? 'Byt några måltider med rött kött mot fisk eller kyckling och välj olivolja.' : 'Byt gärna några måltider med rött kött mot fisk eller kyckling.', omrade: 'kost' }] });
    const { ctx, page, net, errs } = await open({ settings: PA, scheme, ai: AI2 }); await oppnaJag(page); await page.click('[data-hstart]'); await page.setInputFiles('[data-hfil]', { name: 'stor.zip', mimeType: 'application/zip', buffer: stor }); await W(page, 500);
    const t = await sheet(page); ok(/321 filer med rådata/.test(t) && !/Bilder/.test(t.split('Visa filerna')[0]), 'stor export: rådata hoppas över'); ok(await page.evaluate(() => H.filer.length === 5 && H.filer.find(f => /visit-summ/.test(f.namn)).del === 'journal' && H.filer.find(f => /journal\.json/.test(f.namn)).del === 'matvarden'), 'stor export: mätvärdena känns igen på innehållet');
    ok(/läser appen själv/.test(t) && !(await page.$eval('[data-hlas]', b => b.disabled)), 'strukturerade mätvärden kräver inget AI-samtycke'); await shot(page, 'stor-valj-' + scheme);
    if (scheme === 'dark') { await page.check('[data-hdel="journal"]'); await W(page); ok(await page.$eval('[data-hlas]', b => b.disabled), 'med journal krävs samtycke'); await page.check('#sheet [data-hsam]'); await W(page) }
    await page.evaluate(() => closeSheet()); await W(page, 400); await page.click('[data-hstart]'); await W(page); ok(await page.evaluate(() => H.filer.length === 5), 'valda filer finns kvar om arket stängs');
    await page.click('[data-hlas]'); await W(page, 700); const g = await sheet(page), v = await page.evaluate(() => H.varden), ldl = v.find(x => x.n === 'LDL-kolesterol' && x.d === '2025-03-04'); await shot(page, 'stor-granska-' + scheme);
    ok(ldl.v === 4.251 && ldl.lo === null && ldl.hi === 3 && v.filter(x => x.n === 'LDL-kolesterol').length === 2 && !v.some(x => [8.8, 7.7, 9.9].includes(x.v)), 'rätt värde, svensk referens, ogiltiga värden bort');
    ok(v.some(x => x.n === 'Blodtryck höger arm, övre' && x.v === 111 && x.e === 'mmHg') && v.some(x => x.n.endsWith('undre') && x.v === 71), 'blodtryck blir två värden'); ok(/Hur sover du\? quite bad/.test(g) && !/Hemligpiller/.test(g), 'egna svar om vanor med, läkemedel inte');
    if (scheme === 'light') ok(!net.userCalls.length && /utan AI/.test(g), 'inga AI-anrop för mätvärdena');
    else { ok(!v.some(x => /dubblett/.test(x.n)) && (g.match(/rött kött/g) || []).length === 1 && /direkt ur datafilen/.test(g), 'inga dubbla mätvärden eller råd från AI:n'); const c = JSON.stringify(net.userCalls.map(x => x.body)); ok(net.userCalls.length === 2 && /efter lunch/.test(c) && !/Testina|RÅSAMTAL|pid-1|4\.25/.test(c), 'bara sammanfattningen skickas, inte samtalet, id eller mätvärden') }
    allErrs.push(...errs); await ctx.close();
  }
  { // Appen avgör läget mot referensen, inte AI:n
    const x = (n, v, lo, hi) => ({ n, v, t: null, e: 'mmol/L', lo, hi, g: 'blodfetter' }), us = [{ id: 'a', titel: 'T', datum: '2025-03-04', ts: 1, varden: [x('Triglycerider', 1.5, null, 2.3), x('LDL-kolesterol', 4.2, null, 4)], rad: [] }];
    const { ctx, page, net, errs } = await open({ settings: SAM, halsa: { v: 1, us, plan: null }, ai: u => u === 'foresla_halsa' ? svar({ fokus: [{ omrade: 'fetter', darfor: 'Triglycerider (1,5 mmol/L) ligger över referens.' }, { omrade: 'kondition', darfor: 'LDL-kolesterol 4,2 mmol/L ligger över referens.' }], andringar: [] }) : null });
    await oppnaJag(page); await page.click('[data-hforslag]'); await W(page, 500); const t = await jag(page), v = net.userCalls[0].body.underlag.varden;
    ok(/inom/.test(v.find(y => y.namn === 'Triglycerider').ref) && /över referensen/.test(v.find(y => y.namn === 'LDL-kolesterol').ref), 'läget mot referensen räknas ut av appen');
    ok(!/Triglycerider \(1,5/.test(t) && /LDL-kolesterol 4,2 mmol\/L ligger över/.test(t), 'fel påstående om referens visas inte, rätt påstående visas');
    await page.evaluate(() => { HALSA = JSON.parse(JSON.stringify(HALSA)); HALSA.plan.fokus[0].d = 'Triglycerider ligger över referens (gammal text).'; render() }); ok(!/gammal text/.test(await jag(page)), 'gäller även förslag som redan är sparade'); allErrs.push(...errs); await ctx.close();
  }
  { // Omladdning, gammal server, PDF, stängt ark, trasig zip
    const U1 = { id: 'u1', titel: 'Test', datum: '2025-03-04', ts: 1, varden: [{ n: 'Testvärde A', v: 4, t: null, e: '', lo: null, hi: null, g: 'blod' }], rad: [] };
    let mode = 'gammal'; const { ctx, page, net, errs } = await open({ settings: SAM, halsa: { v: 1, us: [U1], plan: null, framtida: 1 }, ai: (u, U) => mode === 'gammal' ? { status: 400, body: { fel: 'okand_uppgift' } } : AI(u, U) });
    await oppnaJag(page); ok(/Test/.test(await jag(page)) && /1 värde/.test(await jag(page)), 'sparade undersökningar läses in');
    await page.click('[data-hforslag]'); await W(page, 500); ok(/serverdel behöver uppdateras/.test(await jag(page)), 'gammal serverfunktion ger begriplig text');
    await page.click('[data-hstart]'); await page.setInputFiles('[data-hfil]', { name: 'trasig.zip', mimeType: 'application/zip', buffer: Buffer.from('inte en zip') }); await W(page, 300); ok(/gick inte att öppna/.test(await sheet(page)), 'trasig zip hanteras');
    mode = 'ny'; await page.setInputFiles('[data-hfil]', { name: 'svar.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 ' + 'x'.repeat(300)) }); await W(page, 300); ok(/skickas som de är/.test(await sheet(page)), 'PDF: sägs att den skickas som den är');
    await page.click('[data-hlas]'); await page.evaluate(() => closeSheet()); await W(page, 700); const c = net.userCalls[net.userCalls.length - 1].body.underlag; ok(c.fil && c.fil.media_type === 'application/pdf' && c.text === null, 'PDF skickas som fil');
    ok(/Fortsätt granska/.test(await jag(page)), 'stängt ark: avläsningen finns kvar'); await page.click('[data-hstart]'); await W(page); await page.click('[data-hspara]'); await W(page, 700);
    ok(net.halsa.framtida === 1 && net.halsa.us.length === 2 && net.halsa.us.find(u => u.id === 'u1').varden.length >= 3, 'samma datum slås ihop och okända fält behålls');
    await page.evaluate(() => { S.settings.halsaAi = { on: false }; }); const n = net.userCalls.length; await page.evaluate(() => halsaForslag()); await W(page, 300); ok(net.userCalls.length === n, 'återtaget samtycke stoppar anrop');
    allErrs.push(...errs); await ctx.close();
  }
  ok(!allErrs.length, 'inga JS-fel ' + allErrs.slice(0, 3).join(' | '));
  out.forEach(([c, m]) => { if (!c) console.log('FEL ', m) }); const f = out.filter(x => !x[0]).length; console.log(f ? `${f} FEL av ${out.length}` : `ALLA OK (${out.length} kontroller)`);
  await browser.close(); srv.close(); process.exit(f ? 1 : 0);
})();
