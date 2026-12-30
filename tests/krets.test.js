// Tester för Min krets: vad sidan förklarar, listan, hejarop, inbjudan och att lämna. All data är påhittad.
// Kör: python src/build.py && node tests/krets.test.js   (SKARM=mapp sparar skärmbilder)
const { chromium } = require('playwright');
const { serve, makeOpen, USER, CORS } = require('./ai-harness.js');
const BASE = { onb: { preset: true }, strength: 3, cardio: 2, stepGoal: 8000, theme: 'auto', sound: false, mode: 'gen', level: 2, equip: 'gym', minutes: 45, aiOffer: 'nej', goals: ['styrka'], goal: 'styrka', vardag: 'lite', vardagVald: 1, runLevel: '10k', issues: [] };
const out = [], ok = (c, m) => out.push([!!c, m]);
const rad = (id, namn, lage, jag, krets = 'k1', knamn = 'Min krets') => ({ krets, namn: knamn, kod: 'ABCD1234', anvandare: id, visningsnamn: namn, ar_jag: !!jag, lage });
const JAG = rad(USER.id, 'Test', 'tom', true), ALLA = [JAG, rad('u2', 'Alva', 'hel'), rad('u3', 'Bo', 'tom'), rad('u4', 'Cleo', 'neutral')];
(async () => {
  const srv = await serve(), br = await chromium.launch(), url = `http://localhost:${srv.address().port}/`, open = makeOpen(br, url);
  const start = async (rows, { lang = 'sv', scheme = 'light', settings = {} } = {}) => {
    const o = await open({ settings: { ...BASE, lang, ...settings }, scheme, locale: lang === 'en' ? 'en-GB' : 'sv-SE' }), k = { rows, anrop: [] };
    await o.ctx.route(/supabase\.co\/rest\/v1\/(rpc\/(krets|skapa|ga_med)|krets_)/, r => { const q = r.request(), m = q.method(), u = q.url();
      if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
      if (/krets_idag/.test(u)) return r.fulfill({ headers: CORS, json: k.rows });
      k.anrop.push({ m, u, b: q.postData() });
      if (/skapa_krets/.test(u)) { k.rows = [JAG]; return r.fulfill({ headers: CORS, json: { kod: 'ABCD1234', namn: JSON.parse(q.postData()).p_namn } }) }
      if (/krets_namn_for_kod/.test(u)) return r.fulfill({ headers: CORS, json: { namn: 'Min krets', medlem: false } });
      if (/ga_med/.test(u)) { k.rows = ALLA; return r.fulfill({ headers: CORS, json: { namn: 'Min krets' } }) }
      return m === 'GET' ? r.fulfill({ headers: CORS, json: [] }) : r.fulfill({ status: 204, headers: CORS, body: '' }) });
    await o.page.evaluate(async l => { if (l === 'en' && !EN) { localStorage.setItem('rs-lang', 'en'); location.reload() } }, lang); await o.page.waitForTimeout(600);
    await o.page.evaluate(async () => { window.__delat = []; navigator.share = async x => { __delat.push(x) }; jagTill('c'); await kLoad(true); render() }); await o.page.waitForTimeout(150);
    return { ...o, k, p: o.page, bild: async (n, sel = '[data-sec="c"]') => { if (process.env.SKARM) await o.page.locator(sel).first().screenshot({ path: `${process.env.SKARM}/${n}-${lang}-${scheme}.png` }) } } };
  const ryms = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

  for (const [lang, scheme] of [['sv', 'light'], ['sv', 'dark'], ['en', 'light']]) {
    const n = `${lang} ${scheme}`;
    { const { p, errs, ctx, bild } = await start([JAG], { lang, scheme }); await p.setViewportSize({ width: 390, height: 1500 }); await bild('ensam');
      ok(await p.locator('#kBox .btn:visible').count() === 1, n + ': ensam har en enda synlig knapp');
      ok(await p.locator('#kBox .kex .kd').count() === 3, n + ': exemplet visar de tre prickarna');
      await p.evaluate(() => document.querySelectorAll('#kBox details').forEach(d => d.open = true)); await bild('ensam-oppen');
      if (lang === 'en') { const t = await p.locator('#view').innerText(); ok(!/[åäöÅÄÖ]|krets/i.test(t), 'engelska: ingen svensk text ' + t.match(/.*([åäöÅÄÖ]|krets).*/i)) }
      ok(await ryms(p), n + ': ryms på bredden'); ok(!errs.length, n + ': inga JS-fel ' + errs.join('|')); await ctx.close() }
    { const { p, errs, ctx, k, bild } = await start(ALLA, { lang, scheme }); await p.setViewportSize({ width: 390, height: 1500 }); await bild('flera');
      ok(await p.locator('#kBox .klist li').count() === 4 && await p.locator('#kBox .kex').count() === 0, n + ': listan visar alla i ord, utan exempel');
      await p.click('#kBox [data-kpepp="u2"]'); await p.waitForTimeout(200);
      ok(k.anrop.some(a => /krets_pepp/.test(a.u) && a.m === 'POST' && /"till":"u2"/.test(a.b)), n + ': hejarop skickas från listan');
      ok(await p.locator('#kBox [data-kpepp="u2"]').count() === 0 && await p.evaluate(() => tab === 'jag' && jagSida === 'c'), n + ': skickat visas och sidan ligger kvar öppen');
      await p.evaluate(() => go('idag')); await p.click('.kp[data-kp="u3"]');
      ok(/Bo: (Inte än i dag|Not yet today)/.test(await p.locator('.ksel').innerText()), n + ': pricken på Idag förklaras i ord'); await bild('idag', '#view');
      ok(await ryms(p), n + ': Idag ryms'); ok(!errs.length, n + ': flera, inga JS-fel ' + errs.join('|')); await ctx.close() }
  }
  { const { p, ctx, k, errs, bild } = await start([]); await bild('ny'); await p.click('[data-kcreate]'); await p.waitForTimeout(300);
    ok(k.anrop.some(a => /skapa_krets/.test(a.u) && JSON.parse(a.b).p_namn === 'Min krets'), 'ny: kretsen skapas med förvalt namn');
    const d = await p.evaluate(() => __delat); ok(d.length === 1 && /\?krets=ABCD1234/.test(d[0].url) && /min krets i JuztMove/.test(d[0].text), 'ny: länken delas direkt');
    await p.click('[data-sec="cmer"]>summary'); await p.waitForTimeout(80); await p.fill('#kNy', 'Nytt namn'); await p.click('[data-krename]'); await p.waitForTimeout(300);
    ok(k.anrop.some(a => a.m === 'PATCH' && /Nytt namn/.test(a.b)), 'namnet sparas'); ok(await p.locator('[data-sec="cmer"][open]').count() === 1, 'fältet ligger kvar öppet efter att namnet sparats');
    await p.locator('[data-kpause]').click(); await p.waitForTimeout(200); ok(k.anrop.some(a => /krets_delning/.test(a.u) && /"pausad":true/.test(a.b || '')), 'pausen sparas');
    await p.click('[data-kleave]'); ok(/Ta bort kretsen\?/.test(await p.locator('.confirm').innerText()), 'ensam: frågan gäller att ta bort'); k.rows = []; await p.click('[data-cyes]'); await p.waitForTimeout(300);
    ok(k.anrop.some(a => a.m === 'DELETE' && /krets_medlem\?krets=eq\.k1/.test(a.u)) && await p.locator('[data-kcreate]').count() === 1, 'ensam: kretsen tas bort och startläget visas');
    ok(!errs.length, 'ny: inga JS-fel ' + errs.join('|')); await ctx.close() }
  { const { p, ctx, k, errs, bild } = await start([]); await p.click('[data-sec="ckod"]>summary'); await p.fill('#kKod', 'abcd1234'); await p.click('[data-kcode]'); await p.waitForTimeout(400);
    ok(/Gå med i kretsen\?/.test(await p.locator('#sheet').innerText()), 'inbjudan: rubriken säger kretsen'); await bild('inbjudan', '#sheet');
    await p.click('[data-kjoinyes]'); await p.waitForTimeout(400); ok(k.anrop.some(a => /ga_med/.test(a.u)) && await p.locator('#kBox .klist li').count() === 4, 'inbjudan: man går med och ser de andra');
    ok(!errs.length, 'inbjudan: inga JS-fel ' + errs.join('|')); await ctx.close() }
  { const { p, ctx } = await start([...ALLA, rad(USER.id, 'Test', 'tom', true, 'k2', 'A|B')], { settings: { vardag: 'full' } });
    ok(await p.locator('#kBox .kret').count() === 2 && /krävs lite rörelse och lite rörlighet/.test(await p.locator('#kBox').innerText()), 'två kretsar, och regeln följer läget för vardagsrörelse');
    await p.click('[data-sec="cmer"]>summary'); await p.locator('[data-kleave^="k2"]').click(); ok(/Ta bort A\|B\?/.test(await p.locator('.confirm').innerText()), 'namn med särskilda tecken fungerar'); await ctx.close() }
  await br.close(); srv.close();
  const fel = out.filter(r => !r[0]); fel.forEach(r => console.log('FEL ' + r[1])); console.log(`${out.length - fel.length} av ${out.length} godkända`); process.exit(fel.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
