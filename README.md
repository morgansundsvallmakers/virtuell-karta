# Virtuell karta

Virtuell karta är en webbaserad applikation för att skapa, utforska och interagera med tredimensionella miljöer, baserade på såväl verkliga som fiktiva platser.

Syftet är att göra det enkelt att bygga upp virtuella miljöer av egna 3D-modeller utan att behöva programmera varje enskild värld. Miljöerna kan användas för virtuella rundvandringar, visualisering, planering, utbildning, simulering och spel.

En grundprincip är att hålla **grundvärlden, föremålen och deras funktioner åtskilda från själva applikationen**. Samma applikation kan därför användas för olika slags miljöer och uppgifter.

## Kom igång

- **[Öppna Virtuell karta](https://morgansundsvallmakers.github.io/virtuell-karta/)**
- **[Prova demovärlden direkt](https://morgansundsvallmakers.github.io/virtuell-karta/?demo)**
- **[Alhambra – Nasridpalatsen (v5)](https://morgansundsvallmakers.github.io/virtuell-karta/?alhambra)**

Ingen installation eller användarregistrering behövs. Använd en modern webbläsare med WebGL. Applikationen kan användas med tangentbord och mus eller med pekskärm.

I demovärlden kan du prova styrningen och byggfunktionerna utan att ändra din egen sparade värld.

## Funktioner

- Importera egna grundvärldar och föremål i GLB-format.
- Gå omkring i förstapersonsperspektiv med gravitation och kollisionshantering.
- Spring, hoppa, huka dig, lägg dig ned, luta dig åt sidan och titta närmare på föremål.
- Växla mellan förstapersonsvy och översiktsvy.
- Välj belysning och valbara skuggor med tre kvalitetsnivåer per scen.
- Välj grå bakgrund, sommarhimmel, nattlandskap, medelhavslandskap, svenskt sommarlandskap eller eget 360°-panorama per scen.
- Placera, rotera, kopiera och ta bort föremål.
- Placera föremål på horisontella ytor, väggar och tak.
- Plocka upp, bära och använda interaktiva föremål.
- Öppna och stäng dörrar som är förberedda för detta i grundmodellen.
- Växla materialvarianter för förberedda föremål.
- Spara modeller och scener lokalt samt exportera och importera kompletta scener.
- Analysera renderingsprestanda, modellstorlek och resursanvändning.

## Styrning

Klicka i 3D-vyn för att låsa muspekaren och se dig omkring med musen. Under **Vy** kan du ändra muskänsligheten (50–250 %, där 100 % är ursprunglig hastighet) och invertera musens Y-axel. Inställningarna gäller gånglägets musstyrning, sparas lokalt i webbläsaren och följer inte med scenexporten.

| Tangent eller kontroll | Funktion |
| --- | --- |
| W, A, S, D eller piltangenterna | Förflytta dig |
| Mus | Titta omkring |
| Shift (håll ned) | Spring |
| Mellanslag | Hoppa |
| C | Växla mellan stående och hukande |
| Z | Lägg dig ned eller återgå till föregående kroppsställning |
| Q / T (håll ned) | Luta åt vänster / höger |
| Höger musknapp (håll ned) | Zooma in för att titta närmare |
| E | Använd det interaktiva föremål eller den dörr du siktar på |
| F | Plocka upp; i besöksläge visa placering med nästa F och bekräfta med F |
| R | Rotera föremålet du håller 15° kring vertikalaxeln |
| Vänster musknapp (med muslås) | Aktivera föremålet i handen om det har en verktygsfunktion eller materialvarianter |
| Esc | Frigör muspekaren; avbryt först placeringen i besöksläge, därefter föremålshanteringen |

Du kan använda E för att exempelvis öppna en dörr även när du håller ett annat föremål i handen.

På pekskärm drar du i 3D-vyn för att titta omkring. Använd pilknapparna för att gå och de övriga knapparna på skärmen för att utföra åtgärder. I översiktsvyn kan du rotera och zooma med mus eller pekgester.

## Skapa en egen värld

1. Skapa eller ta fram en 3D-modell av exempelvis ett hus, ett kontor eller en verkstad.
2. Exportera modellen som en GLB-fil. Använd verklig skala, där en enhet motsvarar en meter, och Y-axeln är uppåt.
3. Klicka på **Importera värld** och välj din grundmodell.
4. Välj **Gå omkring** för att utforska miljön.
5. Använd **Översikt** för att se miljön utifrån och **Startposition** för att återgå till startpunkten i gångläget.

Grundmodellen bör innehålla byggnadens fasta delar, till exempel väggar, golv, tak och trappor. Möbler, skyltar och annan utrustning kan sedan läggas till som separata föremål.

En ny grundmodell ersätter den aktuella egna grundvärlden, men befintliga föremålsplaceringar behålls. Vid uppdatering av en byggnad bör därför skala, orientering och koordinatsystem vara oförändrade. Exportera en säkerhetskopia före större ändringar.

## Verktygspanelen

Menyn är uppdelad i fällbara grupper: **Värld och scen**, **Vy**, **Miljö**, **Föremål och modellbibliotek**, **Diagnostik** och **Hjälp**. Import och export av kompletta scener ligger under Värld och scen. Lägesväljaren finns överst, bredvid knappen för att dölja verktygen.

## Miljö och horisont

Öppna en värld och välj **Verktyg → Miljö**. Grå bakgrund är standard även för äldre scener. Välj **Sommarhimmel** för en inbyggd, procedurgenererad himmel med moln, **Nattlandskap** för stjärnhimmel och avlägsna bergssilhuetter och små stjärnor som behåller sin skärmstorlek, **Medelhavslandskap** för berg och kullar i varma färger, **Svenskt sommarlandskap** för grönskande skog och ängar, eller **Importera 360°-bild** för ett eget panorama med himmel och landskap runt världen. Importen stöder equirektangulära JPG-, PNG- och WebP-bilder med proportionerna 2:1, upp till 24 MB. Bilden skalas vid behov ned till 4096 × 2048 pixlar och lagras som JPEG. Med reglaget kan landskapen och det egna panoramat roteras runt vertikalaxeln.

De inbyggda miljöerna genereras vid behov i 1024 × 512 pixlar (2 MiB rå RGBA-textur vardera). Endast den valda bakgrundens textur behålls; renderaren kan skapa ytterligare grafikresurser. Inställningen sparas lokalt **per scen**, även för demovärldarna. Panoramat ingår i scenens JSON-export, också när det tillfälligt är dolt. Välj **Ta bort panorama** för att rensa bilddata. Ingen bild laddas upp till en server. Bakgrunden är visuell och ligger på skenbart oändligt avstånd: den skapar varken mark eller kollisioner.

### Belysning och skuggor

Under **Miljö → Belysning** finns **Ursprunglig** (samma belysning som tidigare), **Anpassa till miljön**, **Dagsljus** och **Nattljus**. Automatläget använder nattljus med nattlandskap och dagsljus annars. I de nya lägena kan ljuskällans riktning och höjd ändras. Reglaget för ljusstyrka under Vy fungerar fortfarande.

Skuggor aktiveras separat och är avstängda som standard. Låg, normal och hög kvalitet använder en riktad skuggkarta på 512, 1024 respektive 2048 pixlar per sida. Skuggkameran anpassas till grundvärlden, och fasta delar, placerade föremål och öppningsbara dörrar kan ge skuggor. Skuggkartan återanvänds mellan bildrutorna och beräknas på nytt när ljusriktning, skuggkvalitet, synliga tak, dörrar eller placerade föremål ändras. Att bara gå omkring eller vrida blicken uppdaterar inte skuggkartan. I diagnostiken visas skuggkartans uppdateringar per sekund (normalt 0/s när världen är stilla). En stor grundvärld ger grövre skuggdetaljer, och skuggor kan ge lägre bildfrekvens. Jämför därför med/utan skuggor och välj lägre kvalitet vid behov. Alla ljuslägen och skugginställningar (utom det befintliga ljusstyrkereglaget) sparas i scenen och följer med vid JSON-export.

### Lokala lampor

I byggläge kan du välja **Lägg till testlampa** i Föremål och modellbibliotek. Modellen blir vald i biblioteket; välj Placera i världen och placera med F. Testlampan har varmt punktljus och är tänd vid ny placering. Sikta på lampan och använd E för att tända eller släcka. Under Modellegenskaper → Ljuskälla kan även egna modeller konfigureras som punktljus eller riktat ljus. Ljuskällans lokala position mäts i meter från modellens placeringsankare. Varje exemplar har sitt eget tänd/släckt-tillstånd. Lokala ljuskällor har ännu inga egna skuggor och kan därför lysa genom väggar. En mesh med namnet `lamp_bulb` och ett emissivt material får ett individuellt ljusglöd när lampan är tänd.

## Byggläge och besöksläge

| Byggläge | Besöksläge |
| --- | --- |
| Importera och placera modeller | Utforska miljön |
| Flytta fasta och bärbara föremål | Flytta endast bärbara föremål |
| Kopiera och ta bort föremål | Använda interaktiva föremål |
| Ändra egenskaper för modeller | Interagera med dörrar och materialvarianter |

Applikationen startar i besöksläge. Klicka på lägesknappen för att växla till byggläge.

## Föremål och modellbibliotek

### Importera och placera föremål

1. Läs in en värld och välj **Gå omkring**.
2. Växla till **Byggläge** och öppna gruppen **Föremål och modellbibliotek**.
3. Klicka på **Importera föremål (GLB)**.
4. Välj om modellen ska placeras direkt eller bara sparas i modellbiblioteket.
5. Öppna **Modellegenskaper** och välj önskad placeringstyp för modellen. Om du håller modellen redan, avbryt först och välj sedan **Placera i världen**.
6. Sikta på placeringsytan. Rotera vid behov med R och placera med F.

Samma modell kan användas flera gånger i världen utan att modellen behöver importeras på nytt. Du kan också sikta på ett befintligt föremål och välja **Kopiera i sikte** eller **Ta bort i sikte** i byggläge.

### Placeringstyper

| Typ | Exempel |
| --- | --- |
| Horisontell yta | Möbler, muggar, utrustning på golv eller bord |
| Vägg | Tavlor, skyltar, väggmonterad utrustning |
| Tak | Taklampor och andra takmonterade föremål |

Föremålets begränsningslåda (bounding box) snäpps mot den valda typen av yta. Modellen roteras kring vertikalaxeln, så dess grundorientering bör vara korrekt när den exporteras. Väggföremål riktas automatiskt med framsidan (+Z) ut från den vägg man siktar på. R justerar rotationen i steg om 15° relativt väggen. När ett väggföremål plockas upp på nytt eller kopieras återgår förhandsvisningen till automatisk orientering; avbrytning ändrar inte den ursprungliga placeringen. Redan placerade föremål ändras inte vid inläsning. Golv- och takföremål behåller tidigare rotationsbeteende.

Den gröna placeringsförhandsvisningen visar en giltig placering. Rött visar en ogiltig placering. I besöksläge visas placeringsspöket först när du trycker F medan du håller ett föremål. Tryck F igen för att bekräfta en giltig placering, eller Esc för att återgå till att bära. Ogiltiga förhandsvisningar döljs. I byggläge visas förhandsvisningen automatiskt.

### Modellegenskaper

Öppna dialogen **Modellegenskaper** i byggläge, med önskad modell vald i listan. Spara för att tillämpa ändringarna.

**Kollisionsgeometri** styr hur spelaren blockeras av ett föremål: Detaljerad använder modellens trianglar (standard även för äldre modeller); Box använder en osynlig omslutande låda med 12 trianglar som följer modellens rotation; Ingen låter spelaren passera. Box passar enkla dekorationer men blockerar även tomrummen i en möbel. Valet gäller alla exemplar av modellen, sparas lokalt och följer med vid JSON-export. Det ändrar inte utseende, ljus, siktinteraktioner eller placeringsytor. Grundvärld och dörrar behåller sin befintliga kollision.

- **Kan bäras i besöksläge:** gör modellen möjlig att plocka upp även i besöksläge.
- **Dold interaktionsmarkering i besöksläge:** döljer begränsningslådans markering för modellen i besöksläge. Föremålet i sig döljs inte, och funktionen tar inte bort interaktionsmöjligheten.
- **Placering:** anger vilken typ av yta modellen snäpps mot.
- **Simulerad strålkälla:** anger om modellen bidrar till den virtuella strålningssignalen och vid vilket simulerat referensvärde.
- **Verktygsfunktion:** välj dosratsmätare för ett föremål som ska kunna mäta den simulerade signalen.

Egenskaperna hör till modellen i biblioteket och gäller dess placerade exemplar.

Via **Hantera modellbibliotek** kan du se modellernas filstorlek och antal exemplar samt rensa oanvända modeller. Modeller som används av sparade scener skyddas mot radering.

## Interaktiva föremål

E används för att aktivera det du siktar på. Vänsterklick med muslås, eller knappen **Använd i handen**, används för föremålet du håller när det har en verktygsfunktion eller en tillgänglig materialvariant.

Exempel på befintlig interaktion:

- Dörrar som öppnas och stängs.
- Fönster där glasets material växlar mellan exempelvis vanligt glas och en persienn.
- Föremål som kan plockas upp, flyttas och placeras tillbaka.

Materialväxling bygger på glTF-tillägget `KHR_materials_variants`. Dörrar behöver särskild information i grundmodellen. En vanlig importerad GLB blir inte automatiskt en fungerande dörr eller ett mätinstrument.

### Prova simulerad strålning

Importera ett föremål, välj det i biblioteket och aktivera **Simulerad strålkälla** i Modellegenskaper. Ange ett fiktivt dosratvärde vid en meters avstånd och placera ut föremålet. Välj en annan modell som **Dosratsmätare**, markera den som bärbar och placera den i världen. I besöksläge plockar du upp instrumentet med F och slår på/av med vänsterklick (eller **Använd i handen**). E fungerar fortfarande för dörrar och andra föremål.

Instrument med en UV-mappad mesh kallad `instrument_display` får en uppdaterad display; övriga modeller får en enkel avläsning på skärmen. Mätningen stängs av när instrumentet ställs ned eller avbryts. Den förenklade spelmodellen summerar fiktiva avståndsberoende signaler, utan skärmning, bakgrund eller realistisk instrumentrespons. Värdena är aldrig verkliga mätningar.

## Spara, exportera och återställ

Applikationen lagrar egna importmodeller och scener lokalt i webbläsarens IndexedDB. Det finns ingen serverbaserad lagring eller automatisk synkronisering mellan datorer. Vid vanlig sidstart läses den senaste egna världen och dess föremål in automatiskt om en sådan finns sparad. Annars visas startvyn. Direktlänken med `?demo` startar alltid demovärlden.

- **Spara scen:** sparar den aktuella scenen lokalt.
- **Senaste egen värld:** återställer den senast sparade egna världen med tillhörande föremål.
- **Exportera scen:** skapar en JSON-fil med grundmodellen, använda föremålsmodeller, placeringar och materialtillstånd.
- **Importera scen:** läser in en tidigare exporterad JSON-fil och ersätter den aktuella egna scenen.

Föremålsplaceringar sparas också automatiskt när en placering genomförs. Exportera ändå regelbundet scenen som säkerhetskopia, särskilt innan du rensar webbläsardata, uppdaterar grundvärlden eller byter dator.

Demovärldarna (Demo och Alhambra) och den egna världen sparas separat. Alhambra öppnas med knappen Alhambra eller direktlänken `?alhambra`. Ytterligare egna världar kan förvaras som exporterade scenfiler.

## Prestanda och diagnostik

Öppna gruppen **Diagnostik** och slå på diagnostiken när du behöver undersöka prestanda. Den visar bland annat bildfrekvens, renderingsanrop, trianglar och uppskattad resursanvändning. **Resurser per modell** hjälper dig att identifiera modeller med stora texturer, komplex geometri eller omfattande kollisionsdata.

Resurser per modell kan också öppnas för en enstaka kontroll utan att slå på den kontinuerliga diagnostiken.

Tidmätningen visar genomsnitt per bildruta under cirka en sekund: bildintervall, fysik (inklusive dörrrörelser), kamera/vy, kapselkollisioner, rendering och övrigt (interaktion och strålningssimulering). Kapselkollision är en delmätning av spelarens kollisioner och ingår redan i fysik- och kameratiden; antalet anger anrop till den gemensamma kollisionsfunktionen, inte antal trianglar. Rendering (CPU) är tiden för renderingsanropet på CPU-sidan, inte en direkt mätning av GPU:ns arbete. Bildintervallet inkluderar även väntetid och annat webbläsararbete. Tidmätningen och kollisionsräkningen är avstängda när diagnostiken är av.

För bästa prestanda:

- Använd effektiv geometri och rimlig texturupplösning.
- Återanvänd samma importerade modell när flera exemplar behövs.
- Optimera stora GLB-modeller före import.
- Stäng av diagnostiken när den inte behövs.

## Teknik och utveckling

Applikationen är byggd med HTML, CSS, JavaScript och Three.js. Den körs direkt i webbläsaren som ES-moduler och behöver ingen byggprocess för publicering på GitHub Pages. Three.js hämtas från en CDN och applikationen är därför inte avsiktligt byggd för fullständig offlineanvändning.

För lokal utveckling kan repot serveras med en enkel lokal webbserver, exempelvis:

```sh
python -m http.server 8000
```

Öppna därefter `http://localhost:8000` i webbläsaren.

Med Node.js installerat kan du även köra utvecklingsverktygen:

```sh
npm ci
npm test
npm run format:check
npm run format
```

Se **[ARCHITECTURE.md](ARCHITECTURE.md)** för kodstruktur, modulernas ansvar, beroenden och testning.

## Fortsatt utveckling

Projektet utvecklas stegvis med målet att behålla generell användbarhet, enkel hantering och en överblickbar kodbas.

Exempel på möjliga framtida tillämpningar är virtuella utbildningsövningar, uppgifter med interaktiva verktyg och simulerade mätinstrument. Den enkla strålningssimuleringen är ett första exempel; modellen är inte validerad för verkliga mätningar.

Applikationen är fortfarande under utveckling. Den är inte avsedd att ersätta professionella mät-, säkerhets- eller utbildningssystem utan särskild validering.


## Scenbibliotek och portaler

Under **Värld och scen → Scenbibliotek** kan du öppna, döpa om och kopiera sparade
scener. En kopia delar grundmodell och föremålsmodeller med originalet men har egna
placeringar, portalinställningar och miljö. Import av en JSON-scen lägger till en
ny scen. Import av en GLB byter grundmodell i den aktiva egna scenen och behåller
dess föremål. Välj **Ny scen från GLB** för att skapa en separat, omöblerad scen. Äldre
sparade egna världar och demolägen är fortfarande åtkomliga.

### Koppla ihop scener

1. Välj Byggläge och stå på golvet där besökaren ska anlända, riktad mot öppningen.
2. Öppna **Värld och scen → Portaler**, namnge och placera en portal.
   En enkel markering skapas knappt en meter framför spelaren.
3. Gör motsvarande i destinationsscenen. Öppna sedan den första scenen och lägg
   till destinationsportalen i dess anslutningar. Lägg till en omvänd länk om
   du vill kunna resa tillbaka.
4. Sikta på markeringen och tryck E (eller Portal på pekskärm), välj destination
   och tryck Res. Det kan användas som destinationsväljare i en hiss.
5. Ett flyttbart, redan placerat föremål som hålls i handen följer med vid resan.
   Ändringar i båda scenerna sparas tillsammans.

En portal med **Genomsiktlig portal** aktiverad och exakt en destination i samma
scen visar en perspektivförhandsvisning och kan passeras till fots. Funktionen
är experimentell. Den använder högst en extra renderingspassage och en
renderingsyta på högst 640 × 640 pixlar. Förhandsvisningen har ingen rekursion.
Övergången använder en säker ankomstpunkt och kan därför ha ett litet hopp i
kamerapositionen. Portaler mellan separata scener använder destinationsväljaren
och håller endast en komplett scen aktiv. Ingen särskild animerad hisskorg
krävs eller ingår.

Spara/exportera den aktiva scenen som tidigare eller välj **Exportera hela
scenbiblioteket** för en JSON-fil med alla sparade scener och en kopia av varje
refererad modell. Import av ett bibliotek ger nya scen-ID:n och återställer
länkarna mellan de importerade scenerna. Enstaka exporter behåller sina
portalreferenser, men externa destinationer måste finnas lokalt.

Scenbiblioteket lagras i webbläsarens IndexedDB. Exportera regelbundet
säkerhetskopior innan du rensar webbläsardata. Raderade scener kan lämna modeller
i biblioteket, som kan rensas med dess befintliga funktion för oanvända modeller.
