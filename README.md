# Fugle-Fanger

Fugle fanger til telefon: tag et billede af en fugl, få dens danske navn, og læg den i din samling.

Appen er en statisk webapp uden byggetrin. Fuglegenkendelsen kører på telefonen, så billederne ikke sendes nogen steder hen. Fanen med kortet henter kortbilleder fra OpenStreetMap, som derfor kan se, hvilket område der vises. Samlingen ligger også kun på telefonen.

## Kør den lokalt

```
python3 -m http.server 8000
```

Åbn http://localhost:8000. På en iPhone skal siden ligge på en https-adresse, for eksempel GitHub Pages. Åbn den i Safari, tryk på Del, og vælg "Føj til hjemmeskærm".

Hæv `APP` i `sw.js`, når appens filer ændres, ellers bliver telefonen ved med at vise den gamle version. Hæv `MODEL`, når noget i `model/` eller `vendor/` ændres.

## Kilder

- `model/fugle.onnx` er [convnext_v2_tiny_eu-common](https://huggingface.co/birder-project/convnext_v2_tiny_eu-common) fra Birder (Apache 2.0), konverteret til ONNX og komprimeret til 8 bit.
- `vendor/` er [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) 1.31.1 (MIT, Copyright (c) Microsoft Corporation).
- `vendor/leaflet/` er [Leaflet](https://leafletjs.com) 1.9.4 (BSD-2). Kortet er fra [OpenStreetMap](https://www.openstreetmap.org/copyright).
- `species.json` har danske navne og antal observationer i Danmark fra [iNaturalist](https://www.inaturalist.org). Tallet `c` er artens plads i modellens svar.
