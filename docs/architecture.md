# Virtuell karta – kodstruktur

Vanliga ES-moduler utan byggsteg. `index.html` är gränssnittet och `style.css` innehåller stilarna. `js/main.js` skapar ett gemensamt kontextobjekt (`ctx`), initierar modulerna och driver renderingsloopen. Varje modul exponerar sitt gränssnitt genom `init(ctx)`. Tillstånd och funktioner som delas mellan moduler nås via `ctx`; lokala hjälpfunktioner stannar i modulen.

| Modul | Ansvar |
|---|---|
| renderer | Three.js, kamera, ljus |
| storage | IndexedDB, oförändrad databasversion 2 |
| world | GLB/glTF-inläsning, tak och startposition |
| player | Rörelse och kamera |
| controls | Tangentbord, mus, mobil |
| collision | Spelarkollisioner |
| doors | Rörliga dörrar |
| library | Modellbibliotek och bärbarhet |
| objects | Objektinstanser och kollisioner |
| interaction | Plocka upp, placera, byggläge |
| scenes | Egna världar, demo, import/export |

Databasnamn, stores, modell-ID:n, scennycklar och exportformat har inte ändrats. Demo och egen värld behåller separata scener. Inga nya beroenden.

Återställningspunkt före refaktorisering: `5e9131f3cc2aedf821f7dfa9711e4c34c6403301`.
