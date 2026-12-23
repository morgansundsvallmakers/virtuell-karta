# Alhambra – Nasridpalatsen, v1

Inofficiell, förenklad digital rekonstruktion för Virtuell karta. Detta är inte en
uppmätning eller en exakt kulturhistorisk modell. Den utgår från en referensplan
med skalstock (30 m per cirka 265 bildpunkter), manuellt uppskattade konturer
och fotografier av de tre gårdarna. Inga fotografier eller skannade planritningar
ingår i den publicerade modellen. Alla former och färger är egenproducerade.

- Gyllene gården (A), Myrtenträdgården (B) och Lejongården (C).
- Y upp, en enhet = en meter, +Z söder. Start vid södra änden av Myrtenträdgården.
- Väggar, passager, golv, tak, öppna valvbågar, pelare, vatten och häckar.
- Tak markeras för översiktsläget. Vatten är statiska färgytor, inte en simulering.
- Höjder, vissa öppningar, förbindelser och sidoutrymmen är uppskattade.
  Lejonen är stiliserade platshållare; ornament, takform och trappor återstår.

Regenerera modellen från rotmappen:

```sh
node worlds/build-alhambra.mjs > worlds/alhambra-v1.gltf
```

Varje version ska ha ett nytt modell-ID och ny fil så att webbläsarens gamla
modellcache inte återanvänds. Scen-ID `demo-alhambra` är separat från makerspace
och privata importer.
