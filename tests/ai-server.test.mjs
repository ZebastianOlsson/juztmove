// Tester för serverfunktionens validering (supabase/functions/ai/uppgifter.ts).
// Kör: node tests/ai-server.test.mjs   (Node 22.18 eller senare läser .ts direkt)
import { valideraUnderlag, valideraTolkning, arUppgift, tillatOrigin, veckaFor, TOLKA_SCHEMA, UPPGIFTER } from '../supabase/functions/ai/uppgifter.ts';

const out = [], ok = (c, m) => out.push([!!c, m]);
const bra = () => ({ typ: 'lopning', titel: 'Löppass', minuter: 28, km: 5, anstrangning: null, kandes: 'tungt', ovningar: [] });

// Uppgifter: bara den fasta listan
ok(arUppgift('tolka_logg'), 'tolka_logg finns');
ok(!arUppgift('chatta') && !arUppgift('') && !arUppgift(null) && !arUppgift('toString') && !arUppgift('__proto__'), 'okända uppgifter nekas (även toString/__proto__)');
ok(Object.keys(UPPGIFTER).length === 1, 'bara en uppgift i den här etappen');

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

let fail = 0; out.forEach(([c, m]) => { console.log((c ? 'OK  ' : 'FEL ') + m); if (!c) fail++ });
console.log(fail ? `${fail} FEL av ${out.length}` : `ALLA OK (${out.length} kontroller)`);
process.exit(fail ? 1 : 0);
