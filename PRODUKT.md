# JuztMove – produktvision och designprinciper

## Positionering
Användaren väljer själv vad appen ska handla om: styrka, löpning, vardagsrörelse eller en blandning. Hybridappar (Edge, Runna) riktar sig till folk som redan tränar mycket; pausappar (Wakeout, MoveDose) ger korta pauser men ingen helhetsplan. JuztMove samlar träning och vardagsrörelse i en plan och låter var och en bestämma hur stor plats delarna tar.

## Språk
Hela appen finns på svenska och engelska. Svenska är förval, och språket väljs på välkomstsidan eller under Inställningar. Det användaren själv har skrivit översätts aldrig.

## Designprinciper

1. Golv, inte tak
- Varje dag har ett minimum (promenad + några minuter rörlighet) som räknas som en hel, godkänd dag.
- Styrka och löpning är uppväxlingar man väljer till, inte krav.
- Veckomål i stället för streaks som nollställs.
- Inga skuldbeläggande texter, röda varningar eller "du missade"-notiser.
- Låg friktion: dagens minimum ska gå att starta med ett tryck.

- Vardagsrörelsen har tre lägen (`settings.vardag`, Inställningar → Träning och schema → Vardagsrörelse): stor del, liten påminnelse eller av. I de två senare ligger dagens pass först, veckan räknas i pass och en lugn dag blir hel av en promenad, stegmålet, lite rörlighet eller två pauser.
- Ett byte av läge räknar aldrig om dagar som redan varit (`settings.vardagHist`).

2. Rörelsesnacks med ett "varför"
- Korta pass (1–2 min, gärna pulshöjande) utspridda över dagen.
- Knyt dem till befintliga vanor (kaffet, efter möten, trappan) – påminnelser ensamma räcker inte.
- Visa en kort förklaring om varför, inramad kring hur man mår och energi snarare än hälsorisker.

3. Variation med struktur
- Passen ska kännas varierade, men variationen är planerad, inte slumpmässig.
- När man byter övning i ett pass visas ett valt förstaval överst (`SWAP_FIRST`). Övningar som tas bort ur banken läggs i `BORTTAGNA` med ersättare, så att sparade pass fungerar och loggen är orörd.
- Övningar kan heta vad som helst, på svenska eller engelska. `ovLik()` tolkar namnet till en övning i banken, så att figur, text och muskelgrupp kommer från samma ställe. Okända namn visas utan figur, hellre det än fel figur. Under Plan → Övningar → Mina övningar går användaren igenom sina egna namn och kan välja en annan figur (`settings.exFig`). Nya övningar ska ha engelskt namn i `EX_EN` och engelsk text i `HOWTO_EN`.
- Träningsord som inte alla kan (superset, tempo, RPE, tröskelfart) är prickat understrukna och går att trycka på. Då visas en kort förklaring på två, tre meningar. Alla ord ligger i `ORD`, på svenska och engelska. Ett nytt upplägg eller en ny typ av löppass ska ha en förklaring, `tests/ordlista.test.js` kontrollerar det.
- Byt övningar inom samma rörelsemönster (knäböj, höftfällning, press, drag, bål) och behåll progressionen (reps, vikt, tid) under ytan.
- Användaren väljer själv: **Varierat** (förval; eget program, blandat från biblioteket eller pass som appen bygger, där övningar, vikter, set och tempo växlar) eller **Samma pass varje vecka** (`settings.upplagg`, Kom igång och Inställningar → Mål).
- Samma pass varje vecka: ett fast pass per styrkedag, raka set. Stora övningar ökar i vikt när alla reps är klara, små övningar och kroppsvikt ökar i reps först. Inget byts utan att användaren väljer det: ett byte kan göras varaktigt, efter tre pass utan ökning erbjuds sänkt vikt eller byte, och efter åtta veckor frågar appen en gång.
- Hantlar: vikten skrivs och sparas alltid **per hantel** (fältet visar 2 × 10). Appen gissar 2 hantlar, 1 hantel eller annat på namnet, användaren kan ändra per övning (`settings.hantlar`), och loggen bär antalet (`ex[].h`). `log.vol` räknar en hantel som förut; visa alltid totalvikt med `logVol()`, som räknar båda.
- Byte av upplägg ändrar aldrig loggen eller platsen i det egna programmet.
- Undvik formuleringar som "kroppen hinner inte vänja sig" – anpassning är målet.

4. Liten krets i stället för flöde
- Dela med en liten grupp (partner, kompisar).
- Visa om de andra klarat dagens minimum och låt dem skicka en enkel peppning.
- Inga publika topplistor eller jämförelser.
- Sidan Min krets börjar med vad den är till för. Pricken förklaras alltid i ord (har rört på sig i dag, inte än, vilar eller delar inte), och det står vad de andra ser och aldrig ser. Är man ensam är Bjud in den enda synliga knappen.

5. Rörlighet för stela kroppar
- Välj rutin själv: område och 3, 5 eller 10 minuter (`MOB_VAL`). Rörelser som inte passar besvären man angett hoppas över.
- Byggd för stela kontorskroppar, inte atleter.
- Standardlängd 3–6 minuter.
- Utgå från "var känns det stelt?" (nacke, rygg, höfter, axlar).

## Bygg inte
- Funktioner som ökar friktionen, kräver mycket loggning eller ger skuldkänslor.
- Feature-uppblåsning – hellre få saker som fungerar sömlöst.

## AI i appen
Gäller allt som byggs med AI framöver.
- AI gör jobb åt användaren och förklarar. Den är inte en samtalspartner som hör av sig.
- Appen räknar, AI:n formulerar: alla siffror som visas kommer från appens egna data eller från det användaren själv skrivit.
- Inget sparas eller ändras utan att användaren har sett och godkänt det.
- Bara övningar ur övningsbanken eller användarens eget program.
- Appen hänvisar aldrig till vård. Smärta ändrar inte passen av sig själv, utan ger ett valfritt lättare alternativ.
- Tempo visas bara på övningar som har tempo i programmet.
- AI-nyckeln ligger aldrig i klienten eller i repot.
- Två separata samtycken: ett för AI-hjälp (träningsdata skickas till en AI-tjänst), ett för anonym statistik.
- Varje AI-förslag kontrolleras av appen mot dess egna regler (kända övningar, set och antal övningar för nivån, tid ±15 %, inga dubbletter, fokusets muskelgrupper täckta). Underkänns det används den vanliga passgeneratorn tyst.
- Användaren väntar aldrig på AI: finns inget färdigt AI-pass visas generatorns pass direkt. Ett pass som redan visats idag byts aldrig ut i bakgrunden.
- Anteckningar (per övning och per pass, högst 200 tecken) sparas i loggen och visas nästa gång övningen dyker upp, även utan AI. Smärta i en anteckning ändrar aldrig ett pass.
- Ett foto av ett träningsprogram blir pass först efter granskning. Bilden skalas ner i telefonen, skickas en gång och sparas aldrig. Titeln föreslås av appen, aldrig från bilden. Passen sparas i det privata biblioteket.
- I programläget ändrar AI aldrig programmet. I löpningen väljer AI aldrig pass, fart eller längd – den formulerar bara en kort därför-rad.

### Appen lär sig hur man tränar
- Appen räknar själv fram mönster ur loggen, utan AI: byten, ogjorda övningar, känsla, antal pass, överhoppade pass, tid och vanliga dagar. De visas under Inställningar → PT och AI, med vad raden bygger på.
- PT säger till när ett mönster har ett förslag: en prick på PT-knappen och en rad på Idag. Själva frågan ligger överst på PT-sidan och visas även utan AI-samtycke, eftersom den räknas i appen. Avstämningen visar inga mönster.
- Man svarar med Ja, gör så, Ta bort övningen (när det gäller en övning), Ändra på annat sätt (egna ord till PT:n, som ger ett vanligt förslag) eller Nej tack. En fråga i taget, högst ett svar om dagen. Inget ändras utan ett tryck, och ett ja går att ångra. Ett nej gäller i åtta veckor.
- "Inte nu" på Idag ger sju dagars vila från raden och pricken. Under en lugn period säger PT inte till. Det går att stänga av under Inställningar (`settings.lar.notis`).
- Ett godkänt byte ("byt alltid") gäller när passet visas. Programmet i biblioteket skrivs aldrig om.
- Texterna säger vad som brukar bli, aldrig vad som missats. Lugna perioder räknas inte med.

### Mål
- Alla mål ligger under Inställningar → Mål: upp till tre huvudmål i ordning (`settings.goals`) och ett mål för varje del. De visas inte en gång till under Styrka eller Löpning.
- Styrka: Öka (förval) eller Behåll (`settings.strMal='behall'`). Behåll föreslår aldrig mer vikt eller fler reps, och de stora övningarna får ett set mindre när passet visas (`AW`). Programmet och de sparade passen skrivs inte om.
- Hur man ökar är valet mellan nya övningar varje gång och samma övningar varje vecka. Vikterna ska öka i båda. Växlar antalet reps räknas vikten om, och klarades alla reps blir den närmaste steg ovanför. Den får aldrig sjunka av avrundning.
- Rörlighet: Hålla igång eller Bli rörligare (`settings.mobMal`), med ett område (`settings.mobOmr`). Då kommer rutiner för området två dagar av tre, och ett valfritt förslag visas även på träningsdagar.
- Gå ned i vikt (`vikt`) och Bättre hälsa (`halsa`) styr fördelningen mellan styrka och löpning och kostråden. Inga kalorier, ingen målvikt. Gå ned i vikt finns inte under graviditet eller efter förlossning.
- Under målen föreslås en ändring i taget, till exempel ett rörelseförslag varje dag. Inget slås på utan ett tryck.
- PT kan lägga till och ta bort alla mål (`mal_pa`, `mal_av`), men får aldrig veta att någon har målen `rorlig`, `vikt` eller `halsa` (`GOAL_NYA`), och behåller dem när den föreslår en hel lista.

### Löpmål och plan
- Användaren väljer löpmål (`settings.runGoal`: behålla, snabbare, orka längre, eller inget). Utan mål väljer appen pass som förut. Nybörjarspåret har ingen plan.
- Planen går i block om fyra veckor, tre som ökar och en lättare. Veckan räknas ur loggen, så ett uppehåll flyttar inte fram planen och inget räknas som missat.
- Högst ett hårt pass i veckan. Långpasset blir högst 10 % längre än det längsta passet de senaste 30 dagarna. Samma gräns (räknat i km) gäller alla löppass appen föreslår, med och utan löpmål, men inte nybörjarspåret. Hur mycket man sprungit under en vecka bromsar inte. Undantag: den som är ny och inte har loggat något startar på 45 min (10 km) eller 30 min (5 km) de första 30 dagarna.
- På dagens löppass väljer man Löpband eller Ute. Bytet gäller bara idag (`days.runDay`) och ändrar aldrig `settings.runPref`. Passet är detsamma tills man själv anpassar det: Kortare, Lugnt pass, Intervaller eller Längre. Kortet har bara knapparna Starta passet och Ändra. Platsen är en liten text som man trycker på för att fälla upp valet, allt annat ligger under Ändra (anpassa överst, logga utan timer under Fler val). Anpassningen är frivillig, Längre följer taket på 10 % och nybörjarspåret kan bara kortas (räknas då inte mot nästa steg).
- Farten ändras bara av hårda pass och av testpasset (20 minuter, frivilligt, vartannat block). Lugna pass ändrar aldrig farten, varken upp eller ner. Känns de för tunga föreslås lägre fart i timern.
- Nybörjarspåret (gång/jogg): ett steg i taget. Känns det för tungt sänks joggfarten (`settings.nybJog`, lägst 5,5 km/h), aldrig 10 km-farten. 10 km-fart och beräknade tider visas inte för nybörjare.
- Nybörjarspåret har tio steg och varje steg ska klaras två gånger med ansträngning högst 6/10. Två pass i rad på minst 8/10 ger ett steg tillbaka. Efter fyra pass på samma steg får man frågan om man vill prova nästa. Tackar man nej (`settings.nybFraga`) kommer den igen efter fyra pass till. `settings.runStep` är numret i passets id, inte platsen i listan, så att sparade värden alltid betyder samma pass. Nya steg får nya nummer.
- Kom igång: målen följer de delar man valt. Utan styrka visas inget målsteg, utan löpning visas inte "Bättre kondition". Schemat börjar på dagens veckodag när frågorna är klara. Mindre viktiga frågor ligger under Fler val.
- Nya besökare möts av en välkomstsida med Skapa konto. Enheter där någon varit inloggad (`rs-konto`) får inloggningen.
- Den som testar utan konto (`utanKonto()`) ser det överst på Idag och under Inställningar: att allt bara sparas på telefonen, att det kan försvinna och att man skapar ett konto för att använda appen på riktigt. Det man redan gjort följer med till det nya kontot. Rutan visas inte för den som har loggat ut eller vars inloggning gått ut. Den ersätter kortet Spara en kopia av dina loggar på Idag, kopian finns kvar under Inställningar.
- Ny medlem på en vilodag får knappen Starta första passet nu. Dagen byter plats med det första passet i schemat.
- Förslag på löppass: högst tre i veckan för nybörjare, två för gravida och nyförlösta. Användaren kan höja själv.
- Nybörjare i styrka med varierade pass har samma stora övningar per pass de första fyra veckorna. Små övningar växlar.
- Bål och vader ska finnas med minst en gång i veckan i alla styrkescheman, även vid 30 minuter. Benpassen (annars helkroppspassen) avslutas med två korta set.
- Efter minst sju dagar utan pass välkomnar Idag användaren, med val om ett lättare pass, att börja om veckan eller att köra som vanligt (stänger rutan). Aldrig något om vad som missats.
- Morgonrörlighet och Efter skrivbordet slutar med en till två minuters styrka för nacke och axlar, med gummiband om man har ett, annars mot vägg.
- Ändra-rutan visar först Byt pass, Flytta passet till i morgon och Vila idag. Allt annat ligger under Fler val.
- Byta tillbaka: dagens pass och de dagar som påverkas får exakt det de hade före dagens första byte (`settings.dagFore`), aldrig bara grundschemat. Appen kan själv ha flyttat dagens pass när ett annat pass loggades tidigare i veckan. Kortet på Idag visar ”Bytt från …” och Byt tillbaka, och samma val ligger överst under Ändra. Varje nytt sätt att byta dagens pass ska anropa `dagMinns()` och läggas till i `tests/bytpass.test.js`.
- Avstämningen kommer en gång i veckan om inget annat är valt. Framsteg jämför med samma veckodag förra veckan, aldrig en halv vecka med en hel.
- Passen byggs av sitt id (`m-i-6x3`, `m-t-2x10`, `m-l-45`, `m-e-30`, `m-test`). Ändra aldrig vad ett id betyder, eftersom loggar och pågående pass läses med det.

### Lopp med datum
- Användaren väljer sträcka och datum (`settings.runLopp`). Planen är samma som för löpmålet, men passen blir kortare före loppet: två veckor för halvmaraton och längre, en vecka för kortare lopp. Veckan efter är lugn. Taket på 10 % gäller som vanligt. Finns inte i nybörjarspåret.
- Appen säger ärligt hur långt det längsta passet hinner bli före loppet, uträknat med samma plan som sedan används (`loppNar`). Lopp på 15 km och längre sätter löpmålet Orka längre, och det står innan man sparar.
- Styrkan följer loppet: de sju dagarna före får benövningarna färre set (högst två de tre sista dagarna), och de två dagarna efter blir vila. Passet väntar i kön, inget hoppas över. Skälet står alltid på Idag och på passets sida, med knappen Kör som vanligt (`days.loppVanlig`, gäller en dag).
- Loppdagen ersätter dagens pass på Idag. Tas loppet bort ligger löpmålet kvar.

### Dagsform
- En hopfälld rad inne i dagens pass, under Starta passet. Passet och knappen ska alltid synas utan att man rullar. Två frågor: sömn och hur kroppen känns. Svaren vägs ihop med de senaste passen till ett kort råd med fasta regler. Appen ändrar aldrig passet själv, användaren trycker på Gör passet lättare.
- Går att stänga av direkt på kortet och slå på igen under Inställningar, Träning och schema (`settings.dagsform`). Hoppa över gäller bara i dag. Avstämningen väntar tills frågan är besvarad eller överhoppad, så att Idag bara frågar en sak i taget.
- Visas inte för den som inte har loggat något, på vilodagar, under pauser eller efter passet. Svaren skickas aldrig till AI-tjänsten. Inga poäng och inga procent.

### Träningsveckor
- Framsteg visar hur många av de senaste tolv veckorna som har minst ett pass. Talet nollställs aldrig, och den pågående veckan räknas först när man har tränat. Inga sviter som går att förlora.

### Större text
- `settings.stortext` gör texten 20 % större i hela appen. Bygget gör om varje `font-size` i px till `calc(px * var(--ts))`. Menyn längst ner behåller sin storlek. Nya sidor ska rymmas även med större text (`tests/granskning2.test.js`).

### Passen i kalendern
- En kalenderfil med de kommande sju dagarnas pass, med tid och påminnelse (`settings.kal`). Ändras inte av sig själv när ett pass flyttas. Användaren väljer kalender: Apple Kalender är förvald och tar alla pass på en gång. Google Kalender och Outlook kan inte ta emot filen i telefonen, så där öppnar varje pass en färdigifylld sida där användaren själv trycker Spara, och kalenderns egen påminnelse gäller. Inget skickas till Google eller Microsoft förrän användaren trycker på ett pass.

### Rekord i passet
- När ett set bockas av med den tyngsta vikten hittills visas Nytt rekord under övningen. Första gången en övning görs räknas inte. Försvinner om bocken tas bort.

### Röst under löppasset
- Telefonens egen uppläsning, avstängd tills man slår på den i timern eller i Inställningar (`settings.runRost`). Inget skickas någonstans. Säger varje del när den börjar, nästa del tio sekunder före bytet, när halva passet är klart och minuterna som är kvar var femte minut. Aldrig prat däremellan. Ute sägs tempot bara i de hårda delarna.

### Skivor på stången
- Visas ovanför seten i övningar med skivstång, med skivorna för nästa set utan tryck och vikten på stången som räknas (förval 20 kg). Raden öppnas för alla vikter och för att välja stång och skivor. Vilotimern får aldrig ligga över nästa set, vyn rullas då upp. Vikten räknas med stången, 20 kg om inget annat är valt. Stångens vikt sparas per övning (`settings.stang`), skivorna som finns gäller alla (`settings.skivor`). Går vikten inte att få ihop visas närmaste vikt under.

### Månaden i korthet
- En bild som ritas på telefonen och bara sparas eller delas av användaren själv. Innehåller pass, tid, kilometer, lyft vikt och rekord. Aldrig namn, kroppsvikt, mat, besvär, hälsovärden eller anteckningar, och inget om dagar utan träning.

### Din data
- När man skapar ett konto står det i två meningar vad kontot sparar, före knappen. Hela listan (`dinDataHTML`) är hopfälld och fälls ut på plats, där och under Inställningar → Konto och säkerhetskopia: vad som sparas, vad som inte sparas, vad som kräver ett ja, vem som kan se det och hur det raderas.
- Texten ska alltid stämma med koden och databasen. Börjar appen spara, skicka eller radera något nytt ändras listan i samma ändring.

### Menyn längst ner
- Sex knappar: Idag, Kost, Plan, PT, Framsteg och Inställningar. Varje sida har samma rubrik som knappen och en rad under om vad man gör där. På Idag säger raden vad som gäller just i dag.
- Det man ska göra ligger överst på sidan: Starta passet på Idag, dagens kostvanor på Kost, veckan på Plan, skrivrutan på PT. Detaljer går att fälla ut.
- Inställningar är en kort lista med högst nio knappar i tre grupper: Din träning, Hjälp på vägen och Appen. Varje knapp öppnar en egen sida, med en rad under knappen om vad som gäller nu. Allt sparas direkt.
- Val som få behöver ligger under Fler val längst ner på sidan. Ett nytt val läggs på en sida som redan finns, inte som en ny knapp på första sidan.
- Samma sak visas inte på flera sidor. Schemat ändras under Plan, statistiken ligger under Framsteg och grundvalen under Inställningar.
- Inställningar → Hjälp och kontakt har en lista med appens uppdateringar (`NYTT`), nyast först. En kort mening per nyhet i vanliga ord, det senaste datumet syns och äldre ligger bakom en knapp. Ingen prick och ingen ruta som säger till. Där står också versionen, med knappen Sök efter uppdatering, eftersom appen på hemskärmen inte har någon knapp för att ladda om. Appen söker själv vid start och högst var femte minut, aldrig under ett pass, och visar då Ny version finns överst.

### PT
- PT är en agent man chattar med om träning, mat och appen. Den slår upp det den behöver med verktyg i stället för att fråga, gör hela jobbet och lägger fram ett enda förslag. Svarar man på förslaget ändras det. Samtalet ligger bara i minnet och töms med Ny chatt. Frågor om annat svarar den inte på. PT ersätter rutorna för att logga, sätta mål, beskriva ett pass och läsa in ett pass från bild.
- Verktygen (`AGENT_VERKTYG` på servern, `PT_VERK` i appen) körs i appen på en kopia av inställningar, dagar och logg (`ptI`, `ptV.D`). Appen kontrollerar varje steg och svarar med ett fel när något inte går, så att AI:n kan rätta sig innan användaren ser något. Upplägg och inställningar går genom samma fasta lista som förut (`PT_ANDR` på servern, `PT_A` i appen, ska alltid ha samma nycklar).
- Inget ändras utan ett tryck på knappen Ja, ändra, som gäller hela förslaget. Det gäller även om man skriver "ja" eller "gör det". Har samma sak ändrats i appen under tiden förs förslaget inte över. De fem senaste ändringarna går att ångra, och det man själv ändrat sedan dess rörs inte.
- Ändringar i ett enskilt styrkepass ligger i `settings.ptPass` och gäller bara det passet. När passet är loggat är de borta. Det vanliga bytet av övningar som appen gör (undvik, fasta byten) rör inte rader som PT har lagt dit.
- Rättelser i loggen räknar om volym och fart, och anteckningar och smärta ligger kvar orörda.
- AI:n får läsa upplägget, passen och loggen med övningar, vikter, tider och ansträngning. Den får aldrig sparade kostval, kostvanor, besvär, smärta, anteckningar, hälsovärden eller vilka av målen rörlighet, vikt och hälsa man har. För sådana ändringar får den alltid samma neutrala svar, och appen förklarar resten för användaren. Ändringar av maten sparas i kostraden, aldrig i inställningarna.
- Två samtycken, båda av från början: att AI läser texten och träningen (krävs), och att texten sparas för att utveckla appen (frivilligt, PT fungerar lika bra utan). Slutar man spara raderas texterna direkt. Läser AI:n mer än det man sagt ja till höjs `pt.v`, och alla får frågan igen.
- Ett önskemål räknas som ett AI-anrop, även när det tar flera steg. Servern ger ett signerat kvitto för varje steg, högst nio steg.
- PT kan lägga till träning i dag utöver schemat: extra övningar (`extra`, `ovning_idag`) och ett extra pass (`extra_pass`). AI:n säger muskelgrupp och antal, appen väljer övningarna efter utrustning, nivå, besvär och vad som redan är med i dag. Varje övning blir en egen rad att godkänna. De ligger på dagen (`days.extra`, `days.extrap`), visas som Extra i dag på Idag och loggas som annan träning, så schemat ändras aldrig. PT kan också göra dagens pass lättare (`lattare`) eller flytta det till i morgon (`flytta`).
- "Kan du lägga till …" är en begäran, inte en fråga om hur appen fungerar.
- I programläget ändrar PT aldrig programmet, men kan byta övningar i ett enskilt pass. Det som inte går att göra sägs i en rad.
- PT svarar på hur appen används och visar en knapp till rätt sida. Allt den vet står i guiden `PT_GUIDE` i appen. Ämnena skickas med varje fråga, och texten slår den upp vid behov. Den vet inget annat och hittar aldrig på knappar eller sidor.
- **En ny eller ändrad funktion är inte klar förrän raden i `PT_GUIDE` stämmer**, på svenska och engelska. Raden `saknas` säger vad som inte finns. `tests/ptguide.test.js` ska köras före varje push. Den fäller namn på knappar som inte finns i appen, och den fäller en ny eller borttagen sida, del eller inställning tills guiden är genomgången (kör då med `GUIDE=klar`). Ändrat beteende i något som redan finns märker den inte, så det måste man själv skriva in.
- PT-sidan visar tre exempel. Fler ligger per område bakom Visa fler förslag (`PT_EXF`) och ska visa bredden. Bara sådant PT klarar tas med, och ett tryck fyller i rutan utan att skicka.
- Guiden innehåller aldrig uppgifter om användaren. Rader som inte gäller kontot (till exempel Min hälsa) skickas inte.
- Skriver någon värden från en undersökning till PT skickas man vidare till Min hälsa med texten ifylld. PT kommenterar aldrig värdena och sparar dem inte. Avläsning och granskning sker där, med det egna samtycket.

### Tyck till om appen
- Feedback skickas till den som utvecklar appen, aldrig till AI:n. Högst tre bilder, som kräver ett eget godkännande.
- Ett mejl säger att feedback har kommit, vilken typ och var den går att läsa. Texten och bilderna står aldrig i mejlet.
- Feedback är också appens kontaktväg och heter Kontakt i appen (Inställningar → Hjälp och kontakt, PT-sidan och på sidan som visas när något går fel). Inloggade kan lämna sin e-post för svar; den är ifylld och går att ta bort.
- Den som inte är inloggad når samma Kontakt från startsidan och inloggningen. Då krävs en e-post och bilder går inte att skicka. Servern tar emot högst 20 sådana per dygn.
- Appen visar aldrig en mejladress till den som sköter den, eftersom repot är publikt.
- Glömt lösenord skickar inget mejl från Supabase, utan öppnar Kontakt ifyllt. Den som sköter appen ger ett tillfälligt lösenord och skickar det bara till kontots egen e-post. Byt lösenord finns under Konto och kräver det nuvarande.
- Man ser och raderar sin egen feedback under Inställningar. Feedback och sparade PT-texter raderas efter 12 månader.

### Vilka funktioner som används
- Appen räknar vilka sidor och funktioner som används, för att kunna prioritera utvecklingen. Bara för den som har sagt ja. Frågan ställs en gång på Idag, under dagens pass, tidigast dagen efter Kom igång och bara när Idag inte frågar något annat. Valet ändras under Inställningar, PT och AI (`settings.stats`).
- Räknas: funktion, steg och datum, högst en gång per dag. Räknas aldrig: text, vikter, matval, svar, besvär, skäl till en lugn period eller något i Min hälsa.
- Det slumpade id:t finns bara på enheten, aldrig i kontot. Rader äldre än 12 månader raderas.
- Siffrorna visar hur många som använder en funktion, inte antal tryck. De finns under Inställningar, Hjälp och kontakt, Så används appen, och syns bara för konton i tabellen `utvecklare`. Servern lämnar bara ut färdiga antal.
- **En ny funktion ska få en rad i `ANV`** i samma ändring. Koderna är nycklar i databasen och byts aldrig.

### Schemat under Plan
- Plan → Schema visar all träning användaren har valt: veckan dag för dag, nästa vecka och ett kort per träningsform (styrka, löpning, rörlighet) med nästa pass och planen. En form som inte finns i schemat visas inte. De senaste fyra veckorna per träningsform ligger under Framsteg.
- Kommande pass är samma som på Idag (`comingPass()`). Kommande löppass kommer ur planen när ett löpmål är valt, annars är bara det närmaste känt.
- Passen som ingår i appen (löpning, rörlighet och styrkepass ur appens mallar) har raden ”Upplägg av JuztMove” (`upplAv()`, namnet i `UPPL_AV`). Inget personnamn ska stå i appen. Pass som AI:n satt ihop får inte raden. Program som ligger i en användares eget konto står som ”Ditt eget program. Syns bara i ditt konto.”, och användaren kan döpa om dem (`settings.progNamn`). Filen i kontot skrivs aldrig om.
- Dagar utan logg lämnas tomma. Siffrorna säger vad som gjorts, aldrig vad som missats.

### Upplägg att välja mellan
- Fem färdiga upplägg, skrivna för appen: Start, Tung, Volym, Hybrid och Mix (`UPPL`, `UPPL_PASS`). Man väljer under Plan → Schema, i Kom igång eller under Inställningar → Träning och schema → Styrka. Inget är förvalt.
- Start, Tung och Hybrid har samma pass varje vecka. Volym har två fasta och två varierade pass. Mix väljer nya övningar varje gång.
- Mix körs i perioder. En uppdelning av kroppen (`MIX_SPLIT`, tre eller fyra pass) ligger kvar i tolv pass, ungefär en månad, och byts sedan: bröst ligger med biceps i en period, med axlar och triceps i nästa och bara med axlar i den tredje. Varje varv i perioden har ett eget repsschema (`MIX_REPS`).
- Varje pass i Mix har sju eller åtta övningar, oftast fyra set, korta vilor (30–75 s) och eget tempo i två till fyra övningar, aldrig i alla. Pyramid, dropset och superset hör till vissa varv. Platsen räknas ur `settings.splitIdx`, inget nytt sparas. Kortas passet tas övningar från den muskelgrupp som har flest.
- En övning som inte passar utrustningen, ett besvär eller det man valt bort byts mot en med samma rörelse.
- Ett byte rör aldrig loggen, vikterna eller platsen i ett eget program. Det man hade sparas i `settings.uppl.fore`, så att det går att gå tillbaka.
- Styrka och löpning väljs var för sig. Ett byte av styrkeupplägg rör aldrig löpdagar, löpmål eller löpplan. Hybrid lägger till två löppass bara för den som inte har löpning i schemat.
- I Kom igång väljer man först mellan Anpassat efter dina svar (appen bygger passen) och ett färdigt upplägg. Hur ofta övningarna ska bytas visas bara för Anpassat: Nya övningar varje gång (`varierat`) eller Samma övningar varje vecka (`fast`).
- Stämmer inte antalet styrkedagar med upplägget frågar Kom igång om man vill behålla sina dagar (förvalt, passen går runt) eller ändra till upplägget. Mix frågar aldrig.
- Passlängden gäller även färdiga upplägg (`settings.uppl.min`). För långa pass kortas: de sista, mindre övningarna bort först ner till fyra, sedan färre set, sist ner till tre övningar. De stora lyften är alltid kvar. Den som saknar `min` (valde upplägg innan detta fanns) har hela passen tills hen själv väljer en tid.
- Mix behåller de styrkedagar man redan har. Passen går runt oavsett hur många dagar det är.
- Ett inläst program kan tas bort under Inställningar. Pass man själv har lagt in, loggar, vikter och rekord ligger kvar. Är en övning bara loggad under ett annat namn föreslås vikten därifrån, sänkt med tio procent.
- Upplägg skrivs från grunden. Innehåll ur ett inläst program används inte som förlaga och läggs aldrig i koden.

### Min hälsa
- Användaren skriver egen text eller matar själv in en export från en hälsoundersökning (zip, PDF, bild, text) och väljer vilka delar som läses in. Alla undersökningar går samma väg, ingen leverantör är särskilt inbyggd eller namngiven.
- Eget samtycke, skilt från AI-hjälpen. Personnummer, kontaktuppgifter och kända namn tas bort ur text i telefonen före sändning. PDF och bild skickas som de är, och det står i appen.
- Datafiler med strukturerade mätvärden läser appen själv, utan AI. Rådata från mätutrustning hoppas över. Lösenord till låsta zip-filer används bara på enheten och sparas aldrig.
- Varje avläst siffra kontrolleras mot filens text. Det som inte går att bekräfta visas som tomt fält. Inget sparas innan användaren har granskat.
- Korta egna texter sparas ordagrant, inte omskrivna av AI. Förslagen bygger på senaste värdet av varje mätning, även ur äldre undersökningar (högst 550 dagar).
- Appen räknar ut om ett värde ligger över, under eller inom referensen. En AI-text som säger något annat visas inte.
- AI väljer bara bland ändringar som appen själv har räknat fram. Varje ändring godkänns för sig och går att ångra.
- Hälsovärden ligger i en egen rad (`doc='halsa'`), aldrig i inställningar, lokal lagring, säkerhetskopia, statistik eller krets.
- Sidan visar överst det man jobbar med, område för område, och bara ändringar som fortfarande gäller. Nya förslag visas ett åt gången. Knappen för att lägga till en undersökning eller egen text syns alltid, resten är hopfällt.
- Kostvanor som föreslås följer valen under Kost, se nedan.
- Delen är avstängd som förval (`settings.halsaPa`) och ska inte öppnas för andra innan det är prövat om den räknas som medicinteknisk produkt.

### Kost
- En eller två kostvanor som bockas av på Idag. Ingen matdagbok, inga kalorier, inga viktmål, och vanorna påverkar inte om dagen räknas som hel. Kost är en egen flik bredvid Idag och finns för alla.
- Användaren väljer hur hen äter och vad hen undviker. Fasta regler i appen filtrerar vanor, exempel och måltidsidéer. AI får bara välja bland vanor som redan passar.
- Allt innehåll i vanor och idéer är märkt per ämne. En ny idé måste märkas, och `tests/kost.test.js` prövar alla kombinationer mot fristående ordlistor.
- En vald vana som krockar med ett nytt kostval ligger kvar, med frågan om att välja en annan.
- Kostvalen ligger i en egen rad (`doc='kost'`) och i en egen nyckel på telefonen, aldrig i inställningar, säkerhetskopia, statistik, krets eller AI-anrop. Det man själv skriver om mat på PT-sidan läses av AI:n, och det står i appen.
- PT:n svarar kort på frågor om användarens egen träning. Appen räknar fram siffrorna (`ptFakta`) och skickar dem med. Svaret visas bara om varje siffra i det finns i det som skickades, annars säger appen att den inte kan svara säkert. Besvär, smärta, matval, hälsovärden och anteckningar skickas aldrig med som underlag till svaret. PT:n kan också byta mellan de färdiga styrkeuppläggen.
- PT:n ändrar aldrig något själv. Allt visas som förslag och gäller först när användaren trycker på Ja, ändra (eller sparar passet eller målet). Svaret får aldrig låta som att något redan är ändrat: `ptRensa` tar bort sådana meningar, och finns det ett förslag står det "Inget är ändrat än".
- Raden vid dagens pass visas bara på styrkedagar och inför löppass på minst en timme.
- Under dagens kostvanor på sidan Kost står kostråden: korta punkter under en rubrik som säger vad de bygger på. ”Kostråd baserade på ditt senaste hälsobesök” (kräver Min hälsa) kommer ur värden utanför referensen och matråden därifrån. ”Kostråd baserade på ditt mål” finns för alla. En punkt är en uppmaning med en mängd när det finns en, och öppnas för exempel och varför. Samma råd står aldrig i båda listorna. Specialkost och kostvanor ligger hopfällda längst ner på sidan. Överst går dagens kostvanor att bocka av, samma som på Idag.
- Veckans mat på sidan Kost: tryck på grönt, fisk, baljväxter eller fullkorn som man ätit i dag. Räknar dagar i veckan, aldrig mängder eller kalorier, och delar data med kostvanorna. Den som inte äter fisk får andra rader. Inget sägs om det som saknas, bara en rätt som passar härnäst.
- Protein i gram räknas på målet (1,6 gram per kilo för muskler och styrka, 1,4 för kondition, 1,2 för form) och på vikten man skrivit in, annars vikten från hälsobesöket. Högst 100 kilo räknas, och ligger ett njurvärde utanför referensen visas inga gram. Vikten från hälsobesöket sparas inte någon annanstans.
- Allt räknas fram i appen med fasta regler. Inget skickas till AI-tjänsten och inget sparas förrän ett råd görs till kostvana. På Idag visas ett råd om dagen när hälsobesöket har gett råd.
- Ett råd om att undvika något får aldrig ge ett val att äta mer av det. Nya matval läggs bara till när de har stöd i kostråd eller sammanställd forskning.
- Appen kopplar aldrig mat till symtom och hjälper inte till att hitta vad någon inte tål, eftersom det kan göra den till en medicinteknisk produkt.

## Tekniska begränsningar
- Appen är en PWA och kan inte läsa steg från Apple Hälsa eller Health Connect (kräver native). Möjlig brygga: en iOS-genväg som skickar dagens steg till Supabase.
- Push-notiser på iPhone fungerar bara när appen är tillagd på hemskärmen.
- "JuztMove" är ett arbetsnamn: håll det på ett ställe (konstant + name/short_name i manifestet), inte i tabellnamn.
- Namn på källprogrammen som passen kommer från får inte synas någonstans i appen.

## Framtid (vid uppskalning)
- Ersätt importerade pass från andra prenumerationer med egna.
- Ett abonnemang kan räknas som skattefri friskvård (friskvårdsbidrag); stillasittande kontor är en naturlig målgrupp.
