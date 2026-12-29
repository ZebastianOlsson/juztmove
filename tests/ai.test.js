// Tester för AI-hjälp: samtycke, "Logga med egna ord", felhantering och den anonyma händelseloggen.
// Supabase och serverfunktionen "ai" är mockade. Kör: python src/build.py && node tests/ai.test.js
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const SHOTS = process.env.AI_SHOTS || '';

function serve() {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png' };
  const srv = http.createServer((q, s) => {
    const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html'));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); }
    s.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
  });
  return new Promise(r => srv.listen(0, () => r(srv)));
}

const USER = { id: '0b6c1f9e-1111-4222-8333-444455556666', email: 'testperson@example.com', role: 'authenticated' };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const OLD_SETTINGS = { onb: { preset: true }, strength: 2, cardio: 2, stepGoal: 8000, moveGoal: 6, theme: 'auto', sound: false };
const OLD_LOG = [{ type: 'styrka', date: '2026-11-02', title: 'Helkropp A', ex: [{ n: 'Bänkpress', sets: [['60', '8'], ['60', '8']] }], vol: 960, min: 40, ts: 1762000000000 },
  { type: 'löpning', date: '2026-11-04', title: 'Löppass', min: 30, km: 5, avg: 10, rpe: 6, ts: 1762200000000 }];

(async () => {
  const srv = await serve(), browser = await chromium.launch(), out = [], ok = (c, m) => out.push([!!c, m]);
  const url = `http://localhost:${srv.address().port}/`;

  /* Ny sida med mockad Supabase. net.ai styr serverfunktionens svar. */
  async function open({ scheme = 'light', login = true, settings = OLD_SETTINGS, log = [], local = null } = {}) {
    const net = { ai: null, aiCalls: [], userCalls: [], bg: [], ev: [], writes: [], quota: 0 };
    const ctx = await browser.newContext({ locale: 'sv-SE', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: scheme });
    await ctx.addInitScript(([sess, loc]) => {
      if (!sessionStorage.getItem('__init')) {
        sessionStorage.setItem('__init', '1');
        if (sess) localStorage.setItem('rs-sb-session', JSON.stringify(sess));
        if (loc) localStorage.setItem('rs-state-v1', JSON.stringify(loc));
      }
    }, [login ? { access_token: 'eyJ.test.token', refresh_token: 'r1', expires_at: Math.floor(Date.now() / 1000) + 86400, user: USER } : null, local]);
    await ctx.route(/supabase\.co/, async r => {
      const q = r.request(), u = q.url(), m = q.method();
      if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
      if (/\/functions\/v1\/ai/.test(u)) {
        net.aiCalls.push({ body: JSON.parse(q.postData() || '{}'), auth: q.headers()['authorization'] || '' });
        { const c = net.aiCalls[net.aiCalls.length - 1], b = c.body || {}; if (b.uppgift === 'forklara' || (b.uppgift === 'bygg_pass' && b.underlag && !b.underlag.text)) net.bg.push(c); else net.userCalls.push(c) }
        const a = typeof net.ai === 'function' ? net.ai() : net.ai;
        if (!a) return r.fulfill({ status: 500, headers: CORS, json: { fel: 'serverfel' } });
        if (a.abort) return r.abort('internetdisconnected');
        return r.fulfill({ status: a.status || 200, headers: CORS, contentType: 'application/json', body: a.raw != null ? a.raw : JSON.stringify(a.body) });
      }
      if (/\/rest\/v1\/handelser/.test(u)) { net.ev.push({ headers: q.headers(), body: JSON.parse(q.postData() || '[]') }); return r.fulfill({ status: 201, headers: CORS, body: '' }); }
      if (/\/rest\/v1\/ai_anvandning/.test(u)) return r.fulfill({ headers: CORS, json: [{ antal: net.quota }] });
      if (/\/auth\/v1\/user/.test(u)) return r.fulfill({ headers: CORS, json: USER });
      if (/\/rest\/v1\/user_docs/.test(u)) {
        if (m === 'GET') return r.fulfill({ headers: CORS, json: login ? [{ doc: 'settings', body: { settings } }, ...(log.length ? [{ doc: 'log-2026-11', body: { log } }] : [])] : [] });
        net.writes.push(q.postData() || ''); return r.fulfill({ status: 201, headers: CORS, json: [] });
      }
      return r.fulfill({ headers: CORS, json: [] });
    });
    const page = await ctx.newPage(), errs = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('console', c => { if (c.type() === 'error' && !/Failed to load resource|net::ERR/.test(c.text())) errs.push('console: ' + c.text()) });
    await page.goto(url); await page.waitForTimeout(700);
    return { ctx, page, net, errs };
  }
  const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }) };
  const sheetText = p => p.evaluate(() => document.getElementById('sheetBody').textContent.replace(/\s+/g, ' '));
  const sheetOpen = p => p.evaluate(() => document.getElementById('sheet').classList.contains('open'));
  const allErrs = [];

  // ---------- 1. Utan inloggning: appen som i dag ----------
  {
    const { ctx, page, net, errs } = await open({ login: false, local: { settings: OLD_SETTINGS, days: {}, log: OLD_LOG } });
    await page.evaluate(() => showOtherLog(today()));
    ok(!(await page.$('#aiTxt')) && !(await page.$('.aioffer')), 'utloggad: inget AI-fält och inget erbjudande i Annan träning');
    await page.evaluate(() => { closeSheet(); go('jag') }); await page.waitForTimeout(150);
    ok(net.aiCalls.length === 0 && net.ev.length === 0, 'utloggad: inga anrop till AI-tjänsten och ingen statistik');
    allErrs.push(...errs); await ctx.close();
  }

  // ---------- 2. Inloggad utan samtycke ----------
  {
    const { ctx, page, net, errs } = await open();
    ok(await page.evaluate(() => !S.settings.ai && !S.settings.stats), 'förvalt: AI-hjälp och statistik är av');
    await page.evaluate(() => showOtherLog(today())); await page.waitForTimeout(100);
    ok(!(await page.$('#aiTxt')), 'utan samtycke: inget fritextfält i Annan träning');
    ok(!!(await page.$('.aioffer')) && /Nytt: logga med egna ord/.test(await sheetText(page)), 'första gången: ett erbjudande att slå på AI-hjälp');
    ok(/skickas det du skriver och relevanta delar av din träningslogg/.test(await sheetText(page)), 'erbjudandet förklarar vad som skickas');
    await shot(page, 'erbjudande-ljust');
    await page.click('[data-aino]'); await page.waitForTimeout(100);
    ok(!(await page.$('.aioffer')) && !!(await page.$('#othMin')), '"Inte nu" tar bort erbjudandet, formuläret finns kvar');
    await page.evaluate(() => { closeSheet(); showOtherLog(today()) });
    ok(!(await page.$('.aioffer')) && !(await page.$('#aiTxt')), 'erbjudandet visas bara en gång');
    await page.evaluate(() => { closeSheet(); dayOff = -1; render() }); await page.waitForTimeout(100);
    ok(!(await page.$('#aiTxt')) && !(await page.$('.aioffer')), 'utan samtycke: inget AI-fält på tidigare dagar');
    // Aktivitet som annars ger händelser
    await page.evaluate(() => { dayOff = 0; render(); logMove('trappa', true); setKand; addLog({ type: 'annat', date: today(), activity: 'cykel', title: 'Cykel', min: 20 }) });
    await page.evaluate(() => { try { localStorage.removeItem('rs-ev-day') } catch (e) { } return evFlush() });
    await page.waitForTimeout(200);
    ok(await page.evaluate(() => evLoad('rs-ev').length === 0), 'utan samtycke: inga händelser sparas');
    ok(net.aiCalls.length === 0 && net.ev.length === 0, 'utan samtycke: inga anrop görs och inga händelser skickas');
    ok(await page.evaluate(async () => { try { await aiCall('tolka_logg', { text: 'x', datum: today(), ovningar: [] }); return false } catch (e) { return e.fel === 'ej_inloggad' } }) && net.aiCalls.length === 0, 'aiCall vägrar när AI-hjälpen är av');
    // Inställningar: AI-hjälp under Jag
    await page.evaluate(() => { go('jag'); setOpen.add('ai'); render() }); await page.waitForTimeout(150);
    const jag = await page.evaluate(() => document.querySelector('details[data-sec="ai"]').textContent.replace(/\s+/g, ' '));
    ok(/AI-hjälp/.test(jag) && /ingenting sparas i din logg eller ditt program förrän du har sett förslaget/i.test(jag) && /stänga av AI-hjälpen när som helst/.test(jag), 'Jag → AI-hjälp förklarar i klartext');
    ok(/Hjälp till att göra appen bättre/.test(jag) && /Se vad som skickas/.test(jag), 'egen rad för anonym statistik och "Se vad som skickas"');
    ok(await page.evaluate(() => !document.querySelector('[data-settog="ai"]').checked && !document.querySelector('[data-settog="stats"]').checked), 'båda reglagen är av');
    await page.click('[data-settog="ai"]'); await page.waitForTimeout(300);
    const ai = await page.evaluate(() => S.settings.ai);
    ok(ai && ai.on === true && ai.consentAt > 0 && !(await page.evaluate(() => statsOn())), 'AI-hjälp på sparas som settings.ai = {on, consentAt}; statistiken är fortfarande av');
    net.quota = 3; await page.evaluate(() => { aiKvot = null; render() }); await page.waitForTimeout(300);
    ok(/3 av 40 AI-anrop/.test(await page.textContent('#aiKvot')), `veckans kvot visas ("${(await page.textContent('#aiKvot')).trim()}")`);
    await shot(page, 'jag-ai-ljust');
    allErrs.push(...errs); await ctx.close();
  }

  // ---------- 3. Löppass med egna ord ----------
  const RUN = { typ: 'lopning', titel: 'Löppass', minuter: 28, km: 5, anstrangning: null, kandes: 'tungt', ovningar: [] };
  {
    const { ctx, page, net, errs } = await open({ settings: { ...OLD_SETTINGS, ai: { on: true, consentAt: 1 }, aiOffer: 'ja' } });
    await page.evaluate(() => { setPlan(today(), 'r'); render() });
    const before = await page.evaluate(() => ({ n: S.log.length, res: seqInit().res, ok: dayFloor(today()).ok }));
    await page.click('.addother[data-otherlog]'); await page.waitForTimeout(150);
    ok(!!(await page.$('#aiTxt')), 'Annan träning: fältet "Beskriv vad du gjorde" finns överst');
    ok(/sprang 5 km på 28 min, kändes tungt/.test(await page.getAttribute('#aiTxt', 'placeholder')) && /bänk 3×8 på 80, rodd 3×10 på 60/.test(await page.getAttribute('#aiTxt', 'placeholder')), 'exempeltext som platshållare');
    ok(await page.evaluate(() => parseFloat(getComputedStyle(document.getElementById('aiTxt')).fontSize) >= 16), 'fältet har minst 16 px text');
    await page.fill('#aiTxt', 'sprang 5 km på 28 min, kändes tungt');
    await shot(page, 'annan-ai-ljust');
    net.ai = { body: { resultat: RUN, kvot: { anvant: 4, max: 40 } } };
    await page.click('[data-aitolka]'); await page.waitForTimeout(400);
    const call = net.userCalls[0];
    ok(call && call.body.uppgift === 'tolka_logg' && call.body.underlag.text === 'sprang 5 km på 28 min, kändes tungt' && /^\d{4}-\d{2}-\d{2}$/.test(call.body.underlag.datum) && Array.isArray(call.body.underlag.ovningar), 'anropet: uppgift, text, datum och övningsnamn');
    ok(call && Object.keys(call.body.underlag).sort().join() === 'datum,ovningar,text' && !JSON.stringify(call.body).includes(USER.email) && !JSON.stringify(call.body).includes(USER.id), 'inget e-post eller användar-id i underlaget');
    ok(call && call.auth === 'Bearer eyJ.test.token', 'anropet skickar inloggningen');
    ok(await page.$('[data-aisaverun]') && /Tolkat från din text – kolla och spara\./.test(await sheetText(page)), 'förslaget öppnas i löpvyn med raden "Tolkat från din text – kolla och spara."');
    ok(await page.inputValue('#runMin') === '28' && await page.inputValue('#runKm') === '5', 'tid och distans är ifyllda');
    ok(await page.evaluate(() => [...document.querySelectorAll('[data-aikand]')].map(b => b.dataset.aikand + ':' + b.getAttribute('aria-pressed')).join()) === 'latt:false,lagom:false,tungt:true', '"Hur kändes det?" visas med Tungt valt');
    ok(await page.evaluate(n => S.log.length === n, before.n), 'inget sparat innan Spara');
    await shot(page, 'forslag-lopning-ljust');
    await page.click('[data-aisaverun]'); await page.waitForTimeout(300);
    const L = await page.evaluate(() => S.log[S.log.length - 1]);
    ok(L.type === 'löpning' && L.min === 28 && L.km === 5 && L.avg === 10.7 && L.kand === 'tungt' && L.via === 'tolkning' && L.viaAndrad === false, `sparat via addLog med via:'tolkning' (${JSON.stringify({ min: L.min, km: L.km, avg: L.avg, via: L.via })})`);
    const after = await page.evaluate(() => ({ res: seqInit().res, ok: dayFloor(today()).ok, did: day().did }));
    ok(before.res !== after.res && after.res === await page.evaluate(() => today()) && after.did === 'r', 'kön flyttar fram: dagens löppass räknas som gjort');
    ok(!before.ok && after.ok, 'golvet: dagen blir hel');
    ok(await page.evaluate(() => !aiTxt[today()]), 'texten rensas först när förslaget sparats');
    ok(await page.evaluate(() => /4 av 40/.test(aiKvotTxt())), 'kvoten från svaret sparas');
    allErrs.push(...errs); await ctx.close();
  }

  // ---------- 4. Styrkepass med egna ord, och en siffra som inte står i texten ----------
  {
    const { ctx, page, net, errs } = await open({ scheme: 'dark', settings: { ...OLD_SETTINGS, ai: { on: true, consentAt: 1 }, aiOffer: 'ja', stats: { on: true, consentAt: 1 } } });
    await page.evaluate(() => { setPlan(today(), 's'); render() });
    const before = await page.evaluate(() => ({ n: S.log.length, res: seqInit().res }));
    net.ai = { body: { resultat: { typ: 'styrka', titel: 'Bänk och rodd', minuter: 45, km: null, anstrangning: null, kandes: null,
      ovningar: [{ namn: 'Bänkpress', egna_ord: 'bänk', set: 3, reps: 8, vikt: 80 }, { namn: null, egna_ord: 'rodd', set: 3, reps: 10, vikt: 60 }, { namn: 'Påhittad maskin', egna_ord: 'kabelflyes', set: 2, reps: 12, vikt: 15 }] }, kvot: { anvant: 1, max: 40 } } };
    await page.evaluate(() => showOtherLog(today()));
    await page.fill('#aiTxt', 'bänk 3×8 på 80, rodd 3×10 på 60');
    await page.click('[data-aitolka]'); await page.waitForTimeout(400);
    const u = net.userCalls[0] && net.userCalls[0].body.underlag;
    ok(u && u.ovningar.includes('Bänkpress') && u.ovningar.some(n => /rodd/i.test(n)) && u.ovningar.length < 60, `bara övningsnamn som liknar texten skickas (${u && u.ovningar.length} namn)`);
    ok(await page.$('[data-sesave]') && /Tolkat från din text/.test(await sheetText(page)) && /Nytt pass/.test(await sheetText(page)), 'förslaget öppnas i redigeringsvyn för styrkepass');
    ok(await page.$$eval('[data-aikand]', b => b.length === 3 && b.every(x => x.getAttribute('aria-pressed') === 'false')), 'styrka: "Hur kändes det?" finns, inget valt när texten inte säger det');
    const ex = await page.evaluate(() => SE.ex.map(e => [e.n, e.sets]));
    ok(ex.length === 2 && ex[0][0] === 'Bänkpress' && JSON.stringify(ex[0][1]) === JSON.stringify([['80', '8'], ['80', '8'], ['80', '8']]), `Bänkpress matchad mot banken, 3 set × 8 på 80 (${JSON.stringify(ex[0])})`);
    ok(ex[1] && ex[1][0] === 'Rodd' && ex[1][1].length === 3 && ex[1][1][0][0] === '60', 'utan träff i banken behålls användarens egna ord ("Rodd")');
    ok(!ex.some(e => /Påhittad|kabelflyes/i.test(e[0])) && /En övning gick inte att tolka/.test(await sheetText(page)), 'övning som varken finns i banken eller i texten tas inte med');
    ok(await page.inputValue('#seMin') === '' && await page.getAttribute('#seMin', 'placeholder') === 'fyll i' && /fill/.test(await page.getAttribute('#seMin', 'class')), 'minuter (45) står inte i texten: fältet är tomt och markerat "fyll i"');
    ok(await page.evaluate(n => S.log.length === n, before.n), 'inget sparat innan Spara');
    await shot(page, 'forslag-styrka-morkt');
    await page.fill('[data-serp="0:2"]', '7'); await page.dispatchEvent('[data-serp="0:2"]', 'input');
    await page.click('[data-sesave]'); await page.waitForTimeout(300);
    const L = await page.evaluate(() => S.log[S.log.length - 1]);
    ok(L.type === 'styrka' && L.via === 'tolkning' && L.viaAndrad === true && L.ex.length === 2 && L.ex[0].sets[2][1] === '7' && L.vol === 80 * 8 * 2 + 80 * 7 + 60 * 30 && !L.min, 'sparas som styrkepass med ändringen, volym räknad av appen');
    const after = await page.evaluate(() => ({ res: seqInit().res, ok: dayFloor(today()).ok }));
    ok(after.res !== before.res && after.ok, 'kön flyttar fram och golvet nås');
    await page.evaluate(() => { closeSheet(); render() }); await page.waitForTimeout(200);
    const ev = await page.evaluate(() => evLoad('rs-ev'));
    ok(ev.some(e => e.h === 'ai_forslag' && e.f1 === 'andrat' && e.f2 === 'styrka') && ev.some(e => e.h === 'pass' && e.f1 === 'genomfort' && e.f2 === 'styrka') && ev.some(e => e.h === 'golv_natt'), 'händelser: AI-förslag ändrat, pass genomfört, golvet nått ' + JSON.stringify(ev));
    // Förkastat förslag: texten finns kvar
    net.ai = { body: { resultat: RUN, kvot: { anvant: 2, max: 40 } } };
    await page.evaluate(() => { closeSheet(); showOtherLog(today()) });
    await page.fill('#aiTxt', 'sprang 28 min');
    net.ai = { body: { resultat: { ...RUN, minuter: 28, km: 5 }, kvot: { anvant: 2, max: 40 } } };
    await page.click('[data-aitolka]'); await page.waitForTimeout(400);
    ok(await page.inputValue('#runMin') === '28' && await page.inputValue('#runKm') === '' && /fill/.test(await page.getAttribute('#runKm', 'class')) && await page.getAttribute('#runKm', 'placeholder') === 'fyll i', 'km (5) står inte i texten: tomt och "fyll i"');
    const n0 = await page.evaluate(() => S.log.length);
    await page.click('.sticky [data-close]'); await page.waitForTimeout(200);
    ok(await page.evaluate(n => S.log.length === n, n0) && !(await sheetOpen(page)), 'Avbryt: inget sparas');
    ok(await page.evaluate(() => evLoad('rs-ev').some(e => e.h === 'ai_forslag' && e.f1 === 'forkastat' && e.f2 === 'lopning')), 'händelse: AI-förslag förkastat');
    await page.evaluate(() => showOtherLog(today()));
    ok(await page.inputValue('#aiTxt') === 'sprang 28 min', 'texten finns kvar när arket öppnas igen');
    allErrs.push(...errs); await ctx.close();
  }

  // ---------- 5. Fel: kvot slut, serverfel, inget nät, funktionen saknas, otolkbart ----------
  {
    const { ctx, page, net, errs } = await open({ settings: { ...OLD_SETTINGS, ai: { on: true, consentAt: 1 }, aiOffer: 'ja' } });
    const cases = [
      ['kvot slut', { status: 429, body: { fel: 'kvot_slut', kvot: { anvant: 40, max: 40 } } }, /Veckans tolkningar är slut/],
      ['serverfel', { status: 502, body: { fel: 'serverfel' } }, /fungerade inte just nu/],
      ['inget nät', { abort: true }, /Ingen anslutning/],
      ['funktionen saknas (404)', { status: 404, raw: 'Function not found' }, /går inte att nå just nu/],
      ['otolkbart', { body: { resultat: { typ: 'otolkbart', titel: '', minuter: null, km: null, anstrangning: null, kandes: null, ovningar: [] } } }, /gick inte att tolka som träning/],
      ['trasigt svar', { raw: '<html>fel</html>' }, /fungerade inte just nu/],
    ];
    const txt = 'simmade 1000 m, en halvtimme';
    for (const [name, resp, re] of cases) {
      await page.evaluate(() => { closeSheet(); showOtherLog(today()) });
      await page.fill('#aiTxt', txt); net.ai = resp;
      const n0 = await page.evaluate(() => S.log.length);
      await page.click('[data-aitolka]'); await page.waitForTimeout(350);
      const msg = (await page.textContent('.aimsg')) || '';
      ok(re.test(msg) && await page.inputValue('#aiTxt') === txt && !!(await page.$('#othMin')) && await sheetOpen(page) && await page.evaluate(n => S.log.length === n, n0) && !(await page.$('[data-aitolka][disabled]')),
        `${name}: lugn rad ("${msg.trim()}"), texten och formuläret finns kvar`);
    }
    await shot(page, 'fel-ljust');
    ok(await page.evaluate(() => /40 av 40/.test(aiKvotTxt())), 'kvot slut syns i kvoten');
    ok(await page.evaluate(() => !needLogin && !netFail), 'fel från AI-tjänsten påverkar inte inloggning eller synk');
    // Härledda tal
    const nums = await page.evaluate(() => { const N = aiNums('cyklade 1 h 15 min, 5000 m simning, en halvtimme, 7,5 km'); return [75, 5, 30, 7.5, 1, 15].map(v => N.has(v)) });
    ok(nums.every(Boolean), 'tal ur texten: 1 h 15 min = 75, 5000 m = 5 km, en halvtimme = 30, 7,5 med komma');
    const titles = await page.evaluate(() => [aiRunTitle('sprang 6,2 km intervaller med gång i backe', 'Löppass'), aiRunTitle('tempo 5 km', ''), aiRunTitle('sprang 5 km', 'Löppass'), aiRunTitle('intervaller', 'Kvällsrunda')]);
    ok(JSON.stringify(titles) === JSON.stringify(['Intervaller', 'Tempopass', 'Löppass', 'Kvällsrunda']), `titel för löppass ur texten (${titles.join(', ')})`);
    // Intervaller: titel och ändrad känsla
    net.ai = { body: { resultat: { typ: 'lopning', titel: 'Löppass', minuter: 41, km: 6.2, anstrangning: null, kandes: 'tungt', ovningar: [] } } };
    await page.evaluate(() => { closeSheet(); showOtherLog(today()) }); await page.fill('#aiTxt', 'Sprang 6.2km intervaller med lite gång i backe som avslut på 41 min, kändes tungt');
    await page.click('[data-aitolka]'); await page.waitForTimeout(350);
    ok(await page.textContent('#sheetBody h1') === 'Intervaller' && await page.inputValue('#runKm') === '6,2' && await page.inputValue('#runMin') === '41', 'intervallpass: titeln blir "Intervaller", 6,2 km och 41 min');
    await page.click('[data-aikand="lagom"]');
    ok(await page.getAttribute('[data-aikand="lagom"]', 'aria-pressed') === 'true' && await page.getAttribute('[data-aikand="tungt"]', 'aria-pressed') === 'false', 'känslan går att ändra');
    await page.click('[data-aisaverun]'); await page.waitForTimeout(200);
    const LI = await page.evaluate(() => S.log[S.log.length - 1]);
    ok(LI.title === 'Intervaller' && LI.kand === 'lagom' && LI.viaAndrad === true && LI.km === 6.2, 'sparas med titel, ändrad känsla och markeras som ändrat');
    // Annan träning: förslaget öppnas i arket för annan träning
    net.ai = { body: { resultat: { typ: 'annat', titel: 'Simning', minuter: 30, km: 1, anstrangning: null, kandes: 'lagom', ovningar: [] } } };
    await page.evaluate(() => { closeSheet(); showOtherLog(today()) }); await page.fill('#aiTxt', txt);
    await page.click('[data-aitolka]'); await page.waitForTimeout(350);
    ok(await page.evaluate(() => oth && oth.draft && oth.act === 'simning') && await page.inputValue('#othMin') === '30' && /Tolkat från din text/.test(await sheetText(page)) && !(await page.$('#aiTxt')), 'annat: förslaget fylls i arket Annan träning (simning, 30 min)');
    await page.click('[data-othsave]'); await page.waitForTimeout(200);
    const L = await page.evaluate(() => S.log[S.log.length - 1]);
    ok(L.type === 'annat' && L.activity === 'simning' && L.min === 30 && L.via === 'tolkning' && L.viaAndrad === false && L.kand === 'lagom', 'annat sparas via addLog, oförändrat');
    allErrs.push(...errs); await ctx.close();
  }

  // ---------- 6. Tidigare dag ("Lägg till ett pass") ----------
  {
    const { ctx, page, net, errs } = await open({ settings: { ...OLD_SETTINGS, ai: { on: true, consentAt: 1 }, aiOffer: 'ja' } });
    await page.evaluate(() => { dayOff = -2; render() }); await page.waitForTimeout(150);
    ok(!!(await page.$('#aiTxt')), 'tidigare dagar: fältet finns under "Lägg till ett pass"');
    net.ai = { body: { resultat: { typ: 'rorlighet', titel: 'Rörlighet', minuter: 10, km: null, anstrangning: null, kandes: null, ovningar: [] } } };
    await page.fill('#aiTxt', 'rörlighet höfter 10 min'); await page.click('[data-aitolka]'); await page.waitForTimeout(350);
    ok(net.userCalls[0].body.underlag.datum === await page.evaluate(() => dkey(addDays(new Date(), -2))), 'datumet är den valda dagen');
    ok(await page.inputValue('#qlMin') === '10' && /Tolkat från din text/.test(await sheetText(page)), 'rörlighet: förslaget fylls i snabbloggen');
    await page.click('[data-qlsave]'); await page.waitForTimeout(200);
    const r = await page.evaluate(() => { const k = dkey(addDays(new Date(), -2)), L = S.log[S.log.length - 1]; return { L, ok: dayFloor(k).ok, mob: day(k).mob } });
    ok(r.L.type === 'rörlighet' && r.L.date === net.userCalls[0].body.underlag.datum && r.L.via === 'tolkning' && r.L.retro === 1 && r.mob, 'sparas på den dagen (efterhand) och dagen räknar rörligheten');
    await shot(page, 'tidigare-dag-ljust');
    allErrs.push(...errs); await ctx.close();
  }

  // ---------- 7. Anonym statistik ----------
  {
    const { ctx, page, net, errs } = await open({ scheme: 'dark' });
    await page.evaluate(() => { go('jag'); setOpen.add('ai'); render() }); await page.waitForTimeout(150);
    await page.click('[data-settog="stats"]'); await page.waitForTimeout(200);
    const st = await page.evaluate(() => ({ s: S.settings.stats, id: S.settings.statsId, ai: S.settings.ai }));
    ok(st.s && st.s.on && st.s.consentAt > 0 && /^[0-9a-f-]{36}$/.test(st.id) && !(st.ai && st.ai.on), 'statistik på: eget samtycke, pseudonym-id skapas, AI-hjälpen påverkas inte');
    await shot(page, 'jag-statistik-morkt');
    await page.evaluate(() => {
      go('idag'); logMove('trappa', true); moveIdx = 0;
      document.querySelector('[data-movenext]') && document.querySelector('[data-movenext]').click();
      startPause(3, 'resa'); endPause();
      const ts = Date.now(); addLog({ type: 'rörlighet', date: today(), title: 'Rörlighet', min: 5 }); setKand(S.log[S.log.length - 1].ts, 'latt');
    });
    const ev = await page.evaluate(() => evLoad('rs-ev'));
    const kinds = new Set(ev.map(e => e.h));
    ok(['rorelsepaus', 'inte_pa_topp', 'pass', 'kandes'].every(k => kinds.has(k)), `händelser sparas i kön (${[...kinds].join(', ')})`);
    ok(ev.every(e => Object.keys(e).sort().join() === 'd,f1,f2,f3,h' && /^\d{4}-\d{2}-\d{2}$/.test(e.d) && [e.f1, e.f2, e.f3].every(f => f === null || /^[a-z0-9_]{1,20}$/.test(f))), 'bara datum, händelsetyp och korta koder');
    const rp = ev.find(e => e.h === 'rorelsepaus');
    ok(rp && rp.f1 === 'puls' && ['tidig', 'formiddag', 'lunch', 'eftermiddag', 'kvall', 'sen'].includes(rp.f2), `rörelsepaus: sort och tidsfönster (${rp && rp.f1}, ${rp && rp.f2})`);
    ok(ev.some(e => e.h === 'inte_pa_topp' && e.f1 === 'd3' && e.f2 === 'resa'), '"Inte på topp": längd och skäl');
    await page.evaluate(() => { localStorage.removeItem('rs-ev-day'); return evFlush() }); await page.waitForTimeout(200);
    ok(net.ev.length === 1, 'kön skickas i en klump');
    const rows = net.ev[0] ? net.ev[0].body : [];
    ok(rows.length === ev.length && rows.every(r => Object.keys(r).sort().join() === 'dag,f1,f2,f3,handelse,pid' && r.pid === st.id), 'raderna: pid, dag, händelse och koder – inget annat');
    ok(!JSON.stringify(rows).includes(USER.id) && !JSON.stringify(rows).includes(USER.email), 'inget användar-id eller e-post i statistiken');
    ok(net.ev[0] && /return=minimal/.test(net.ev[0].headers['prefer'] || ''), 'skickas utan att läsa tillbaka (bara lägga till)');
    ok(await page.evaluate(() => evLoad('rs-ev').length === 0 && evLoad('rs-ev-sent').length > 0), 'skickade flyttas till "skickade"');
    await page.evaluate(() => { logMove('trappa', true); return evFlush() }); await page.waitForTimeout(150);
    ok(net.ev.length === 1 && await page.evaluate(() => evLoad('rs-ev').length === 1), 'högst en gång per dag: nya händelser väntar till i morgon');
    await page.evaluate(() => { go('jag'); setOpen.add('ai'); render() }); await page.waitForTimeout(100);
    await page.click('[data-evsee]'); await page.waitForTimeout(100);
    const see = await sheetText(page);
    ok(/Rörelsepaus gjord · pulshöjande/.test(see) && /skickad/.test(see) && /väntar/.test(see) && /Inte på topp startat · 3 dagar · på resa/.test(see), '"Se vad som skickas" visar händelserna i klartext');
    await shot(page, 'se-vad-som-skickas-morkt');
    await page.evaluate(() => closeSheet()); await page.evaluate(() => { go('jag'); setOpen.add('ai'); render() });
    await page.click('[data-evstop]'); await page.waitForTimeout(150);
    const st2 = await page.evaluate(() => ({ s: S.settings.stats, id: S.settings.statsId, q: evLoad('rs-ev').length }));
    ok(!st2.s.on && st2.id !== st.id && st2.q === 0, '"Sluta dela" stänger av, tömmer kön och byter pseudonym-id');
    await page.evaluate(() => { logMove('trappa', true); localStorage.removeItem('rs-ev-day'); return evFlush() }); await page.waitForTimeout(150);
    ok(net.ev.length === 1 && await page.evaluate(() => evLoad('rs-ev').length === 0), 'efter "Sluta dela": inga nya händelser');
    // Fel vid sändning påverkar inte appen
    await page.evaluate(() => { S.settings.stats = { on: true, consentAt: 1 }; logMove('trappa', true); localStorage.removeItem('rs-ev-day') });
    await ctx.route(/rest\/v1\/handelser/, r => r.abort('internetdisconnected'));
    await page.evaluate(() => evFlush()); await page.waitForTimeout(150);
    ok(await page.evaluate(() => evLoad('rs-ev').some(e => e.h === 'rorelsepaus') && !netFail), 'fel vid sändning ignoreras, kön finns kvar till nästa dag');
    ok(net.aiCalls.length === 0, 'statistik utan AI-hjälp gör inga AI-anrop');
    allErrs.push(...errs); await ctx.close();
  }

  // ---------- 8. Befintlig användare med äldre data ----------
  for (const scheme of ['light', 'dark']) {
    const { ctx, page, net, errs } = await open({ scheme, log: OLD_LOG });
    const AIK = ['ai', 'stats', 'statsId', 'aiOffer'];
    const snap = () => page.evaluate(K => JSON.stringify({ s: Object.fromEntries(K.map(k => [k, S.settings[k]])), onb: S.settings.onb, th: S.settings.theme, l: S.log }), AIK);
    const snap0 = await snap();
    for (const t of ['idag', 'kost', 'vecka', 'bibliotek', 'framsteg', 'jag', 'idag']) { await page.evaluate(t => go(t), t); await page.waitForTimeout(120) }
    const snap1 = await snap();
    const s = await page.evaluate(() => S.settings);
        ok(snap0 === snap1 && !('ai' in s) && !('stats' in s) && !('statsId' in s) && !('aiOffer' in s), `befintlig användare (${scheme}): inget ändras i inställningar eller loggar`);
    ok(await page.evaluate(() => S.log.length === 2 && S.log[0].ex[0].sets.length === 2 && !S.log.some(l => 'via' in l)), `befintliga loggar orörda (${scheme})`);
    ok(!net.writes.some(w => /"ai"|"stats"|statsId|aiOffer|"via"/.test(w)), `inga AI-fält skrivs till molnet (${scheme})`);
    ok(net.aiCalls.length === 0 && net.ev.length === 0, `inga AI-anrop och ingen statistik (${scheme})`);
    allErrs.push(...errs); await ctx.close();
  }

  ok(allErrs.length === 0, 'inga JS-fel' + (allErrs.length ? ': ' + allErrs.slice(0, 5).join(' | ') : ''));
  await browser.close(); srv.close();
  let fail = 0; out.forEach(([c, m]) => { console.log((c ? 'OK  ' : 'FEL ') + m); if (!c) fail++ });
  console.log(fail ? `${fail} FEL av ${out.length}` : `ALLA OK (${out.length} kontroller)`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
