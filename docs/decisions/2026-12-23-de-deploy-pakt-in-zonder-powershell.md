# De deploy pakt in zonder PowerShell (QS8-1032)

**Datum:** 23-12-2026
**Besluit:** Claude (B167), onder *Beslisbevoegdheid*. Geen grens 1 of 2: er verandert niets aan wat er live komt,
alleen aan hoe het archief gemaakt wordt.

## Aanleiding

`pakIn()` in `scripts/deploy-web.mjs` pakte `dist/` in met `powershell -Command Compress-Archive …`. Dat bestaat
alleen op Windows. 📏 Op 23-12-2026 viel `npm run deploy:droog` in een cloudsessie daarop om met *"Inpakken mislukte:
undefined"*, na een groene build en secret-scan. De webdeploy kon daardoor alleen vanaf Quintens laptop of vanaf de
Windows-runner van `.github/workflows/deploy-web.yml`.

## Besluit

**Eén pad in gewoon Node, op elk platform hetzelfde: `scripts/zip-archief.mjs`.** `node:zlib` levert
`deflateRawSync()` en `crc32()` (Node ≥ 22.2; `engines` eist al ≥ 22.6). De rest is het ZIP-formaat: lokale kop,
data, centrale map, eindrecord. Ongeveer honderd regels, geen dependency.

Afgewogen en niet gekozen:

| Optie | Waarom niet |
|---|---|
| `zip` of `tar` op Linux, PowerShell op Windows | twee paden die elk maar op één platform te toetsen zijn; `zip` staat niet op elke machine (ook niet op Quintens laptop, vandaar ooit PowerShell); `tar` maakt geen zip zonder bsdtar |
| een npm-pakket (`archiver`, `yazl`, `fflate`) | een dependency voor iets wat de standaardbibliotheek kan, in precies het script dat de productiesleutel leest |

## Wat het archief belooft

Wat `Compress-Archive -Path 'dist\*'` beloofde: elk bestand onder `dist/` op zijn pad relatief aan `dist/`, dotfiles
als `.htaccess` inbegrepen, een lege map als eigen ingang, en geen bovenliggende map.

Eén bewust verschil: **het scheidingsteken is altijd `/`.** Windows PowerShell 5.1 schreef `\`, wat de
ZIP-specificatie verbiedt (APPNOTE §4.4.17.1) en wat Hostinger desondanks uitpakte. Een `/` leest elke uitpakker.

Geen ZIP64: boven 65.535 ingangen of 4 GiB werpt het script, in plaats van een stil kapot archief te schrijven.
📏 De bundel telde op 23-12-2026 82 bestanden en een paar MB.

## Hoe het getoetst wordt

`tests/scripts/zip-archief.test.ts` maakt op Linux een `dist/` met de randen (dotfile, verborgen map, lege map, leeg
bestand, spatie en `€` in een naam, een bestand dat deflate niet kleiner maakt) en leest het archief terug met een
eigen lezer die niets uit `zip-archief.mjs` importeert: centrale map, lokale kop, `inflateRawSync()`, CRC. De
verwachting komt uit een eigen `readdirSync(…, { recursive: true })`. Waar `unzip` staat, leest die het archief ook.
De toets op `pakIn()` zelf is de naad met de deploy.

📏 **Met de hand gebroken:** dotfiles overslaan in `ingangenOnder()` maakte vier toetsen rood (volledigheid,
`.htaccess` op het hoogste niveau, `unzip`, en `pakIn()`), en de toetsen op de vorm van de paden bleven terecht
groen. 📏 De eigen lezer vond bovendien vóór `unzip` een echte fout in de eerste versie: een te kort staartstuk van
de centrale ingang.

📏 **Op een echte bundel, 23-12-2026:** `expo export --platform web` met nepwaarden in de scratchpad (geen deploy,
geen upload), plus een `.htaccess`. Het archief van `zipVanMap()` telt 81 bestanden; `unzip -tq` vindt geen fout; de
namen zijn gelijk aan `find dist -type f` en aan een archief van `zip -qr -X` (de vervanger waarmee de deploy van
23-12 live ging); en uitgepakt is het met `diff -r` byte voor byte gelijk aan de bundel. 1,99 MB tegen 1,99 MB.

## Wat niet gemeten is

- **Windows.** Het pad gebruikt geen platformprogramma meer, dus er is geen reden dat het daar anders doet, maar het
  is daar niet gedraaid. De deploy-workflow blijft daarom op `windows-latest` tot de eerste droge run op GitHub; naar
  `ubuntu-latest` gaan is een eigen stap.
- **Hostinger.** Er is niets geüpload. Dat Hostinger een archief met `/` uitpakt is een aanname met een sterke grond
  (het is de vorm uit de specificatie, en de eenmalige `zip -qr -X` van 23-12 ging zo live), geen meting van dit pad.
