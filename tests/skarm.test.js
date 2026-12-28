// Tester för att hålla skärmen tänd under löppass: wake lock, reservvideo, status och logg.
// Kör: python src/build.py && node tests/skarm.test.js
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
const IOS = v => `Mozilla/5.0 (iPhone; CPU iPhone OS ${v.replace('.', '_')} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${v} Mobile/15E148 Safari/604.1`;

(async () => {
  const srv = await serve(), browser = await chromium.launch(), url = `http://localhost:${srv.address().port}/`, out = [], ok = (c, m) => out.push([!!c, m]), errs = [];
  /* Mockar: wakeLock (ok/nekas/saknas) och video (spelar/nekas). Varje anrop loggas med om det skedde i en användargest. */
  async function setup(o) {
    const ctx = await browser.newContext({ locale: 'sv-SE', viewport: { width: 390, height: 844 }, ...(o.ua ? { userAgent: o.ua } : {}) });
    await ctx.addInitScript(o => {
      window.__ev = []; const ua = () => !!(navigator.userActivation && navigator.userActivation.isActive);
      if (o.wl === 'none') { delete Navigator.prototype.wakeLock; try { delete navigator.wakeLock } catch (e) {} }
      else Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: type => { window.__ev.push('req' + (ua() ? '*' : ''));
        if (o.wl === 'reject') return Promise.reject(new DOMException('nekad', 'NotAllowedError'));
        const l = new EventTarget(); l.released = false; l.release = async () => { if (l.released) return; l.released = true; window.__ev.push('rel'); l.dispatchEvent(new Event('release')) }; window.__lock = l; return Promise.resolve(l) } } });
      if (o.standalone === true) Object.defineProperty(navigator, 'standalone', { configurable: true, value: true });
      if (o.standalone === 'mq') { const mm = window.matchMedia.bind(window); window.matchMedia = q => /display-mode: standalone/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : mm(q) }
      Object.defineProperty(HTMLMediaElement.prototype, 'paused', { configurable: true, get() { return !this.__on } });
      HTMLMediaElement.prototype.play = function () { window.__ev.push('play' + (ua() ? '*' : '')); if (o.vid === 'fail') return Promise.reject(new DOMException('nej', 'NotAllowedError')); this.__on = true; return Promise.resolve() };
      HTMLMediaElement.prototype.pause = function () { if (!this.__on) return; this.__on = false; window.__ev.push('vpause'); this.dispatchEvent(new Event('pause')) };
      window.__logs = []; const ci = console.info.bind(console); console.info = (...a) => { window.__logs.push(a.join(' ')); ci(...a) };
      window.__hide = h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')) };
    }, o);
    await ctx.route(/supabase\.co/, r => r.fulfill({ json: [] }));
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto(url); await p.waitForTimeout(400);
    await p.evaluate(() => { closeSheet(); S.settings.v10 = 11.5; startRun('r-prog') }); await p.waitForTimeout(100);
    const ev = async () => { await p.waitForTimeout(60); return p.evaluate(() => window.__ev.join(',')) }, evp = async () => (await ev()).replace(/\*/g, ''), status = () => p.textContent('#rvWake');
    return { ctx, p, ev, evp, status };
  }

  // Ren funktion: iOS-version ur user agent
  {
    const { ctx, p } = await setup({ wl: 'ok' });
    const v = await p.evaluate(([a, b]) => [iosVersion(a, 5), iosVersion(b, 5), iosVersion('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15', 5), iosVersion('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.4 Safari/605.1.15', 0), iosVersion('Mozilla/5.0 (Linux; Android 14) Chrome/120', 5)], [IOS('17.5'), IOS('18.4')]);
    ok(v[0] === 17.05 && v[1] === 18.04 && v[2] === 17.04 && v[3] === null && v[4] === null, `iosVersion: iPhone 17.5 → ${v[0]}, 18.4 → ${v[1]}, iPad som Mac → ${v[2]}, Mac → ${v[3]}, Android → ${v[4]}`);
    await ctx.close();
  }
  // A. Wake lock fungerar
  {
    const { ctx, p, ev, evp, status } = await setup({ wl: 'ok' });
    ok(await ev() === '' && !(await status()).trim(), 'före start: inget lås, ingen status');
    await p.click('[data-runplay]');
    ok(await ev() === 'req*', 'Starta: wake lock begärs direkt i klicket (användargest)');
    ok(/Skärmen hålls tänd/.test(await status()), 'status: Skärmen hålls tänd');
    await p.evaluate(() => window.__lock.release()); await p.waitForTimeout(500);
    ok(/^req,rel,req$/.test(await evp()), `systemet släpper låset → begärs igen direkt (${await evp()})`);
    await p.evaluate(() => { window.__hide(true); window.__lock.release() }); await p.waitForTimeout(500);
    ok(/rel$/.test(await evp()), 'appbyte (dold sida): inget nytt försök medan sidan är dold');
    await p.evaluate(() => window.__hide(false));
    ok(/rel,req$/.test(await evp()), 'tillbaka till appen: låset återtas');
    await p.click('[data-runplay]');
    ok(/req,rel$/.test(await evp()) && /Pausat – skärmen kan släckas/.test(await status()), 'Paus: låset släpps och skärmen kan släckas');
    await p.click('[data-runplay]');
    ok(/rel,req\*$/.test(await ev()), 'Fortsätt: låset begärs i klicket');
    ok(!/play/.test(await ev()), 'ingen video när wake lock fungerar');
    await p.click('[data-wakelog]'); const lg = await status();
    ok(/Metod: wake lock/.test(lg) && /wake lock aktivt/.test(lg) && /släpptes av systemet/.test(lg) && /begär wake lock igen/.test(lg) && /sidan dold/.test(lg), 'tryck på statusraden: metod och logg syns');
    ok(await p.evaluate(() => window.__logs.some(l => l.startsWith('[skärm] wake lock aktivt'))), 'loggas till konsolen ([skärm] …)');
    await p.click('[data-runclose]');
    ok(/rel$/.test(await ev()), 'Avsluta: låset släpps');
    await ctx.close();
  }
  // B. Wake lock saknas → video i samma klick
  {
    const { ctx, p, ev, evp, status } = await setup({ wl: 'none' });
    await p.click('[data-runplay]');
    ok(await ev() === 'play*', 'utan wake lock: videon startas i klicket');
    ok(/Skärmen hålls tänd/.test(await status()), 'status: Skärmen hålls tänd (video)');
    ok(await p.evaluate(() => { const v = document.querySelector('video.wakevid'), r = v.getBoundingClientRect(); return v.muted && v.loop && v.hasAttribute('playsinline') && r.width <= 1 && r.height <= 1 && getComputedStyle(v).pointerEvents === 'none' }), 'videon: muted, loop, playsinline, 1×1 px');
    await p.click('[data-runplay]');
    ok(/play\*,vpause$/.test(await ev()), 'Paus: videon stoppas');
    await p.click('[data-runplay]');
    ok(/vpause,play\*$/.test(await ev()), 'Fortsätt: videon startas i klicket');
    await p.evaluate(() => window.__hide(true)); ok(/play,vpause$/.test(await evp()), `dold sida: videon stoppas (${await evp()})`);
    await p.evaluate(() => window.__hide(false)); ok(/vpause,play$/.test(await evp()), 'synlig igen: videon startas igen');
    await p.click('[data-runclose]'); ok(/vpause$/.test(await ev()), 'Avsluta: videon stoppas');
    await ctx.close();
  }
  // C. Wake lock nekas → video
  {
    const { ctx, p, ev, evp, status } = await setup({ wl: 'reject' });
    await p.click('[data-runplay]'); await p.waitForTimeout(100);
    ok(/^req\*,play/.test(await ev()) && /Skärmen hålls tänd/.test(await status()), `wake lock nekas → videon tar över (${await ev()})`);
    await p.click('[data-wakelog]'); ok(/nekades: NotAllowedError/.test(await status()), 'loggen visar varför');
    await ctx.close();
  }
  // D. Båda misslyckas → varning
  {
    const { ctx, p, ev, evp, status } = await setup({ wl: 'none', vid: 'fail' });
    await p.click('[data-runplay]'); await p.waitForTimeout(100);
    ok(/Skärmen kan släckas – ändra Automatisk låsning i Inställningar/.test(await status()), 'båda misslyckas: varning om Automatisk låsning');
    await p.click('[data-wakeretry]');
    ok(/play\*,play\*$/.test(await ev()), 'Försök igen: nytt försök i en användargest');
    await ctx.close();
  }
  // E. iOS-hemskärmsapp före 18.4: wake lock + video
  for (const [v, st, want] of [['17.5', true, 'båda'], ['18.4', true, 'båda'], ['18.6', 'mq', 'båda'], ['17.5', false, 'lås'], ['18.4', false, 'lås']]) {
    const { ctx, p, ev, evp, status } = await setup({ wl: 'ok', ua: IOS(v), standalone: st });
    await p.click('[data-runplay]'); const e = await ev();
    if (want === 'båda') ok(/req\*/.test(e) && /play\*/.test(e) && /Skärmen hålls tänd/.test(await status()), `iOS ${v} hemskärmsapp${st === 'mq' ? ' (display-mode)' : ''}: wake lock + video i klicket (${e})`);
    else ok(e === 'req*', `iOS ${v} ${st ? 'hemskärmsapp' : 'i Safari'}: bara wake lock (${e})`);
    await ctx.close();
  }
  // G. iOS-hemskärmsapp: videon startas om, debugrad via långt tryck
  {
    const { ctx, p, ev, evp, status } = await setup({ wl: 'ok', ua: IOS('18.4'), standalone: true });
    ok(await p.isHidden('#rvDbg'), 'debugraden är dold från början');
    await p.click('[data-runplay]');
    await p.evaluate(() => document.querySelector('video.wakevid').pause()); await p.waitForTimeout(600);
    ok(/vpause,play$/.test(await evp()), `systemet pausar videon medan sidan syns → startas om (${await evp()})`);
    await p.evaluate(() => window.__hide(true)); await p.evaluate(() => window.__lock.release()); await p.waitForTimeout(450);
    ok(/vpause/.test((await evp()).split(',').slice(-2).join()), 'appbyte: videon stoppas');
    await p.evaluate(() => window.__hide(false)); const e2 = (await evp()).split(',').slice(-2).sort().join();
    ok(e2 === 'play,req', `tillbaka: både wake lock och video återtas (${e2})`);
    await p.click('[data-runplay]');
    ok(/vpause/.test((await evp()).split(',').slice(-2).join()) && /rel/.test((await evp()).split(',').slice(-2).join()), 'Paus: båda släpps');
    await p.click('[data-runplay]'); const e3 = (await ev()).split(',').slice(-2).sort().join();
    ok(e3 === 'play*,req*', `Återuppta: båda startas i klicket (${e3})`);
    const T = await (await p.$('#runT')).boundingBox(), cx = T.x + T.width / 2, cy = T.y + T.height / 2;
    await p.mouse.move(cx, cy); await p.mouse.down(); await p.waitForTimeout(250); await p.mouse.up(); await p.waitForTimeout(100);
    ok(await p.isHidden('#rvDbg'), 'kort tryck på timern: ingen debugrad');
    await p.mouse.down(); await p.waitForTimeout(850); await p.mouse.up(); await p.waitForTimeout(150);
    const d = await p.textContent('#rvDbg');
    ok(await p.isVisible('#rvDbg') && d === 'iOS: 18.4 · standalone: ja · wakeLock aktiv: ja · video spelar: ja', `långt tryck: debugrad "${d}"`);
    await p.evaluate(() => document.querySelector('video.wakevid').pause()); await p.waitForTimeout(100);
    ok(/video spelar: nej/.test(await p.textContent('#rvDbg')), 'debugraden uppdateras direkt');
    await p.waitForTimeout(600); ok(/video spelar: ja/.test(await p.textContent('#rvDbg')), 'och visar att videon startats om');
    await p.mouse.move(cx, cy); await p.mouse.down(); await p.mouse.move(cx + 40, cy); await p.waitForTimeout(850); await p.mouse.up();
    ok(await p.isVisible('#rvDbg'), 'långt tryck avbryts om fingret flyttas');
    await p.mouse.move(cx, cy); await p.mouse.down(); await p.waitForTimeout(850); await p.mouse.up(); await p.waitForTimeout(100);
    ok(await p.isHidden('#rvDbg'), 'nytt långt tryck döljer debugraden');
    ok(await p.textContent('[data-runplay]') === 'Paus', 'långt tryck pausar inte passet');
    await ctx.close();
  }
  // F. Passet ändras inte av statusraden
  {
    const { ctx, p } = await setup({ wl: 'ok' });
    await p.click('[data-runplay]'); const s0 = await p.evaluate(() => localStorage.getItem('rs-run'));
    await p.click('[data-wakelog]'); await p.click('[data-wakelog]');
    ok(await p.evaluate(() => localStorage.getItem('rs-run')) === s0 && await p.textContent('[data-runplay]') === 'Paus', 'statusraden ändrar inte passet');
    await ctx.close();
  }

  let fail = 0;
  for (const [c, m] of out) { console.log((c ? 'OK  ' : 'FEL ') + m); if (!c) fail++ }
  if (errs.length) { fail++; console.log('JS-fel: ' + errs.join(' | ')) }
  await browser.close(); srv.close();
  console.log(fail ? `${fail} FEL` : `ALLA OK (${out.length} kontroller)`);
  process.exit(fail ? 1 : 0);
})();
