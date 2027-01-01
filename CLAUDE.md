# JuztMove – instruktioner för Claude

Träningsapp (PWA) för vardagsrörelse, styrka, löpning och rörlighet. UI på svenska (förval) och engelska.
Publiceras med GitHub Pages från `main` (roten). Inloggning och data: Supabase (e-post + lösenord, tabellen `user_docs` med RLS – se `supabase/schema.sql`).

Läs PRODUKT.md innan du bygger nya funktioner eller ändrar flöden.

När en funktion, sida eller knapp läggs till eller ändras: uppdatera `PT_GUIDE` i `src/index.src.html` samtidigt. Det är allt PT:n vet om appen. Kör `node tests/ptguide.test.js` före varje push.

När en ändring märks för användaren: lägg till en kort mening överst i `NYTT` i `src/index.src.html` (och engelskan i `src/en.json`) under dagens datum. Det är listan under Inställningar → Hjälp och kontakt. Rättningar och sådant som bara syns i koden tas inte med.

## Filer
- `src/index.src.html` – **källkoden. Ändra bara här.** Innehåller platshållarna `__BUILD__`, `__LIBRARY__`, `__PUBLIC_HEAD__`, `__VERSION__`.
- `src/build.py` – bygger `index.html` i roten. Kör `python src/build.py` efter varje ändring och committa både källan och `index.html`.
- `src/i18n.py`, `src/en.json` – engelskan. Appen skrivs på svenska i `index.src.html`, och bygget lägger in den engelska texten bredvid. Se Språk nedan.
- `index.html`, `version.json` – genererade, ändra aldrig för hand. `version.json` är versionssträngen som appen jämför mot för att visa "Ny version finns".
- `config.js` – Supabase-URL och publishable key (publik nyckel, får ligga här). Ändra inte.
- `supabase/` – SQL och serverfunktioner (`functions/ai`, `functions/feedback`). `pt.sql` är tabellerna för PT-texter och feedback, `statistik.sql` är användningsstatistiken. Ändringar här måste också läggas in i Supabase, push räcker inte. E-postadresser och nycklar ligger bara där, som hemligheter.
- `sw.js` – service worker. Höj `CACHE`-versionen när ikoner, manifest eller typsnitt ändras.
- `fonts/` – Manrope (700/800) och IBM Plex Sans (400/500/600) som woff2, laddas med `@font-face` (inga externa typsnitt).
- `icons/`, `manifest.webmanifest` – appikon "Stegen" – två skutt i en linje (papper) och en solgul punkt på svart (`icons/logo.svg`).

## Grafisk profil (tema Klossar)
- Papper #F7F6F1, svart #1D1B16. Knappar svarta i ljust läge, gula i mörkt.
- Klara färger per aktivitet: styrka `--k-s` #93DDB9, löpning `--k-r` #FF9D77, rörlighet `--k-m` #BDBBFF, vardagsrörelse `--k-d` #FFD35C, vila `--k-v` #E6DFCB. Kortklasserna `t-s/t-r/t-m/t-d/t-v` sätter om alla variabler inne i fältet.
- Ljust läge: fältet är den klara färgen (`--k`) med mörk text och svarta knappar. Mörkt läge: fältet är en djup ton av samma färg (`--dj`) med ljus text, och den klara färgen ligger på knappen och i symbolen. Etiketter och gjorda dagar har klar färg med mörk text (`--k-ink`) i båda lägena.
- I symbolerna är `--a1` strecket och `--a2` den ljusa delen, så att de fungerar i båda lägena.
- Symboler: skivstången är styrka, skutten med gul punkt är löpning, bågarna är rörlighet, solen är vila. `art()` ritar den stora på dagens pass, `sym()` den lilla i etiketter. Använd aldrig en symbol för en annan aktivitet.
- Övningsfigurerna är streckgubbar i `--ink`. `FIG_MUSKEL` säger för varje figur vilken halva som är lyftet (lugn sänkning, kort stopp, snabbare lyft) och vilken muskel som ritas grön (`--mus`). Nya styrkefigurer ska in där. Töjningar står inte med och har ingen grön muskel.
- Gjorda dagar fylls med aktivitetens färg (`dayFill()`), två olika pass samma dag ger delad färg.
- `--c-s`/`--run`/`--mob` är de mörkare varianterna för diagram, linjer och prickar på ljus yta. `--spot` för framsteg.
- Runda former: kort 28px utan ram, runda knappar, svävande meny med gul markering.
- Rubriker och siffror i Manrope 700/800 med tätt teckenavstånd, brödtext i IBM Plex Sans. Inga versaler i rubriker.
- Inga röda varningar, inga tonade gradienter.
- Tema: Auto/Ljust/Mörkt (`settings.theme`, Inställningar → Språk, utseende och ljud). Varje regel för mörkt läge finns både som `:root[data-theme="dark"]` och under `prefers-color-scheme: dark` med `:root:not([data-theme="light"])`. Inga hårdkodade färger utanför variablerna.

## Språk
- Valet ligger i `settings.lang` (`sv` förval, `en`) och på enheten i `rs-lang`. Byte laddar om sidan. `EN`, `LOC` och `DEC` finns som konstanter.
- Skriv ny text på svenska som vanligt och lägg till den engelska i `src/en.json`: `text` för fast text (`"svenska"`, eller `"svenska@@funktionsnamn"` när ordet betyder olika saker), `data` för värden som sparas (muskelgrupper, passtitlar) och bara översätts när de visas. `{0}` är ett inlagt värde. `python src/i18n.py` listar texter som saknar engelska.
- Sparad data och nycklar är alltid på svenska, även när appen visas på engelska. Visa dem med `tesc()` (eller `tx()`), övningsnamn med `exNamn()`, antal pass med `plP()`. Jämför aldrig mot en översatt text, använd nyckeln.
- Vid allra första besöket följer språket enheten: svenska på en svensk enhet, annars engelska. Konton utan språkval ligger kvar på svenska. På engelska används `manifest.en.webmanifest`.
- Ett ord som är en nyckel (sparas, jämförs eller används i `go()`, `.includes()` och liknande) får inte översättas. `NYCKEL_FORE` i `src/i18n.py` tar de vanliga lägena, i övrigt skriver du `/*nyckel*/'ordet'` i källan.
- `tests/sprak.test.js` går igenom sidorna på engelska och fäller svensk text.

## Regler som inte får brytas
1. **Användarnas sparade data får aldrig gå sönder.** Lägg bara till nya fält, byt aldrig namn på eller ta bort befintliga (settings, days-ÅÅÅÅ-MM, log-ÅÅÅÅ-MM, library, halsa, kost). Data från molnet kan vara fryst – klona (JSON) innan den ändras.
2. **Passbiblioteket (program) får aldrig hamna i repot.** Det ligger privat i användarens Supabase-rad `doc='library'` och laddas med `setLibrary()`. Repot är publikt.
3. **Inga källnamn** (sajter, varumärken, personer som programmen kommer från) får synas någonstans – varken i koden, texter eller commit-meddelanden.
4. Mobil först (iPhone, Safari, hemskärmsapp). Inmatningsfält minst 16px, decimaler med komma ska fungera.
5. Testa i en headless-webbläsare (Playwright) innan push: inga JS-fel, inloggning (mocka Supabase), onboarding, Idag/Kost/Plan/Framsteg/Inställningar.

## Arbetsflöde
Ändra `src/index.src.html` → `python src/build.py` → testa → commit med kort svensk beskrivning → push till `main`. GitHub Pages publicerar inom 1–2 minuter.

**Pusha alltid direkt till `main`** (`git push origin HEAD:main`), även om sessionen anger en annan arbetsbranch. Skapa inga pull requests om jag inte uttryckligen ber om det. Hämta `origin/main` först och kontrollera att inget annat än dina egna commits följer med.
