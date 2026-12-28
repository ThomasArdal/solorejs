---
name: sembo-ugentlig
description: Opdaterer SoloRejs' Sembo-rejser (fly+hotel til udlandet) ved at køre solo-søgninger (1 voksen) hos sembo.dk i Chrome, finde billigste afrejsedag i priskalenderen og skrive den ind i data/trips.json. Kør lokalt, fx hver mandag. Bruges ved "kør Sembo", "ugentlig Sembo-opdatering".
---

# Ugentlig Sembo-opdatering

Sembos priser står ikke i sidens tekst, men hentes dynamisk. Derfor kører denne skill lokalt i Chrome (`mcp__claude-in-chrome__*`), og ikke i det natlige cloud-job (som springer operator "Sembo" over).

**Kun udlandet.** Rejser til Danmark må ikke tilføjes. Kandidater med `country: "Danmark"` springes over.

## Forudsætninger
- Miljøvariabel `ADTRACTION_TOKEN` (Adtraction API-nøgle). Den må aldrig skrives i repoet eller i svar. Tjek kun, at den er sat (`[ -n "$ADTRACTION_TOKEN" ]`), og vis aldrig værdien.
- Indlæs Chrome-værktøjerne med ét `ToolSearch`-kald: `tabs_context_mcp, tabs_create_mcp, tabs_close_mcp, navigate, computer, javascript_tool, browser_batch`.
- Kandidater: `tools/sembo-candidates.json` (id, sku, name, country, tripType, packageType, nights, pageUrl). Kun disse må oprettes. Nye destinationer: slå deres `sku` op i Adtraction-feedet (`destination:<nr>`, se `tools/adtraction-discover.mjs`) og tilføj dem til filen (id = `sembo-<slug>-fly-hotel`, `pageUrl` uden `affiliate-id`).

## Kandidater (38)
- **22 eksisterende** (oprettet og opdateret hver uge): Rom, Barcelona, Gran Canaria, Lissabon, Athen, Rhodos, Porto, Funchal, Mallorca, Wien, Kraków, Dubrovnik, Paris, Amsterdam, London, Berlin, Istanbul, Antalya, Dubai, Phuket, Bangkok, Venedig.
- **16 nye, tilføjet 2026-11-23 og endnu aldrig hentet** (første kørsel opretter dem, så de kræver `description`, `highlights` og `includes`, se "Skriv resultatet"):
  - Citytrips, 3 nætter: Milano, Nice, Edinburgh, Stockholm, Oslo, Bergen, Gdańsk, Salzburg, Split, Marseille, Hamborg, München.
  - Solferie, 7 nætter: Korfu, Koh Samui, Krabi, Tenerife (Arona).
- Ved første kørsel af de nye: tjek at destinationsfeltet på Sembo-siden faktisk viser den rigtige by (især "Arona" for Tenerife, hvor hotellerne skal ligge i det sydlige Tenerife). Koh Samui og Krabi har lange fly (kan lande dagen efter, evt. omstigning). Er der ingen brugbar pris for en ny destination, så spring den over og skriv det i rapporten.
- 38 destinationer er en lang kørsel (ca. 6 browserkald pr. destination; 2 destinationer pr. batch). Kør dem gerne i hold (fx de 22 eksisterende og de 16 nye hver for sig) og gem observationer i scratchpad efter hver 2.-3. destination, så en afbrudt forbindelse ikke koster alt.

## Princip: billigste afrejsedag
For hver kandidat søger du én gang (afrejse = dagens dato + 21 dage, `nights` fra kandidaten), og så vælger du **den billigste afrejsedag i priskalenderen**. Den dag er rejsen, der skrives ind. Kun dage fra og med dagens dato + 14 dage tæller.

## Pr. kandidat (brug `pageUrl` uden `affiliate-id`, så testbesøg ikke tæller som klik)
Hele flowet styres uden pixelkoordinater (Sembo ændrer layout, bannere osv.): knapper findes på tekst/aria-label, datoer på kalenderens aria-label og priser på priskalenderens knapper. Koden ligger i `tools/sembo-browser.js` (funktionerne A, B og C).

**Opsætning (én gang pr. kørsel):** åbn en fane på en sembo.dk-side, læs `tools/sembo-browser.js`, og gem de tre funktioner i `localStorage` med ét `javascript_tool`-kald (`localStorage.sA = A.toString(); localStorage.sB = B.toString(); localStorage.sC = C.toString();`). localStorage overlever `navigate` på samme domæne. Kald dem derefter med `await (0,eval)('('+localStorage.sA+')')(...)`.

**Pr. kandidat, ét `browser_batch` med 2 destinationer** (4+ pr. batch timer ud, og så mister du resultaterne). Afrejse = dagens dato + 21 dage, hjemrejse = afrejse + `nights`, MIN = dagens dato + 14 (ISO):
1. `navigate` til `pageUrl`, `wait` 4 s.
2. **A**: `(0,eval)('('+localStorage.sA+')')(DEP, RET, N)`. Lukker popup, vælger *Fly + hotel*, 1 voksen og datoerne, og verificerer felterne selv. Svarer `SEARCH <destination> | <datoer> | 1 voksen` og trykker Søg, ellers `ERROR ...`: tjek da destinationen, og ret manuelt, før du går videre. Tjek destinationen i svaret (især "Arona" for Tenerife).
3. `wait` 8 s.
4. **B**: `(...sB...)(MIN)`. Åbner "Fleksibel afrejse? Sammenlign priser", læser MIN's måned og den næste i kalenderen, vælger billigste dag ≥ MIN og returnerer de tre billigste (`n` = antal dage med pris). Svarer `NOPRICES` eller `NOTRIGGER` hvis der ingen priser er. Venedig uden flyvninger kan i stedet give timeout efter 45 s: tag et skærmbillede, og viser siden "Vi kunne ikke finde nogen flyvninger", så spring kandidaten over og skriv det i rapporten.
5. **C**: `(...sC...)()`. Vælger billigste dag i kalenderen, trykker *Anvend*, venter og returnerer `day=`, samlet pris, flyvninger (ud, og retur efter `##`), hotel, værelsestype, forplejning og afbestilling. Tjek at `day=` og prisen svarer til B. Teksten renses for `= & ? _ %`, fordi værktøjet ellers blokerer svaret ("Cookie/query string data"); hotelnavne som "Marvie Hotel & Health" skal derfor gendannes, når du skriver dem.

Aflæs i C-svaret:
   - samlet pris, antal nætter og datoer ("Rom, Italien, 3 nætter, ons. 16 - lør. 19 dec. 2026")
   - flyselskab, tider, "Direkte flyvning" eller "1 omstigning" (ud og hjem kan være forskellige), "Dette fly ankommer den ..."
   - hotelnavn, bedømmelse (+ antal vurderinger; kan mangle), bydel, værelsestype ("Enkeltværelse", "Dobbelt- eller tosengsværelse til enkeltbrug", "Room for 2+1", "Kahyt uden vindue" og "Suite" er IKKE enkeltværelse), forplejning, afbestilling ("Ingen tilbagebetaling" / "Gratis afbestilling frem til ...").

Skrift i observationsfilen: notér pr. kandidat id, afrejse, nætter, pris, fly, hotel (bedømmelse, bydel), værelse, forplejning og afbestilling i scratchpad efter hvert hold. Tekster kan bygges ud fra en tabel med et lille Node-script (skabelon for `description`/`highlights`/`includes`) i stedet for at skrive 38 gange i hånden.

Hvis noget går galt: tag et skærmbillede, og læs DOM'en (`read_page`/`javascript_tool`) i stedet for at gætte på koordinater.

Brug aldrig *Fortsæt til booking*, og indtast ingen personlige oplysninger. Luk fanen, når du er færdig.

## Hvis aflæsningen fejler
Spring kandidaten over og skriv den som "kunne ikke aflæses". Opdater aldrig en rejse med en pris, du ikke har set. Brug ikke `read_network_requests` eller URL-parametre til at udlede interne API'er. Mister Chrome-forbindelsen midt i en batch, så gentag ikke handlingen blindt: kald `tabs_context_mcp` og se, hvor siden står.

## Skriv resultatet
1. Skriv en observationsfil i scratchpad (ikke i repoet):
   `[{ "id", "price" (tal), "departureDate", "nights", "hotelName", "roomType", "board", "flight", "checkedDate", "description", "highlights", "includes" }]`
   `board` skal være en af: Ingen måltider | Morgenmad | Halvpension | Helpension | All inclusive | Ukendt (sembo-upsert.mjs mapper ellers fx "Morgenmad inkluderet" til "Morgenmad", og alt umappeligt til "Ukendt").
   Andre felter (fx `cancellation`, `rating`) ignoreres af scriptet, men er nyttige at have, når du skriver tekster.
   `departureDate` er afrejsedagen for flyet (langdistancefly til Thailand og Dubai lander dagen efter, hotellet starter så den dag). `nights` er hotelnætter.
2. **Tekster.** `description/highlights/includes` er nødvendige for nye rejser. For eksisterende rejser skal du **sammenholde de nuværende tekster med det, du har set**, og rette alt, der ikke længere passer: nyt hotel, direkte fly vs. omstigning, værelsestype, forplejning, om afbestilling er gratis, bedømmelse. (2026-11-23 var det 13 af 22: bl.a. Phuket stod som direkte, men havde 1 omstigning.) Dansk, egne ord, kun fakta du har set på siden. Skriv ikke noget om bydel, transport, køkken eller lignende, medmindre det stod på siden (fx "aparthotel" er set, "eget køkken" er ikke). Afbestilling beskrives som "frem til få dage før afrejse", medmindre fristen ligger mere end ca. en uge før.
3. Kør `node tools/sembo-upsert.mjs <fil>` med `ADTRACTION_TOKEN` sat. Scriptet opretter/opdaterer pr. stabilt id, sætter `sourceUrl` til Adtraction-trackinglinket og `soloType: "soegepris"`, og sætter `imageUrl` (headerbillede) fra feedet. `fetch-images.mjs` og natjobbet rører ikke rejser med `imageUrl`. Kør `node tools/sembo-upsert.mjs --images`, hvis du kun vil opdatere billeder. Tekster til eksisterende rejser (`description`, `highlights`, `includes`) overskrives kun, hvis de står i observationsfilen.
4. Kør `node tools/build.mjs`. Hashen på `styles.css`/`app.js` er normaliseret mod linjeskift, så et build på Windows giver samme resultat som nattejobbet (ellers ændres alle sider).
5. Rapportér: oprettet / prisændringer (gammel → ny, inkl. ny afrejsedato) / tekster rettet / sprunget over. Vis nye og ændrede tekster, før du committer.
6. Commit til `main`, når brugeren har set rapporten og bekræfter. Kør `git pull --rebase` før push: nattejobbet kan have merget en PR. Opstår der konflikter i genererede filer (`index.html`, `rejse/*/index.html`, `sitemap.xml`), så løs dem ved at tage `data/trips.json` som den er flettet og køre `node tools/build.mjs` igen, ikke ved at redigere HTML i hånden.

## Vigtigt
- Priserne svinger fra gang til gang (samme dag kunne give 1.997 kr. ved ét opslag og 3.821 kr. ved det næste), så de er et øjebliksbillede. Beskrivelsen siger det, og siden viser "Pris tjekket <dato>".
- Afrejsedato i fortiden fjernes ikke automatisk. Kør skillen ugentligt, så datoerne holdes frem.
- Nye rejser tæller med i det samlede antal (68 pr. 2026-11-23, 84 hvis alle 16 nye oprettes).
