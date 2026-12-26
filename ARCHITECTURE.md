# Virtuell karta – kodstruktur

Applikationen körs direkt i webbläsaren som ES-moduler. Three.js laddas via
importkartan i `index.html`. Ingen byggprocess behövs för GitHub Pages.

## Modulernas ansvar

| Modul | Ansvar |
| --- | --- |
| `main.js` | Skapar det gemensamma kontextobjektet `ctx`, initierar moduler i ordning och schemalägger renderingsslingan. |
| `frame.js` | Kör en bildruta: åtta fysiksteg i gångläge, en kamerauppdatering, interaktion och rendering. Valfri tidmätning. |
| `renderer.js` | Scen, kamera, grundljus, renderer och översiktskontroller. |
| `local-lights.js` | Förberett stöd för lokala punkt- och spotljus, metadata, instanstillstånd och resurser. |
| `object-actions.js` | Gemensam E-dispatch för aktiverbara föremål (materialvariant eller ljuskälla). |
| `lighting.js` | Scenens dags-/nattljus, ljusriktning och valbar riktad skuggkarta. |
| `environment.js` | Scenens bakgrund: procedurhimmel, nattlandskap och dagslandskap, lokal 360°-bild, rotation och texturresurser. |
| `world.js` | Läser in GLB-grundvärlden, startposition, tak och statisk kollision. |
| `player.js` | Spelarens kapsel, gång, hopp, hukning, liggande, lutning och kamera. |
| `controls.js` | Tangentbord, muslås, musknappar, pekstyrning och personliga musinställningar i localStorage. |
| `collision.js` | Kollision mot grundvärld, föremål och rörliga dörrar. |
| `collision-shapes.js` | Normaliserar modellers kollisionsval och bygger osynliga boxkolliderare. |
| `doors.js` | Dörrarnas rörelse och kollisionsgeometri samt E-interaktion med dörrar och materialvarianter. |
| `interaction.js` | Samordnar bygg-/besöksläge, siktmål, markeringar, knappar och F-åtgärder. |
| `held-object.js` | Föremålet i handen: hämtning, avbrytning, rotation, materialtillstånd och resurser. |
| `placement.js` | Placeringsförhandsvisning, snäppning mot golv/vägg/tak och kontroll mot spelaren. |
| `object-import.js` | Import av GLB till biblioteket och val av direkt placering. |
| `objects.js` | Placerade instanser och deras kollisionsgeometri. |
| `variants.js` | Delade materialvarianter med separat tillstånd för varje instans. |
| `model-cache.js` | Återanvändning och frigöring av modellresurser. |
| `library.js` | Modellbibliotek, modellegenskaper och rensning av oanvända modeller. |
| `storage.js` | IndexedDB, metadata, modelldata och transaktioner. |
| `scenes.js` | Startinläsning, spara/läsa scen, demo, import/export och byte av grundvärld. |
| `model-properties.js` | Samlad dialog och atomisk lagring av modellegenskaper. |
| `radiation.js` | Fiktiv strålningssignal, användning av dosratsmätaren och temporär displaytextur. |
| `diagnostics.js` | Valfri mätning av renderings- och minnesresurser. |

## Beroenden och tillstånd

De övergripande modulerna registrerar funktioner på `ctx` via `init(ctx)`.
Funktionerna anropas först när alla nödvändiga beroenden har initierats.
Initieringsordningen finns i `main.js`.

`interaction.js` initierar sina tre mindre moduler och skickar endast
de lokala funktioner som behövs:

- `held-object.js` får `info` och hanterar `ctx.pending`.
- `placement.js` får `rayHit` och beräknar `ctx.placement` och spökmodellens position.
- `object-import.js` får `guard` och `hold` och hanterar valet efter import.

`ctx.pending.original` refererar till ett redan placerat föremål som tillfälligt
döljs och saknar kollision under tiden det hålls. Vid avbrytning återställs
det; vid F-placering uppdaterar samordnaren instansen och sparar scenen. I besöksläge skiljer `ctx.pending.placing` mellan bärande och placeringsförhandsvisning; F växlar till placering och nästa F bekräftar, Esc avbryter förhandsvisningen utan att släppa föremålet. Byggläge använder direkt placering.
E använder omgivningen även när `ctx.pending` finns. Vänsterklick med
muslås aktiverar föremålet i handen om det har materialvarianter.

Föremålsmodellens valfria metadatafält `collisionType` (detailed, box, none) styr varje instans eget oktree. Saknat eller okänt värde normaliseras till detailed. Boxen byggs från cachade lokala modellgränser och instansens världstransform, utan renderingsresurser. Ändringar för aktiva instanser förbereds före den gemensamma metadatatransaktionen och tillämpas efter lyckad lagring. Scenimport normaliserar värdet; scenexport inkluderar modellmetadata som tidigare. Grundvärld och dörrar påverkas inte.

Dörrens oktree byggs en gång i referensläget. Vid rörelse transformeras spelarens kapsel till detta koordinatsystem och kollisionssvaret tillbaka till världen. Vid skjuvning från ojämn skalning används den tidigare världstransformerade kollisionsgeometrin. Dörrar och placerade föremål avvisas tidigt med konservativa begränsningslådor; grundvärldens oktree och fysikslingans åtta delsteg är oförändrade.

Modellegenskaperna för simulerade strålkällor och verktyg sparas i modellmetadata. Äldre modeller får neutrala standardvärden. Instrumentets på/av-tillstånd är temporärt när det hålls. Scenformatet (JSON version 1) och IndexedDB bevaras. Förändringar som endast
rör rendering eller interaktion ska normalt inte kräva ändringar av sparade
scener. Nya spelmekaniska system bör få egna moduler i stället för att växa
in i `interaction.js`.

Scenposten har ett valfritt fält `environment` (mode, rotation och eventuellt en inbäddad JPEG-data-URL). Äldre scener får grå bakgrund. JSON-versionen och IndexedDB-schemat är oförändrade. `scenes.js` återställer miljöinställningen vid scenbyte; modulen hanterar `scene.background`, dess rotation och nattens separata stjärnpunkter. Stjärnorna ritas vid bortre djupplanet med begränsad skärmstorlek, och tas bort och frigörs vid miljöbyte. Bakgrundsmodulen ändrar inte grundvärld eller kollision. Den meddelar belysningsmodulen om aktuell bakgrund. Bildimporten validerar bildformat, proportioner och storlek och kräver ingen extern bildtjänst.

Scenposten kan dessutom ha ett valfritt `lighting`-fält (mode, shadows, quality, azimuth, elevation). Äldre scener behåller originalbelysningen och har inga skuggor. `lighting.js` synkroniserar renderer, ljuskällor och en ortografisk skuggkamera anpassad till grundvärldens begränsningslåda. Värld och föremål markerar sina solida meshobjekt för skuggor när de skapas eller uppdateras; genomskinliga material utesluts som skuggkastare. Skuggkartans GPU-resurs frigörs när skuggorna stängs av eller kvalitetsnivån ändras. Skuggkartan använder `shadowMap.autoUpdate = false` och invalidation via `ctx.invalidateShadows()`. Ändrad ljusprojektion, ny värld, tillägg/flytt/borttagning av föremål, materialvarianter, plockning/återplacering, takens synlighet och återställd WebGL-kontext markerar kartan som smutsig. Flera ändringar före nästa rendering samlas till en skuggpassage. Under dörrrörelse begränsas skuggpassagen till högst 10 gånger per sekund; slutläget eller ett blockerat läge uppdateras direkt om kartan är inaktuell. Renderingsslingan använder `ctx.renderFrame()`, som räknar behandlade skugguppdateringar för diagnostiken. Ingen vyförflyttning eller ändrad ljusstyrka kräver i sig en ny skuggkarta. Inga skuggdata bäddas in i JSON.

Förberedelse för lampor (etapp 1): en modell kan ha ett valfritt `light`-fält med typ (point/spot), färg (#RRGGBB), intensitet, räckvidd i meter, lokal position från placeringsmodellens ankare, lokal riktning, spottens halva konvinkel, penumbra och defaultOn. Varje placerat exemplar har ett oberoende valfritt booleskt `lightOn`-fält. Scenformat version 1 och IndexedDB-schemat är oförändrade; äldre modeller är inte ljuskällor. `local-lights.js` normaliserar metadata och skapar en Three.js-ljuskälla (och eventuellt riktmål) när en placerad lampa är på. Runtime-resurser tillhör instansen, inte den cachade grundmodellen, och tas bort vid släckning eller borttagning. Lampan följer sin placeringsnod, men ljuset är inte aktivt medan den bärs; det återkommer vid återplacering. Lokala skuggor används inte och växling påverkar inte solens skuggkarta. En modell med både ljuskälla och materialvarianter växlar i etapp 1 endast ljuset med E; övriga föremål behåller tidigare beteende. Etapp 2: Modellegenskaper konfigurerar metadata och knappen Lägg till testlampa hämtar en liten GLB från worlds. En mesh med namnet lamp_bulb använder en instansspecifik klon av sitt emissiva material medan den lyser; klonen frigörs vid släckning. Begränsning av samtidiga ljus och ljus i handen tillhör senare etapper.

Vid sidstart anropas `startScene` efter modulinitieringen, via samma `guard` som manuella scenåtgärder. Direktlänken till demo har företräde. Vanlig start utan egen sparad värld är inte ett fel. Misslyckad återställning av föremål lämnar ingen aktiv, ofullständig scen som kan sparas över den tidigare.

Väggplacering använder ytans normal (riktad mot besökaren) för automatisk rotation kring Y, med modellens +Z som framsida. Manuell R-rotation är en relativ vinkel för väggföremål. Begränsningslådan beräknas i väggens koordinatsystem för snäppning även på diagonala väggar. Den slutliga absoluta rotationen sparas i det befintliga scenfältet `rotation`.

## Utveckling och tester

Med Node.js installerat, kör från repots rot:

```sh
npm ci
npm test
npm run format
npm run format:check
```

Testerna använder Node.js inbyggda testverktyg, Three.js i samma version
som webbläsaren och ett förenklat DOM-/lagringsgränssnitt. De täcker
bärbarhet, importval, avbrytning, placeringssnäppning, tillstånd för
materialvarianter, E medan man håller ett föremål samt musinställningar och musrörelser. De ersätter inte
manuella webbläsartester av muslås, IndexedDB, grafik eller verkliga GLB-scener.

Prettier är endast ett utvecklingsverktyg. Vid nya releaser måste
versionsparametrarna i HTML och modulimporter uppdateras där filer ändrats,
för att undvika att gamla versioner blandas i webbläsarens cache.


## Scener och portaler

- `scene-library.js`: öppna, kopiera och döpa om scener. Scenbyte frigör
  föremål, basgeometri och kollisionsoktträd före inläsning av destinationen.
  Vid misslyckad inläsning återställs källscenen om dess data går att läsa.
- `scene-library-ui.js`: scenval, kopiering, namngivning och borttagning.
- `scene-files.js`: kompatibel enskild scenexport och biblioteksexport. En
  uppsättning modell-ID:n används för att undvika dubbla binärdata i exporten.
  Import tilldelar nya scen-ID:n och översätter interna portallänkar.
- `portal-data.js` normaliserar scenens portalposter. `portals.js` skapar små
  delade Three.js-markeringar och hanterar redigering och destinationsval.
- `portal-view.js`: valfri enkel genomsiktlig portal inom samma scen med
  transformerad kamera och klippplan. Högst en 640-pixelsyta, ingen rekursion;
  resursen frigörs när ingen förhandsvisning är synlig.
- IndexedDB behöver ingen schemaändring. Nyckeln `activeSceneId` i
  `world` styr återstart. Scen-ID:n och portal-ID:n används tillsammans.
  `commitSceneRecords` skriver scenposterna och aktivt ID atomiskt vid
  scenöverföring av ett bärbart föremål. Grundmodellens dörrlägen sparas vid
  scenbyte och explicit sparning. Kollisionskontroll av ankomst använder en
  stående kapsel, golvkontakt och kontroll av slutna solider.
