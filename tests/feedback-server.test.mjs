// Tester för serverfunktionen "feedback" (supabase/functions/feedback/regler.ts). Kör: node tests/feedback-server.test.mjs
import { valideraFeedback, mejl, tillatOrigin, BILD_TECKEN } from '../supabase/functions/feedback/regler.ts';
const out = [], ok = (c, m) => out.push([!!c, m]);
const bra = o => ({ typ: 'fel', text: ' Rutan hoppar. ', version: '2026-12-29', enhet: 'iPhone', bilder: [], ...o });
ok(valideraFeedback(bra()).text === 'Rutan hoppar.', 'giltig feedback godkänns');
ok(valideraFeedback(bra({ bilder: ['/9j/AAAA', '/9j/BBBB', '/9j/CC=='] })), 'upp till tre JPEG-bilder');
ok(!valideraFeedback(bra({ bilder: Array(4).fill('/9j/AAAA') })) && !valideraFeedback(bra({ bilder: ['iVBORw0K'] })) && !valideraFeedback(bra({ bilder: ['/9j/<script>'] })) && !valideraFeedback(bra({ bilder: ['/9j/' + 'A'.repeat(BILD_TECKEN)] })), 'för många, för stora och andra filer nekas');
ok(!valideraFeedback(bra({ typ: 'annat' })) && !valideraFeedback(bra({ text: '  ' })) && !valideraFeedback(bra({ text: 'x'.repeat(2001) })) && !valideraFeedback(bra({ extra: 1 })) && !valideraFeedback(null), 'fel typ, tom eller för lång text och extra fält nekas');
const m = mejl('fel', 'test@example.com');
ok(m.to[0] === 'test@example.com' && /fel/.test(m.subject) && m.text.includes('#feedback') && /idé/.test(mejl('ide', 'x').subject), 'mejlet säger typen och har en länk');
ok(tillatOrigin('https://zebastianolsson.github.io') && tillatOrigin('http://localhost:8080') && !tillatOrigin('https://example.com') && !tillatOrigin(null), 'bara appens adress');
let fel = 0; out.forEach(([c, t]) => { console.log((c ? 'OK  ' : 'FEL ') + t); if (!c) fel++ });
console.log(fel ? `${fel} FEL av ${out.length}` : `ALLA OK (${out.length} kontroller)`); process.exit(fel ? 1 : 0);
