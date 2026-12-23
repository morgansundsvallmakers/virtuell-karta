# Alhambra – Nasridpalatsen, v5

Inofficiell, förenklad digital rekonstruktion för Virtuell karta. Detta är inte en
uppmätning eller en exakt kulturhistorisk modell. Den utgår från en referensplan
med skalstock (30 m per cirka 265 bildpunkter), manuellt uppskattade konturer
och fotografier av de tre gårdarna. Inga fotografier eller skannade planritningar
ingår i den publicerade modellen. Alla former och färger är egenproducerade.

- Gyllene gården (A), Myrtenträdgården (B) och Lejongården (C).
- Y upp, en enhet = en meter, +Z söder. Start vid södra änden av Myrtenträdgården.
- Väggar, passager, golv, tak, öppna valvbågar, pelare, vatten och häckar.
- V5: egna återanvändbara profilerade pelarfötter och lobade kapitäl, valvkanter på båda sidor av valven, inramade reliefpaneler och en matchande normaltextur för reliefornament. Tornet har en varierad, skiktad jordmurstextur. Långsidornas takfot skjuter ut över muren för att undvika sammanfallande ytor. Planlösning och huvudmått från v4 behålls. Ingen spegling eller förändrad ljussättning.
- V4: gårdens valvlinjer är cirka 36,6 × 23,1 m, bassäng 34,7 × 7,15 m. Comarestornet har nu ungefär sin dokumenterade ytterstorlek (16,75 × 19,15 m, 22,60 m över salens golv inklusive tinnar), med förbehåll för nivåskillnad mellan sal och gård. Norra och södra fasaderna, sidotornen, smalare pelare och höga mittvalv, de vita långsidorna med fönster, Gyllene gårdens tvåportalsfasad och Lejongårdens grupperade pelare och pyramidtak har förenklats från fotoreferenser. Fönster ovan mark är fortfarande mörka modellerade fält, ej genomgående öppningar. De tolv lejonen har fått lågpolygonkroppar, ben och huvuden (stiliserade, inte skannade). Ljussättning och vattenspegling är oförändrade.
- V3: tornets front och tak har slutits; enkla tinnar, stiliserade fönsterfält, större mittvalv och egenproducerade sömlösa texturer för sten, marmor, kakel, häck, puts, valv, tak och vatten. Kakelbanden ingår i murarnas geometri för att undvika z-fighting. Vattnet är fortfarande statiskt, utan verklig spegling.
- V2 har en neutral markyta som sträcker sig tolv meter runt palatsets kända
  planutbredning, fyra centimeter under golven. Omgivningarna är inte historiskt
  rekonstruerade. Besökaren kan gå ut genom befintliga öppningar och runt byggnaden.
- Tak markeras för översiktsläget. Vatten är statiska färgytor, inte en simulering.
- Höjder, vissa öppningar, förbindelser och sidoutrymmen är uppskattade.
  Lejonen är fortfarande stiliserade; ornament, takform och trappor återstår.

Regenerera modellen från rotmappen:

```sh
node worlds/build-alhambra.mjs > worlds/alhambra-v5.gltf
node worlds/build-alhambra.mjs --v4 > worlds/alhambra-v4.gltf
node worlds/build-alhambra.mjs --v3 > worlds/alhambra-v3.gltf
node worlds/build-alhambra.mjs --v2 > worlds/alhambra-v2.gltf
node worlds/build-alhambra.mjs --v1 > worlds/alhambra-v1.gltf
```

Varje version ska ha ett nytt modell-ID och ny fil så att webbläsarens gamla
modellcache inte återanvänds. Scen-ID `demo-alhambra` är separat från makerspace
och privata importer.

## Måttreferenser för v4

- [Patio de los Arrayanes – Patronato de la Alhambra](https://www.alhambra-patronato.es/patio-de-los-arrayanes)
- [El Patio de Comares – Ministerio de Cultura](https://www.cultura.gob.es/dam/jcr%3A6e94ba03-e08b-4b73-b6c8-31cb0dbe442c/el-patio-de-comares.pdf), gårds- och bassängmått samt fasader.
- [Historical and architectural study for the numerical modeling of heritage buildings: the Tower of Comares](https://informesdelaconstruccion.revistas.csic.es/index.php/informesdelaconstruccion/article/download/6119/7573?inline=1), mått på tornet.
- [Cervilla, La falsa columna y el reducido intercolumnio del Patio de los Leones](https://www.coam.org/media/Default%20Files/fundacion/tesis-recientes/tesis-recientes/1/tesis-recientes-arquitectura-alejandro-cervilla.pdf), gårdens ungefärliga planmått.
