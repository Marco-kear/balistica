# Balistica 155

Simulatore di artiglieria per smartphone: campagna in 25 missioni, battaglie contro l'IA, poligono di tiro, contraerea comandabile, negozio e mappe in sette climi.

## Giocare e installare

- **iPhone, iPad e computer:** https://marco-kear.github.io/balistica/
  Su iPhone aprilo in Safari, tocca *Condividi* e poi *Aggiungi alla schermata Home*: si apre a schermo intero e funziona anche offline.
- **Android:** https://marco-kear.github.io/balistica/android/ (download diretto dell'APK).

## Struttura

| Cartella | Contenuto |
|---|---|
| `src/` | sorgenti del gioco (HTML, CSS e moduli JavaScript con three.js) |
| `build.py` | unisce i sorgenti in `index.html` |
| `pwa/` | crea la versione web installabile (manifest, icone, service worker) |
| `android/` | contenitore Android (WebView a schermo intero) e script per l'APK firmato |
| `docs/` | sito pubblicato da GitHub Pages |

## Aggiornare il sito

```bash
python3 build.py                                   # index.html
(cd android && ./build_apk.sh <three@0.160.0> <chiave.p12> <password>)
python3 pwa/make_pwa.py <three@0.160.0>            # versione web installabile
pwa/assemble_site.sh && rm -rf docs && cp -r pwa/build/deploy docs
```

La chiave di firma dell'APK non è nel repository: serve la stessa chiave per pubblicare aggiornamenti installabili sopra la versione precedente.
