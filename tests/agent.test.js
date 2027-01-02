// Tester för PT:n som agent: verktygen arbetar på en kopia, ett ja för hela förslaget, ångra, rättelser i loggen och fel på vägen. All data är påhittad.
// Kör: python src/build.py && node tests/agent.test.js   (SKARM=mapp sparar skärmbilder)
const { chromium } = require('playwright');
const { serve, makeOpen } = require('./ai-harness');
const BASE = { onb: { preset: true }, strength: 4, cardio: 2, stepGoal: 8000, moveGoal: 6, theme: 'auto', sound: false, mode: 'gen', level: 2, equip: 'gym', minutes: 45, goals: ['styrka'], goal: 'styrka', vardag: 'lite', vardagVald: 1, runLevel: '10k', runPref: 'band', v10: 12, issues: ['axel'], pt: { on: true, consentAt: 1, v: 2 } };
const dk = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE') };
const LOG = [{ ts: 1700000000001, date: dk(-1), type: 'styrka', title: 'Överkropp', min: 50, rpe: 7, ex: [{ n: 'Bänkpress', sets: [['60', '8'], ['60', '8'], ['62.5', '7']] }, { n: 'Latsdrag', sets: [['50', '10'], ['50', '10']] }], vol: 2400, note: 'HEMLIG', pain: 3, area: 'Axel' }, { ts: 1700000000002, date: dk(-2), type: 'löpning', title: 'Lugnt', min: 30, km: 5, rpe: 4, pain: 4 }];
const out = [], ok = (c, m) => out.push([!!c, m]);
(async () => {
  const srv = await serve(), browser = await chromium.launch(), open = makeOpen(browser, `http://localhost:${srv.address().port}/`);
  const shot = async (p, n) => { if (process.env.SKARM) await p.screenshot({ path: `${process.env.SKARM}/${n}.png`, fullPage: true }) };
  const skriv = async (p, t, ms = 350) => { await p.fill('#ptTxt', t); await p.click('[data-ptfraga]'); await p.waitForTimeout(ms) };
  const start = async (o = {}) => { const en = o.lang === 'en', r = await open({ settings: { ...BASE, ...(o.settings || {}), ...(en ? { lang: 'en' } : {}) }, log: LOG, locale: en ? 'en-GB' : 'sv-SE', scheme: o.scheme });
    if (en) { await r.page.evaluate(() => { localStorage.setItem('rs-lang', 'en'); location.reload() }); await r.page.waitForTimeout(800) }
    /* Veckan läggs så att testet inte beror på vilken dag det körs. I loggen ligger båda passen, även över ett månadsskifte. */
    await r.page.evaluate(L => { const q = seqInit(); q.res = null; S.log = L; [...'srmsmrv'].forEach((t, i) => setPlan(ptPlus(i), t === 'v' ? 'm' : t)); S.settings.genCur = null; comingPass(13); go('pt') }, LOG); return r };
  const data = p => p.evaluate(() => JSON.stringify([Object.entries(S.settings).filter(([k]) => !PT_FLYKTIG.includes(k)), S.days, S.log]));
  const pass = (p, o) => p.evaluate(o => { const w = aheadInfo(o).w; return ptPassLista(w).map(x => x.n + '|' + x.r) }, o);
  const vy = p => p.evaluate(() => document.querySelector('#view').textContent.replace(/\s+/g, ' '));
  const verk = (p, name, input) => p.evaluate(([name, input]) => { const r = ptVerk({ id: 'x', name, input }); return (r.is_error ? 'FEL ' : '') + r.content }, [name, input]);

  const delar = [
  /* 1. Ett önskemål i flera steg: läs, ändra, gör om efter ett fel, svara. Ett ja för allt, och ångra. */
  ...['sv', 'en'].map(lang => async () => { const en = lang === 'en', { ctx, page: p, net, errs } = await start({ lang, scheme: en ? 'dark' : 'light' }), fore = await data(p), P0 = await pass(p, 3), forsta = P0[0].split('|')[0].split(' / ')[0];
    const extra = await p.evaluate(P => { const e = EXDB.find(e => e.m === 'calves' && ptOvnPassar(e.n) && e.lv < 3 && !P.join().includes(exNamn(e.n))); return exNamn(e.n) }, P0); let byte = '';
    net.agent = (M, steg) => { const sist = M[M.length - 1].content; if (steg === 1) byte = (sist.find(x => /^- /.test(x.content)).content.split('\n').map(x => x.slice(2).split(' | ')[0]).find(n => !P0.join().includes(n)));
      return [{ verktyg: [['visa_pass', { datum: dk(3) }], ['sok_ovningar', { liknar: forsta, skona: 'rygg' }]] },
        { verktyg: [['andra_pass', { datum: dk(3), byt: [{ fran: forsta, till: byte }], lagg_till: [{ ovning: 'Vadpress som inte finns' }] }]] },
        { verktyg: [['andra_pass', { datum: dk(3), lagg_till: [{ ovning: extra, set: 3, reps: '15' }] }], ['andra_dag', { datum: dk(1), lattare: true }], ['andra_logg', { id: '1700000000001', ovningar: [{ ovning: en ? 'Bench press' : 'Bänkpress', vikt: 70 }] }]] },
        { text: en ? 'I picked an exercise that is easier on your back. I have changed the session. Call a doctor.' : 'Jag valde en övning som är snällare mot ryggen. Jag har bytt marklyften. Kontakta en läkare.' }][steg] };
    await skriv(p, 'Byt marklyften mot något snällare och lägg till vadpress. Jag skrev fel i går, det var 70 kilo.', 700);
    ok(net.ptCalls.length === 1 && net.ptSteg.length === 4 && net.ptSteg[3].underlag.kvitto === 'k3' && net.ptSteg[3].underlag.messages.length === 7, lang + ': ett önskemål, fyra steg med kvitto');
    ok(net.ptRes.some(x => x.is_error && /finns inte i appen/.test(x.content)), lang + ': en övning som inte finns ger ett fel som AI:n kan rätta');
    ok(!/HEMLIG|axel|smärt|pain/i.test(JSON.stringify([net.ptRes.filter(x => !/belastar/.test(x.content)), net.ptLage.dagar, net.ptLage.upplagg])), lang + ': anteckningar, smärta och besvär skickas aldrig');
    const R = await p.evaluate(() => ptV.rader.map(x => [x.k.split(':')[0], x.L || [x.f, x.n]])); ok(R.map(x => x[0]).sort().join() === 'logg,low,pass' && R.find(x => x[0] === 'pass')[1].length === 2, lang + ': tre saker i förslaget ' + JSON.stringify(R));
    const t = await vy(p); ok(!/läkare|doctor|Jag har bytt|(?<!In the suggestion: )I have changed/.test(t) && /I förslaget har jag bytt marklyften|In the suggestion: I have changed the session/.test(t) && (en ? /easier on your back/ : /snällare mot ryggen/).test(t), lang + ': svaret rensas från vård och sådant som låter färdigt');
    if (en) ok(!/[åäö]/i.test(t.replace(/Byt marklyften.*?kilo\./, '')), 'en: chatten på engelska ' + (t.replace(/Byt marklyften.*?kilo\./, '').match(/\S*[åäö]\S*/gi) || []).join());
    ok(await data(p) === fore, lang + ': inget är ändrat före ja'); await shot(p, 'agent-forslag-' + lang); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), lang + ': ryms på bredden');
    await p.click('[data-ptgor]'); await p.waitForTimeout(120); const P1 = await pass(p, 3);
    ok(P1[0].startsWith(byte + '|') && P1.length === P0.length + 1 && /3 × 15/.test(P1[P1.length - 1]) && P1.slice(1, -1).join() === P0.slice(1).join(), lang + ': passet har bytet och tillägget, resten är som förut ' + P1.join('; '));
    ok(await p.evaluate(k => S.log[0].ex[0].sets.every(s => s[0] === '70') && S.log[0].vol === 70 * 23 + 1000 && S.log[0].note === 'HEMLIG' && S.log[0].edited > 0 && S.days[k].low === true, dk(1)), lang + ': vikten är rättad, volymen omräknad och anteckningen kvar');
    await shot(p, 'agent-klart-' + lang); await p.evaluate(() => go('vecka')); await p.evaluate(() => go('pt'));
    await p.click('[data-ptangra]'); await p.waitForTimeout(100); ok((await pass(p, 3)).join() === P0.join() && await p.evaluate(k => S.log[0].ex[0].sets.map(s => s[0]).join() === '60,60,62.5' && !S.days[k].low && !Object.keys(S.settings.ptPass || {}).length, dk(1)), lang + ': allt går att ångra');
    ok(!errs.length, lang + ': inga JS-fel ' + errs.join('|')); await ctx.close() }),

  /* 2. Verktygen för sig: resa, flytta pass, veckan lättare, gränser */
  async () => { const { ctx, page: p, errs } = await start(); await p.evaluate(() => { ptM = [{ v: 'u', t: 'hej' }]; ptUtkast() }); const fore = await data(p);
    const resa = await verk(p, 'bygg_om_pass', { fran: dk(0), till: dk(3), utrustning: 'gummiband' }); ok(/gummiband/.test(resa) && !/maskin|skivstång|kabel/i.test(resa), 'resa: passen går att göra med gummiband ' + resa.replace(/\n/g, ' ').slice(0, 300));
    ok(await p.evaluate(() => S.settings.equip === 'gym' && ptV.D.nu.st.equip === 'gym'), 'resa: utrustningen i inställningarna är orörd');
    const b = await verk(p, 'byt_dagar', { datum1: dk(3), datum2: dk(2) }); ok(await p.evaluate(() => ptI(() => ptTyper().slice(0, 7).join(''))) === 'srsmmrm', 'flytta: dagarna byter plats ' + b);
    ok(await p.evaluate(([a, b]) => ptV.rader.some(r => r.k.startsWith('pass:') && r.dag === a) && !ptV.rader.some(r => r.k.startsWith('pass:') && r.dag === b), [dk(2), dk(3)]), 'flytta: passet i förslaget får den nya dagen');
    await verk(p, 'andra_upplagg', { id: 'langd', varde: '30' }); ok(await p.evaluate(() => /gummiband/.test(ptI(() => ptPassLista(ptPassFor(ptPlus(0))).map(x => x.e[0]).join()))), 'kortare pass framöver tar inte bort det som redan är ändrat i nästa pass');
    const fel = { visa_dagar: { fran: 'x', till: 'y' }, visa_pass: { datum: dk(1) }, andra_dag: { datum: dk(20), pass: 'styrka' }, byt_dagar: { datum1: dk(2), datum2: dk(2) }, andra_pass: { datum: dk(1) }, bygg_om_pass: { fran: dk(0), till: dk(3) }, andra_loppass: { datum: dk(0), variant: 'kort' }, andra_logg: { id: '5' }, ta_bort_logg: { id: '5' }, andra_upplagg: { id: 'tid5k', varde: '20' }, oppna: { vad: 'x' }, las_om_appen: { amnen: ['x'] }, finns_inte: {}, toString: {} };
    for (const [n, i] of Object.entries(fel)) ok(/^FEL /.test(await verk(p, n, i)), 'ogiltigt ger ett fel: ' + n);
    ok(/^FEL /.test(await verk(p, 'andra_logg', { id: '1700000000001', datum: dk(1) })) && /^FEL /.test(await verk(p, 'andra_logg', { id: '1700000000001', ovningar: [{ ovning: 'Bänkpress', vikt: 9999 }] })) && /^FEL /.test(await verk(p, 'andra_upplagg', { id: 'styrka', varde: '7' })), 'framtida dag, orimlig vikt och för många pass nekas');
    await verk(p, 'andra_logg', { id: '1700000000002', km: 6, datum: dk(-3) }); await verk(p, 'ta_bort_logg', { id: '1700000000001' }); ok(await data(p) === fore, 'inget av det rör appen');
    await verk(p, 'borja_om', {}); ok(await p.evaluate(() => !ptV.rader.length), 'börja om tömmer förslaget');
    await verk(p, 'andra_logg', { id: '1700000000002', km: 6, datum: dk(-3) }); await verk(p, 'ta_bort_logg', { id: '1700000000001' }); await p.evaluate(() => ptGor());
    ok(await p.evaluate(k => S.log.length === 1 && S.log[0].km === 6 && S.log[0].date === k && S.settings.delTs.includes(1700000000001), dk(-3)), 'loggen: dag och sträcka rättade, det andra passet borttaget');
    await p.evaluate(() => ptAngra(ptHistL().slice(-1)[0].at)); ok(await p.evaluate(k => S.log.length === 2 && S.log.find(l => l.type === 'löpning').date === k && S.log.find(l => l.type === 'styrka').note === 'HEMLIG' && !S.settings.delTs.includes(S.log.find(l => l.type === 'styrka').ts), dk(-2)), 'loggen: ångra lägger tillbaka båda');
    const namn = x => x.split('\n').slice(1).map(r => r.split(' | ')[0]), innan = namn(await verk(p, 'visa_pass', { datum: dk(0) })), kort = namn(await verk(p, 'bygg_om_pass', { fran: dk(0), till: dk(0), utrustning: 'gym', minuter: 30 })); ok(kort.length && kort.every(n => innan.includes(n)), 'kortare pass med samma utrustning behåller övningarna ' + innan + ' / ' + kort);
    await p.evaluate(() => { S.log = [1, 2, 3, 4].map(n => ({ ts: n, date: today(), type: 'löpning', title: 'Lugnt pass', km: 5, min: 30, ex: [] })); ptV = null; ptUtkast() }); const bort = []; for (const n of [1, 2, 3, 4]) bort.push(await verk(p, 'ta_bort_logg', { id: String(n) })); ok(!/^FEL/.test(bort[2]) && /^FEL/.test(bort[3]), 'högst tre loggade pass tas bort i samma förslag ' + bort.join(' | '));
    const R = await p.evaluate(() => ['I har tagit bort knäböjen från passet.', 'Jag har lagt in i förslaget att den tas bort.', 'Ändringen är gjord direkt i loggen, så det finns inget förslag att godkänna.', 'Rättelsen är redan sparad.', 'The log fix is already saved.', 'Dagens pass är redan klart.'].map(x => ptRensa(x, '', true)));
    ok(R[0] === 'I förslaget har jag tagit bort knäböjen från passet.' && /^Jag har lagt in i förslaget/.test(R[1]) && !R[2] && !R[3] && !R[4] && /klart/.test(R[5]), 'svaret säger aldrig att något redan är sparat ' + R.join(' | '));
    ok(!errs.length, 'verktyg: inga JS-fel ' + errs.join('|')); await ctx.close() },

  /* 3. Dagens pass: det ändrade passet är det som startas och loggas, och ändringen gäller bara det */
  async () => { const { ctx, page: p, net, errs } = await start(); const P0 = await pass(p, 0), sist = P0[P0.length - 1].split('|')[0].split(' / ')[0];
    net.agent = [{ verktyg: [['andra_pass', { datum: dk(0), ta_bort: [sist], lagg_till: [{ ovning: 'Planka' }] }]] }, { text: 'Här är ett förslag.' }]; await skriv(p, 'byt ut sista övningen mot planka i dag'); await p.click('[data-ptgor]');
    await p.evaluate(() => go('idag')); await p.click('[data-start]'); await p.waitForTimeout(200); const A = await p.evaluate(() => active.ex ? active.ex.map(e => e.n).join() : JSON.stringify(active)); ok(/Planka/.test(A) && !A.includes(sist), 'passet som startas har ändringen ' + A.slice(0, 200));
    await p.evaluate(() => { const w = active.wid; active = null; addLog({ type: 'styrka', wid: w, date: today(), title: 'x', ex: [{ n: 'Planka', sets: [['', '30']] }] }) }); ok(await p.evaluate(() => !Object.keys(S.settings.ptPass || {}).length), 'när passet är loggat är ändringen borta');
    ok(!errs.length, 'dagens pass: inga JS-fel ' + errs.join('|')); await ctx.close() },

  /* 4. Det som kan hända på vägen: fel mitt i, Stoppa, ändringar i appen under tiden, samma förslag igen */
  async () => { const { ctx, page: p, net, errs } = await start(); const fore = await data(p);
    net.agent = (M, s) => s ? (net.ptFel = { status: 502, fel: 'serverfel' }, { verktyg: [['visa_utveckling', {}]] }) : { verktyg: [['andra_dag', { datum: dk(1), pass: 'vila' }]] };
    await skriv(p, 'vila i morgon', 500); ok(await p.inputValue('#ptTxt') === 'vila i morgon' && !await p.$('[data-ptgor]') && !await p.$('[data-ptu]') && /fungerade inte just nu/.test(await vy(p)) && await data(p) === fore, 'fel mitt i: texten ligger kvar i rutan, inget halvt förslag'); net.ptFel = null;
    net.agent = [{ verktyg: [['andra_dag', { datum: dk(1), pass: 'vila' }]] }, { text: 'Här är ett förslag.' }]; await skriv(p, 'vila i morgon'); ok(await p.$('[data-ptgor]'), 'andra försöket går');
    await p.evaluate(k => setPlan(k, 's'), dk(1)); await p.click('[data-ptgor]'); ok(/Något har ändrats i appen/.test(await vy(p)) && await p.evaluate(k => S.days[k].plan === 's', dk(1)), 'har dagen ändrats under tiden skrivs det aldrig över');
    await p.evaluate(() => { const f = window.fetch; window.fetch = (...a) => new Promise(r => setTimeout(() => r(f(...a)), 600)) }); await p.fill('#ptTxt', 'vila'); await p.click('[data-ptfraga]'); await p.waitForTimeout(80); ok(/Tänker/.test(await p.textContent('[data-ptsteg]')) && !await p.$('#ptTxt'), 'medan PT:n arbetar syns vad den gör'); await shot(p, 'agent-tanker');
    await p.click('[data-ptstopp]'); ok(await p.inputValue('#ptTxt') === 'vila', 'Stoppa ger texten tillbaka'); await p.waitForTimeout(900); ok(!await p.$('[data-ptgor]') && await p.evaluate(() => !aiBusy && !ptV), 'ett svar som kommer efter Stoppa används inte');
    await p.evaluate(() => { ptM = [{ v: 'u', t: 'a' }]; render() }); await p.click('[data-ptny]'); ok(!await p.$('[data-ptu]') && await p.$('.ptex'), 'Ny chatt tömmer samtalet');
    ok(!errs.length, 'på vägen: inga JS-fel ' + errs.join('|')); await ctx.close() }
  ];
  await Promise.all(delar.map(f => f().catch(e => ok(false, 'avbröts: ' + e.message.slice(0, 300)))));
  await browser.close(); srv.close(); const fel = out.filter(r => !r[0]); fel.forEach(r => console.log('FEL ' + r[1])); console.log(`${out.length - fel.length} av ${out.length} godkända`); process.exit(fel.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
