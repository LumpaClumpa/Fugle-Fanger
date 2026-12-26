# Fugle Fanger

Tag et billede af en fugl, få dens danske navn, og læg den i din samling.

**Prøv appen: https://lumpaclumpa.github.io/Fugle-Fanger/**

<img src="docs/aabning.png" width="260" alt="Appens åbning med røde dagliljer og blå forglemmigejer langs kanten: en hånd tager et billede af en rødhals med en telefon">

## Det kan appen

- **Kend fuglen.** Tag et billede eller vælg et fra Fotos, og zoom ind på fuglen. Er appen i tvivl, viser den tre bud, og du kan altid selv søge efter arten.
- **Kun fugle.** Viser billedet et menneske, siger appen, at det ikke er en fugl.
- **Saml.** Hver art får sin plads i samlingen med billede og dato. Fanen **Alle fugle** viser alle 436 arter, både fangede og manglende, og kan sorteres efter navn, senest fanget og sjældenhed.
- **Få point.** Sjældne fugle giver flere point. Du stiger i niveau og kan låse op for 12 mærker.
- **Se kortet.** Kortet viser, hvor du fangede fuglene, og du kan vælge én art ad gangen.
- **Gem en kopi.** Samlingen kan gemmes som en fil og hentes ind igen.

## Læg den på en iPhone

1. Åbn [appen](https://lumpaclumpa.github.io/Fugle-Fanger/) i Safari.
2. Tryk på Del, og vælg **Føj til hjemmeskærm**.
3. Åbn appen fra ikonet. Første gang henter den ca. 55 MB, så brug wi-fi.
4. Tryk **Slå placering til** og derefter **Tillad**, så kommer nye billeder selv på kortet.

Derefter virker genkendelsen og samlingen også uden internet. Selve kortet kræver internet.

## Hvor god er genkendelsen?

I en test med 395 billeder af de 50 mest almindelige fugle i Danmark var første bud rigtigt på 87 % af billederne, og den rigtige fugl var blandt de tre bedste bud på 92 %. Når appen var mindst 80 % sikker, havde den ret 98 % af gangene. Små, fjerne og slørede fugle er sværest.

I en anden test blev 96 % af 300 billeder af mennesker afvist, og 1 % af 383 fuglebilleder blev afvist ved en fejl. Så kan man trykke **Jo, der er en fugl**.

## Privatliv

Genkendelsen kører på telefonen. Billeder, samling og placeringer bliver på den og sendes ikke til nogen. Sletter du appen, forsvinder samlingen, så gem en kopi en gang imellem. Kortet hentes fra OpenStreetMap, som kan se, hvilket område der vises.

## For udviklere

Appen er ren HTML, CSS og JavaScript uden byggetrin.

```
python3 -m http.server 8000
```

Åbn derefter http://localhost:8000. Alt på `main` lægges automatisk på GitHub Pages.

| Fil | Indhold |
| --- | --- |
| `app.js` | Skærmene og det, der binder appen sammen |
| `recognizer.js`, `ranking.js` | Kører modellen og omsætter svaret til danske fugle |
| `cropper.js` | Zoom og flytning af billedet |
| `game.js` | Sjældenhed, point, niveauer og mærker |
| `map.js`, `place.js` | Kortet og billedernes placering |
| `store.js` | Samlingen på telefonen og sikkerhedskopien |
| `intro.js` | Åbningsanimationen |
| `scene.js` | Rødhalsen og himlen øverst i samlingen, som følger klokken og årstiden |
| `flowers/` | Dagliljerne og forglemmigejerne langs kanten. De er tegnet af `tools/flowers.html` |
| `sw.js` | Gemmer appen på telefonen, så den virker uden internet |
| `species.json` | Danske og latinske navne, antal observationer (`n`) og artens plads i modellens svar (`c`) |

Hæv `APP` i `sw.js`, når appens filer ændres, ellers bliver telefonen ved med at vise den gamle version. Hæv `MODEL`, når noget i `model/` eller `vendor/` ændres. En ny version vises, anden gang appen åbnes.

## Kilder

- `model/fugle.onnx` er [convnext_v2_tiny_eu-common](https://huggingface.co/birder-project/convnext_v2_tiny_eu-common) fra Birder (Apache 2.0), konverteret til ONNX og komprimeret til 8 bit.
- `model/menneske.onnx` er [YOLOX-Nano](https://github.com/Megvii-BaseDetection/YOLOX) fra Megvii (Apache 2.0) og finder mennesker på billedet.
- `fonts/italiana.woff2` er [Italiana](https://fonts.google.com/specimen/Italiana) af Santiago Orozco (SIL Open Font License).
- `vendor/` indeholder [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) 1.31.1 (MIT, Copyright (c) Microsoft Corporation) og [Leaflet](https://leafletjs.com) 1.9.4 (BSD-2).
- Kortet er fra [OpenStreetMap](https://www.openstreetmap.org/copyright).
- Danske navne og antal observationer er fra [iNaturalist](https://www.inaturalist.org).
