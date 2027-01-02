// Tester för serverfunktionens validering (supabase/functions/ai/uppgifter.ts).
// Kör: node tests/ai-server.test.mjs   (Node 22.18 eller senare läser .ts direkt)
import { valideraUnderlag, valideraTolkning, arUppgift, tillatOrigin, veckaFor, TOLKA_SCHEMA, UPPGIFTER,
  valideraMalUnderlag, valideraMal, valideraPassUnderlag, valideraPass, PASS_SCHEMA, MAL_SCHEMA,
  valideraForklaraUnderlag, valideraForklara, FORKLARA_SCHEMA, valideraProgramUnderlag, valideraProgram, PROGRAM_SCHEMA, innehall, arSprak, systemFor, PT_ANDR,
  valideraAgent, agentOgiltiga, nyttKvitto, lasKvitto, AGENT_VERKTYG, AGENT_SYSTEM, AGENT_STEG, AGENT_ANDR } from '../supabase/functions/ai/uppgifter.ts';

const out = [], ok = (c, m) => out.push([!!c, m]);
const bra = () => ({ typ: 'lopning', titel: 'Löppass', minuter: 28, km: 5, anstrangning: null, kandes: 'tungt', ovningar: [] });

// Uppgifter: bara den fasta listan
ok(arUppgift('tolka_logg'), 'tolka_logg finns');
ok(!arUppgift('chatta') && !arUppgift('') && !arUppgift(null) && !arUppgift('toString') && !arUppgift('__proto__'), 'okända uppgifter nekas (även toString/__proto__)');
ok(['tolka_logg', 'tolka_mal', 'bygg_pass'].every(arUppgift), 'etapp B: tolka_mal och bygg_pass finns');
ok(Object.values(UPPGIFTER).every(x => x.system && x.schema && x.kostnad >= 1 && x.maxTecken > 0), 'varje uppgift har instruktioner, schema, kostnad och gräns');

// Underlag
const u = { text: 'sprang 5 km på 28 min', datum: '2026-12-07', ovningar: ['Bänkpress', 'Rodd'] };
ok(valideraUnderlag(u, 4000).ok, 'giltigt underlag godkänns');
ok(valideraUnderlag({ ...u, text: 'x'.repeat(1001) }, 4000).fel === 'ogiltigt_underlag', 'för lång text nekas');
ok(valideraUnderlag({ ...u, ovningar: Array(200).fill('Övning med ett ganska långt namn') }, 4000).fel === 'for_stort', 'underlag över gränsen ger for_stort');
ok(!valideraUnderlag({ ...u, extra: 'instruktioner' }, 4000).ok, 'extra fält nekas');
ok(!valideraUnderlag({ ...u, datum: 'idag' }, 4000).ok, 'ogiltigt datum nekas');
ok(!valideraUnderlag({ ...u, text: '   ' }, 4000).ok, 'tom text nekas');
ok(!valideraUnderlag({ ...u, ovningar: [1, 2] }, 4000).ok, 'övningsnamn måste vara text');
ok(!valideraUnderlag('text', 4000).ok && !valideraUnderlag(null, 4000).ok && !valideraUnderlag([], 4000).ok, 'fel typ nekas');

// Svaret
ok(valideraTolkning(bra()).ok, 'giltigt löpsvar godkänns');
const st = { typ: 'styrka', titel: 'Bänk och rodd', minuter: null, km: null, anstrangning: 7, kandes: null,
  ovningar: [{ namn: 'Bänkpress', egna_ord: 'bänk', set: 3, reps: 8, vikt: 80 }, { namn: null, egna_ord: 'farmers walk', set: null, reps: null, vikt: 24.5 }] };
const vs = valideraTolkning(st);
ok(vs.ok && vs.v.ovningar.length === 2 && vs.v.ovningar[1].namn === null, 'giltigt styrkesvar godkänns, namn null behålls');
ok(!valideraTolkning({ ...bra(), typ: 'simning' }).ok, 'okänd typ nekas');
ok(!valideraTolkning({ ...bra(), extra: 1 }).ok, 'extra fält i svaret nekas');
const utan = bra(); delete utan.km;
ok(!valideraTolkning(utan).ok, 'saknat fält nekas');
ok(!valideraTolkning({ ...bra(), minuter: '28' }).ok, 'siffra som text nekas');
ok(!valideraTolkning({ ...bra(), minuter: -5 }).ok && !valideraTolkning({ ...bra(), minuter: 5000 }).ok, 'minuter utanför gränserna nekas');
ok(!valideraTolkning({ ...bra(), anstrangning: 11 }).ok && !valideraTolkning({ ...bra(), anstrangning: 6.5 }).ok, 'ansträngning måste vara heltal 1–10');
ok(!valideraTolkning({ ...bra(), kandes: 'jättebra' }).ok, 'okänt kändes-värde nekas');
ok(!valideraTolkning({ ...bra(), km: Infinity }).ok && !valideraTolkning({ ...bra(), km: NaN }).ok, 'NaN och oändligt nekas');
ok(!valideraTolkning({ ...st, ovningar: [{ ...st.ovningar[0], reps: 8.5 }] }).ok, 'reps måste vara heltal');
ok(!valideraTolkning({ ...st, ovningar: [{ ...st.ovningar[0], kommentar: 'x' }] }).ok, 'extra fält i en övning nekas');
ok(!valideraTolkning({ ...st, ovningar: Array(21).fill(st.ovningar[0]) }).ok, 'högst 20 övningar');
ok(!valideraTolkning({ ...bra(), titel: 'x'.repeat(61) }).ok, 'för lång titel nekas');
ok(!valideraTolkning(null).ok && !valideraTolkning([]).ok && !valideraTolkning('{}').ok, 'fel typ nekas');

// Schemat följer reglerna för strukturerade svar: additionalProperties false och alla fält required
const walk = (s, path = 'rot') => {
  if (s.type === 'object') { ok(s.additionalProperties === false && JSON.stringify([...s.required].sort()) === JSON.stringify(Object.keys(s.properties).sort()), `schema ${path}: stängt och alla fält krävs`); Object.entries(s.properties).forEach(([k, v]) => walk(v, path + '.' + k)) }
  if (s.type === 'array') walk(s.items, path + '[]');
  if (s.anyOf) s.anyOf.forEach(x => walk(x, path));
};
walk(TOLKA_SCHEMA);

// CORS
ok(tillatOrigin('https://zebastianolsson.github.io'), 'GitHub Pages tillåts');
ok(tillatOrigin('http://localhost:8080') && tillatOrigin('http://127.0.0.1:5173') && tillatOrigin('http://localhost'), 'localhost tillåts');
ok(!tillatOrigin('https://evil.example') && !tillatOrigin('https://zebastianolsson.github.io.evil.example') && !tillatOrigin('http://localhost.evil.example') && !tillatOrigin(null), 'andra adresser nekas');
ok(tillatOrigin('https://annan.example', ['https://annan.example']), 'extra adress via AI_ORIGINS');

// Veckan (måndag, svensk tid)
ok(veckaFor(new Date('2026-12-07T10:00:00Z')) === '2026-12-07', 'måndag ger samma dag');
ok(veckaFor(new Date('2026-12-13T21:00:00Z')) === '2026-12-07', 'söndag kväll UTC är fortfarande söndag i Sverige');
ok(veckaFor(new Date('2026-12-13T23:30:00Z')) === '2026-12-14', 'söndag 23:30 UTC är måndag i Sverige');

// ---------- tolka_mal ----------
const mu = { text: 'klara 10 km under 50 min i maj', datum: '2026-12-08' };
ok(valideraMalUnderlag(mu, 1000).ok, 'mål: giltigt underlag');
ok(!valideraMalUnderlag({ ...mu, text: 'x'.repeat(301) }, 1000).ok && !valideraMalUnderlag({ ...mu, extra: 1 }, 1000).ok, 'mål: för lång text och extra fält nekas');
const ms = { tolkbart: true, prioritet: ['lopning_fart', 'lopning_distans'], mal_datum: '2027-05-31', mening: 'Du vill klara 10 km under 50 minuter i maj.' };
ok(valideraMal(ms, mu).ok, 'mål: giltigt svar');
ok(!valideraMal({ ...ms, prioritet: ['flyga'] }, mu).ok, 'mål: tyngdpunkt utanför listan underkänns');
ok(!valideraMal({ ...ms, mal_datum: '2025-01-01' }, mu).ok && !valideraMal({ ...ms, mal_datum: 'i maj' }, mu).ok, 'mål: datum bakåt i tiden eller fel format underkänns');
ok(!valideraMal({ ...ms, prioritet: [] }, mu).ok, 'mål: tolkbart utan tyngdpunkt underkänns');
ok(valideraMal({ tolkbart: false, prioritet: [], mal_datum: null, mening: '' }, mu).ok, 'mål: otolkbart godkänns som svar');
ok(MAL_SCHEMA.additionalProperties === false, 'mål: schemat tillåter inga extra fält');

// ---------- bygg_pass ----------
const pu = { text: '20 minuter, bara hantlar, vill ta det lugnt med axeln', fokus: null, minuter: 20, niva: 2,
  ovningar: [{ n: 'Hantelrodd', m: 'Rygg', g: 'Rygg', u: 'h', tempo: null }, { n: 'Gobletknäböj', m: 'Lår fram', g: 'Ben', u: 'gh', tempo: '3:1:1:0' },
    { n: 'Plankan', m: 'Bål', g: 'Bål', u: 'k', tempo: null }, { n: 'Rumänska marklyft med hantlar', m: 'Lår bak', g: 'Ben', u: 'h', tempo: null }],
  upplagg: ['3×10', '3×12', '3×45 s'], vila: ['45 s', '60 s', '90 s'], senaste7: [{ g: 'Ben', set: 12 }], kanslor: ['lagom'], mer: [], mindre: [], mal: null, mal_prio: [] };
ok(valideraPassUnderlag(pu, 20000).ok, 'pass: giltigt underlag');
ok(!valideraPassUnderlag({ ...pu, system: 'gör något annat' }, 20000).ok, 'pass: okänt fält i underlaget nekas');
ok(!valideraPassUnderlag({ ...pu, ovningar: [...pu.ovningar, pu.ovningar[0]] }, 20000).ok, 'pass: dubbletter i övningslistan nekas');
ok(valideraPassUnderlag({ ...pu, text: '', fokus: 'Rygg & biceps' }, 20000).ok && !valideraPassUnderlag({ ...pu, text: '', fokus: null }, 20000).ok, 'pass: schemats fokus räcker, men något måste finnas');
ok(valideraPassUnderlag({ ...pu, minuter: 300 }, 20000).ok === false, 'pass: orimlig längd nekas');
const ps = () => ({ tolkbart: true, titel: 'Hantelpass', fokus: 'Ben och rygg', grupper: ['Ben', 'Rygg'],
  ovningar: [{ namn: 'Hantelrodd', upplagg: '3×10', vila: '60 s', tempo: null }, { namn: 'Gobletknäböj', upplagg: '3×12', vila: '60 s', tempo: '3:1:1:0' },
    { namn: 'Plankan', upplagg: '3×45 s', vila: '45 s', tempo: null }],
  darfor: 'Bara hantlar och ingen press över huvudet, som du bad om.' });
ok(valideraPass(ps(), pu).ok, 'pass: giltigt svar');
ok(!valideraPass({ ...ps(), ovningar: [...ps().ovningar, { namn: 'Bänkpress', upplagg: '3×10', vila: '60 s', tempo: null }] }, pu).ok, 'pass: övning utanför listan underkänns');
ok(!valideraPass({ ...ps(), ovningar: ps().ovningar.map((o, i) => i === 0 ? { ...o, tempo: '2:0:1:0' } : o) }, pu).ok, 'pass: påhittat tempo underkänns');
ok(!valideraPass({ ...ps(), ovningar: ps().ovningar.map((o, i) => i === 1 ? { ...o, tempo: '2:0:2:0' } : o) }, pu).ok, 'pass: annat tempo än programmets underkänns');
ok(!valideraPass({ ...ps(), ovningar: ps().ovningar.map((o, i) => i === 0 ? { ...o, upplagg: '10×10' } : o) }, pu).ok, 'pass: upplägg utanför listan underkänns');
ok(!valideraPass({ ...ps(), ovningar: ps().ovningar.map((o, i) => i === 0 ? { ...o, vila: '5 min' } : o) }, pu).ok, 'pass: vila utanför listan underkänns');
ok(!valideraPass({ ...ps(), ovningar: [ps().ovningar[0], ps().ovningar[0], ps().ovningar[2]] }, pu).ok, 'pass: samma övning två gånger underkänns');
ok(!valideraPass({ ...ps(), darfor: 'En. Två. Tre.' }, pu).ok && !valideraPass({ ...ps(), darfor: '' }, pu).ok, 'pass: därför-raden måste finnas och vara högst två meningar');
ok(!valideraPass({ ...ps(), grupper: ['Själen'] }, pu).ok, 'pass: muskelgrupp utanför listan underkänns');
ok(valideraPass({ tolkbart: false, titel: '', fokus: '', grupper: [], ovningar: [], darfor: '' }, pu).ok, 'pass: otolkbart godkänns som svar');
ok(PASS_SCHEMA.additionalProperties === false && PASS_SCHEMA.properties.ovningar.items.additionalProperties === false, 'pass: schemat tillåter inga extra fält');

// forklara: en rad som förklarar det appen redan bestämt
ok(arUppgift('forklara') && UPPGIFTER.forklara.kostnad === 1, 'forklara finns och kostar ett anrop');
const fu = { sammanhang: 'lopning', fakta: ['Dagens pass: Fartlek, ca 35 min.', 'Förra veckan loggade du 80 min löpning.', 'Förra löppasset kändes tungt, ansträngning 8/10.'] };
ok(valideraForklaraUnderlag(fu, 3000).ok, 'forklara: giltigt underlag');
ok(!valideraForklaraUnderlag({ ...fu, sammanhang: 'chatt' }, 3000).ok, 'forklara: okänt sammanhang nekas');
ok(!valideraForklaraUnderlag({ ...fu, fakta: [] }, 3000).ok && !valideraForklaraUnderlag({ ...fu, fakta: Array(13).fill('x') }, 3000).ok, 'forklara: fakta måste finnas, högst 12');
ok(!valideraForklaraUnderlag({ ...fu, extra: 1 }, 3000).ok, 'forklara: extra fält nekas');
ok(valideraForklaraUnderlag({ ...fu, fakta: Array(12).fill('y'.repeat(300)) }, 3000).fel === 'for_stort', 'forklara: för stort underlag');
ok(valideraForklara({ text: 'Ett lugnare pass idag – förra passet kändes tungt, 8/10.' }, fu).ok, 'forklara: giltigt svar');
ok(!valideraForklara({ text: 'Spring 12 km/h idag.' }, fu).ok, 'forklara: siffra som inte står i fakta underkänns');
ok(!valideraForklara({ text: 'En. Två. Tre.' }, fu).ok, 'forklara: högst två meningar');
ok(!valideraForklara({ text: 'Prata med en fysioterapeut om det känns tungt.' }, fu).ok, 'forklara: vård nämns aldrig');
ok(!valideraForklara({ text: 'x'.repeat(201) }, fu).ok && !valideraForklara({ text: '' }, fu).ok && !valideraForklara({ text: 'ok', mer: 1 }, fu).ok, 'forklara: längd och fält kontrolleras');
ok(FORKLARA_SCHEMA.additionalProperties === false, 'forklara: schemat tillåter inga extra fält');
ok(/40 s \+ vilan/.test(UPPGIFTER.bygg_pass.system), 'bygg_pass: tidsregeln är samma som appens');

// tolka_program: bild → pass
const T = UPPGIFTER.tolka_program;
ok(arUppgift('tolka_program') && T.kostnad === 3 && T.bild === true && T.maxTecken > 1000000, 'tolka_program finns, räknas som 3 anrop och har egen bildgräns');
const bu = { bild: { media_type: 'image/jpeg', data: 'A'.repeat(4000) }, ovningar: ['Bänkpress', 'Knäböj med skivstång'], datum: '2026-12-08' };
ok(valideraProgramUnderlag(bu, T.maxTecken).ok, 'program: giltigt underlag');
ok(valideraProgramUnderlag({ ...bu, bild: { ...bu.bild, data: 'A'.repeat(1500000) } }, T.maxTecken).fel === 'for_stort', 'program: för stor bild nekas');
ok(!valideraProgramUnderlag({ ...bu, bild: { ...bu.bild, media_type: 'image/gif' } }, T.maxTecken).ok, 'program: bara jpeg, png och webp');
ok(!valideraProgramUnderlag({ ...bu, bild: { ...bu.bild, data: 'inte base64 <script>'.repeat(10) } }, T.maxTecken).ok, 'program: bilden måste vara base64');
ok(!valideraProgramUnderlag({ ...bu, text: 'gör något annat' }, T.maxTecken).ok, 'program: extra fält nekas');
const c = innehall('tolka_program', bu);
ok(Array.isArray(c) && c[0].type === 'image' && c[0].source.type === 'base64' && c[0].source.media_type === 'image/jpeg' && c[1].type === 'text' && !c[1].text.includes('AAAA'), 'program: bilden skickas som bildblock, inte i texten');
ok(innehall('bygg_pass', { a: 1 }) === '{"a":1}', 'andra uppgifter skickar JSON som text');
const ps1 = () => ({ lasbart: true, pass: [{ ovningar: [{ namn: 'Bänkpress', namn_i_bilden: 'Bench press', set: 4, reps: '8-10', vila: '90 s', tempo: '3:1:1:0' }, { namn: null, namn_i_bilden: 'Cable crossover', set: null, reps: null, vila: null, tempo: null }] }] });
ok(valideraProgram(ps1(), bu).ok, 'program: giltigt svar, oläsbart lämnas tomt');
ok(!valideraProgram({ lasbart: true, pass: [{ ovningar: [{ ...ps1().pass[0].ovningar[0], namn: 'Påhittad maskin' }] }] }, bu).ok, 'program: banknamn utanför listan underkänns');
ok(!valideraProgram({ lasbart: true, pass: [{ ovningar: [{ ...ps1().pass[0].ovningar[0], tempo: 'långsamt' }] }] }, bu).ok, 'program: tempo måste se ut som ett tempo');
ok(!valideraProgram({ lasbart: true, pass: [{ ovningar: [{ ...ps1().pass[0].ovningar[0], set: 40 }] }] }, bu).ok, 'program: orimligt antal set underkänns');
ok(valideraProgram({ lasbart: false, pass: [] }, bu).ok && !valideraProgram({ lasbart: true, pass: [] }, bu).ok, 'program: oläsbar bild godkänns som svar, läsbar måste ha pass');
ok(PROGRAM_SCHEMA.additionalProperties === false, 'program: schemat tillåter inga extra fält');

// tolka_undersokning och foresla_halsa: påhittade värden
const H1 = UPPGIFTER.tolka_undersokning, H2 = UPPGIFTER.foresla_halsa;
const hu = { del: 'matvarden', datum: '2026-12-27', text: 'Testvärde A 4,25', fil: null }, pdf = { media_type: 'application/pdf', data: 'A'.repeat(400) };
ok(arUppgift('tolka_undersokning') && arUppgift('foresla_halsa') && H1.kostnad === 2 && H2.kostnad === 2 && H1.tid < 150000, 'hälsa: uppgifterna finns, räknas som 2 anrop och ryms i tidsgränsen');
ok(H1.underlag(hu, H1.maxTecken).ok && H1.underlag({ ...hu, text: null, fil: pdf }, H1.maxTecken).ok, 'undersökning: text eller fil');
ok(!H1.underlag({ ...hu, fil: pdf }, H1.maxTecken).ok && !H1.underlag({ ...hu, text: null }, H1.maxTecken).ok, 'undersökning: aldrig båda eller ingen');
ok(!H1.underlag({ ...hu, del: 'annat' }, H1.maxTecken).ok && !H1.underlag({ ...hu, namn: 'x' }, H1.maxTecken).ok, 'undersökning: okänd del och extra fält nekas');
ok(H1.underlag({ ...hu, text: 'x'.repeat(40001) }, H1.maxTecken).fel === 'for_stort' && H1.underlag({ ...hu, text: null, fil: { ...pdf, data: 'A'.repeat(6000004) } }, H1.maxTecken).fel === 'for_stort', 'undersökning: storleksgränser');
const hb = innehall('tolka_undersokning', { ...hu, text: null, fil: pdf });
ok(hb[0].type === 'document' && hb[0].source.media_type === 'application/pdf' && !JSON.stringify(hb.slice(1)).includes('AAAA'), 'undersökning: PDF skickas som dokumentblock');
ok(innehall('tolka_undersokning', { ...hu, del: 'bild', text: null, fil: { ...pdf, media_type: 'image/png' } })[0].type === 'image', 'undersökning: bild skickas som bildblock');
const mv = { namn: 'Testvärde A', varde: 4.25, text: null, enhet: 'x', ref_min: null, ref_max: 5, datum: '2025-03-04', grupp: 'blod' };
const hs = H1.svar({ lasbart: true, datum: null, varden: [mv, { ...mv, grupp: 'okand' }, { ...mv, varde: null }, { ...mv, datum: 'i våras' }], rad: [{ text: 'Rör dig mer.', omrade: 'vardag' }, { text: 'x', omrade: 'annat' }] });
ok(hs.ok && hs.v.varden.length === 2 && hs.v.varden[1].datum === null && hs.v.rad.length === 1, 'undersökning: trasiga rader tas bort, resten behålls');
ok(!H1.svar({ lasbart: true }).ok, 'undersökning: fel form nekas');
const fo = { varden: [{ namn: 'Testvärde A', varde: '4,25 x', ref: '', grupp: 'blod', forra: null }], rad: [], nu: [], andringar: [{ id: 'vana_fisk', text: 'Fisk' }], onskemal: '' };
ok(H2.underlag(fo, H2.maxTecken).ok && !H2.underlag({ ...fo, varden: [] }, H2.maxTecken).ok && !H2.underlag({ ...fo, andringar: [] }, H2.maxTecken).ok, 'förslag: kräver värden eller råd, och ändringar att välja bland');
const fsv = H2.svar({ fokus: [{ omrade: 'fetter', darfor: 'a' }, { omrade: 'hittepa', darfor: 'b' }], andringar: [{ id: 'vana_fisk', fokus: 'fetter', darfor: 'c' }, { id: 'vana_fisk', fokus: 'fetter', darfor: 'c' }, { id: 'egen', fokus: 'fetter', darfor: 'd' }] }, fo);
ok(fsv.ok && fsv.v.fokus.length === 1 && fsv.v.andringar.length === 1, 'förslag: bara kända fokusområden och ändringar ur listan');

// pt: fri text blir ändringar ur en fast lista
const PT = UPPGIFTER.pt, ptU = { text: 'Bara tisdag och torsdag framöver', datum: '2026-12-29', veckodag: 'tisdag', nu: ['Styrkepass per vecka: 3'], ovningar: ['Knäböj'] };
const ptS = (o = {}) => ({ andringar: [], logg: null, pass: null, mal: null, feedback: false, kan_inte: [], hjalp: null, visa: null, undersokning: null, svar: null, hjalp: null, visa: null, undersokning: null, ...o });
ok(arUppgift('pt') && PT.kostnad === 1 && PT.underlag(ptU, PT.maxTecken).ok, 'pt: uppgiften finns och tar emot underlaget');
ok(!PT.underlag({ ...ptU, kost: 'veg' }, PT.maxTecken).ok && !PT.underlag({ ...ptU, text: ' ' }, PT.maxTecken).ok && !PT.underlag({ ...ptU, text: 'x'.repeat(1001) }, PT.maxTecken).ok && !PT.underlag({ ...ptU, veckodag: 'tuesday' }, PT.maxTecken).ok, 'pt: extra fält, tom eller för lång text nekas');
const ptV = PT.svar(ptS({ andringar: [{ id: 'vecka', varde: 'msmsmmm' }, { id: 'vecka', varde: 'xxxxxxx' }, { id: 'radera', varde: 'allt' }, { id: 'langd', varde: '35' }, { id: 'toString', varde: 'x' }, { id: 'ovning_bort', varde: 'Knäböj' }, { id: 'ovning_bort', varde: 'Påhittad' }, { id: 'kost', varde: 'veg' }] }), ptU);
ok(ptV.ok && ptV.v.andringar.map(a => a.id).join() === 'vecka,ovning_bort,kost', 'pt: bara kända id, giltiga värden och övningar ur underlaget');
ok(PT.svar(ptS({ logg: { text: 'sprang 5 km', datum: '2026-12-28' } }), ptU).v.logg && !PT.svar(ptS({ logg: { text: 'sprang 5 km', datum: '2026-12-30' } }), ptU).v.logg, 'pt: ett pass kan inte loggas i framtiden');
ok(PT.svar(ptS({ kan_inte: ['Kontakta en läkare.', 'Kalorier går inte att räkna i appen.'] }), ptU).v.kan_inte.length === 1, 'pt: vårdråd stoppas');
const ptF = { ...ptU, text: 'Hur går det för mig?', nu: ['fakta: Senaste 4 veckorna: 9 pass (styrka 5, löpning 4). De 4 veckorna före: 6 pass.', 'fakta: Bänkpress: 60 kg 2/12, 62,5 kg 27/12, 6 pass.'] }, sv = t => PT.svar(ptS({ svar: t }), ptF).v.svar;
ok(PT.underlag(ptF, PT.maxTecken).ok && sv('Det går framåt. Du har gjort 9 pass på fyra veckor, mer än de 6 före.') && sv('Bänkpressen har ökat från 60 till 62.5 kg.'), 'pt: svar med siffror ur underlaget går igenom');
ok(sv('Du har gjort 50 % fler pass.') === '' && sv('Du har tränat elva pass.') === '' && sv('Prata med din läkare.') === '' && sv('x'.repeat(401)) === '' && sv(null) === null && sv(' ') === null, 'pt: påhittade siffror, vård och för långa svar stoppas');
ok(['kom', 'grund', 'over', 'lop', 'vari', 'inget'].every(v => PT.svar(ptS({ andringar: [{ id: 'program', varde: v }] }), ptU).v.andringar.length === 1) && !PT.svar(ptS({ andringar: [{ id: 'program', varde: 'Volym' }] }), ptU).v.andringar.length, 'pt: styrkeupplägg ur en fast lista');
{ const sv = { ...ptU, tidigare: ['Max 30 minuter'], forslag: ['langd: 30', 'mal_pa: vikt'] }; ok(PT.underlag(sv, 14000).ok && PT.underlag(ptU, 14000).ok, 'pt: svar på ett förslag och en vanlig fråga tas emot');
  ok(!PT.underlag({ ...ptU, forslag: ['x'] }, 14000).ok && !PT.underlag({ ...sv, tidigare: Array(5).fill('a') }, 14000).ok && !PT.underlag({ ...sv, extra: 1 }, 14000).ok, 'pt: ofullständigt eller för stort svar nekas');
  const g = PT.svar({ andringar: [['mal_pa', 'vikt'], ['mal_av', 'balans'], ['styrkemal', 'behall'], ['rormal', 'hoft'], ['mal', 'rorlig,vikt'], ['mal_pa', 'hej'], ['rormal', 'arm']].map(([id, varde]) => ({ id, varde })), logg: null, pass: null, mal: null, feedback: false, kan_inte: [], hjalp: null, visa: null, undersokning: null, svar: null }, ptU); ok(g.ok && g.v.andringar.length === 5, 'pt: nya mål godtas, okända värden tas bort') }
ok(!PT.svar({ andringar: [] }, ptU).ok && Object.keys(PT_ANDR).every(k => PT.system.includes('- ' + k + ':')), 'pt: fel form nekas och alla ändringar beskrivs för modellen');
{ const g = { ...ptU, guide: ['idag: Tryck på dagen. Lugn period på 3, 7 eller 14 dagar.', 'kost: Bocka av.'] }, h = (o, u = g) => PT.svar(ptS(o), u).v;
  ok(PT.underlag(g, PT.maxTecken).ok && !PT.underlag({ ...ptU, guide: ['utan nyckel'] }, PT.maxTecken).ok && !PT.underlag({ ...ptU, guide: Array(61).fill('a: b') }, PT.maxTecken).ok, 'pt: guiden tas emot, fel form nekas');
  ok(h({ hjalp: 'Välj 3, 7 eller 14 dagar.', visa: 'idag' }).hjalp && h({ visa: 'idag' }).visa === 'idag' && h({ visa: 'annat' }).visa === null && h({ hjalp: 'Välj 21 dagar.' }).hjalp === '' && h({ hjalp: 'Fråga din läkare.' }).hjalp === '' && h({ hjalp: 'Tryck.' }, ptU).hjalp === '', 'pt: svar om appen bygger bara på guiden');
  ok(h({ svar: 'Du har tränat 14 pass.' }).svar === '' && h({ undersokning: 'LDL 3,4' }).undersokning === 'LDL 3,4', 'pt: siffror ur guiden räknas inte som träningsdata') }
ok(PT.svar(ptS({ andringar: [['extra', 'Bål:2'], ['extra', 'Blandat:1'], ['extra', 'Mage:2'], ['extra', 'Bål:9'], ['ovning_idag', 'Knäböj'], ['ovning_idag', 'Påhittad'], ['flytta', 'ja'], ['extra_pass', 'r']].map(([id, varde]) => ({ id, varde })) }), ptU).v.andringar.length === 5, 'pt: extra träning i dag ur en fast lista');
ok(PT.system.includes('Du kan aldrig ändra något själv'), 'pt: modellen får veta att den bara föreslår');

// språk: engelska läggs till sist i instruktionen, svenska är oförändrat
ok(arSprak(undefined) && arSprak('sv') && arSprak('en') && !arSprak('de') && !arSprak(1), 'språk: bara sv och en');
ok(Object.values(UPPGIFTER).every(U => systemFor(U.system, undefined) === U.system && systemFor(U.system, 'en').startsWith(U.system) && /brittisk engelska/.test(systemFor(U.system, 'en'))), 'språk: instruktionen byter språk bara för engelska');
ok(!valideraForklara({ text: 'See your doctor first.' }, { sammanhang: 'program', fakta: ['x'] }).ok, 'språk: vårdråd stoppas även på engelska');

// pt_agent: samtalet, kvittot och verktygen
{ const M0 = [{ role: 'user', content: '{"onskemal":"hej"}' }], A = { role: 'assistant', content: [{ type: 'thinking', thinking: '', signature: 'x' }, { type: 'tool_use', id: 't1', name: 'visa_logg', input: {} }] }, R = { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: 'inget' }] }, M1 = [...M0, A, R];
  ok(valideraAgent({ messages: M0 }).ok && valideraAgent({ messages: [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }, ...M0] }).ok && valideraAgent({ messages: M1, kvitto: 'k' }).ok, 'agent: ett första steg, ett samtal och ett steg till tas emot');
  ok(!valideraAgent({ messages: M1 }).ok && !valideraAgent({ messages: M0, kvitto: 'k' }).ok && !valideraAgent({ messages: [A] }).ok && !valideraAgent({ messages: [...M0, ...M0] }).ok && !valideraAgent({ messages: M0, system: 'x' }).ok && !valideraAgent({ messages: [{ role: 'user', content: ' ' }] }).ok && !valideraAgent({ messages: [] }).ok, 'agent: block utan kvitto, egna instruktioner och fel ordning nekas');
  ok(!valideraAgent({ messages: [...M0, A, { role: 'user', content: [{ type: 'image', source: {} }] }], kvitto: 'k' }).ok && valideraAgent({ messages: Array(59).fill(0).map((_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: 'x'.repeat(5000) })) }).fel === 'for_stort', 'agent: bilder och för långa samtal nekas');
  const k = await nyttKvitto('hemlig', 'u1', 1, [...M0, A], 1000); ok(await lasKvitto('hemlig', 'u1', k, M1, 2000) === 1, 'agent: rätt kvitto ger nästa steg');
  ok(await lasKvitto('hemlig', 'u2', k, M1, 2000) === null && await lasKvitto('annan', 'u1', k, M1, 2000) === null && await lasKvitto('hemlig', 'u1', k, [{ role: 'user', content: 'något annat' }, A, R], 2000) === null && await lasKvitto('hemlig', 'u1', k, M1, 1000 + 11 * 60000) === null && await lasKvitto('hemlig', 'u1', k.replace(/^1/, '2'), M1, 2000) === null && await lasKvitto('hemlig', 'u1', 'x', M1, 2000) === null, 'agent: annan användare, ändrat samtal, gammalt eller ändrat kvitto gäller inte');
  ok(await lasKvitto('hemlig', 'u1', await nyttKvitto('hemlig', 'u1', AGENT_STEG, [...M0, A], 1000), M1, 2000) === null, 'agent: antalet steg har ett tak');
  const v = (id, varde) => ({ type: 'tool_use', id: id + varde, name: 'andra_upplagg', input: { id, varde } }); ok(agentOgiltiga([{ type: 'text', text: 'x' }, v('langd', '30'), v('langd', '35'), v('radera', 'x'), v('ovning_bort', 'Knäböj'), v('vecka', 'msmsmrm'), { type: 'tool_use', id: 'b', name: 'visa_logg', input: {} }]).join() === 'langd35,raderax', 'agent: ogiltiga värden pekas ut');
  ok(AGENT_ANDR.length === Object.keys(PT_ANDR).length - 3 && AGENT_VERKTYG.every(t => t.description && t.input_schema.additionalProperties === false) && /Inget ändras förrän användaren trycker/.test(AGENT_SYSTEM) && JSON.stringify(AGENT_VERKTYG).length + AGENT_SYSTEM.length < 30000, 'agent: verktygen är fullständiga och instruktionen rimligt kort') }

let fail = 0; out.forEach(([c, m]) => { console.log((c ? 'OK  ' : 'FEL ') + m); if (!c) fail++ });
console.log(fail ? `${fail} FEL av ${out.length}` : `ALLA OK (${out.length} kontroller)`);
process.exit(fail ? 1 : 0);
