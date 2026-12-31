# QS8-25: de Google-knop op het aanmeld- en registratiescherm, voor en na

Gemaakt op 30-12-2026 van twee lokale web-exports van deze tak, in Chromium, 390 breed,
schaal 2, Nederlands, uitgelogd. Het uiterlijk is gekozen met de lokale kopie van de keuze
(`goalbuddies.uiterlijk` in localStorage).

| Bestand | Build |
|---|---|
| `voor-<aanmelden\|registreren>-<B\|C-baai>-<donker\|licht>.png` | zonder `EXPO_PUBLIC_OAUTH_GOOGLE`: zoals de site nu live staat |
| `na-<aanmelden\|registreren>-<B\|C-baai>-<donker\|licht>.png` | met `EXPO_PUBLIC_OAUTH_GOOGLE=aan`, zoals `deploy-web.yml` hem op deze tak zet |

Samen 16 afdrukken. Gemeten met `innerText` per afdruk: in alle acht "voor" staat geen
"Google" en geen "Apple"; in alle acht "na" staat "Google" en geen "Apple".

**Wat je in "na" ziet:** het blok "Of gebruik een bestaand account" met één tekstknop
"Google", onder "Kom je via je werk?". Er is geen merklogo: het brandingpakket van Google
(besluit V8) is er nog niet.

**Wat dit niet is:** de knop is niet aangeklikt. De provider staat nog uit
(`auth.identities` kent op 30-12 alleen `email`), dus de stroom naar Google en terug is
niet gemeten. iOS en Android zijn niet gemeten; daar toont het scherm met provider een zin
dat OAuth alleen in de browser werkt (QS8-197).

⚠️ **Bouw de tweede export met `--clear`.** Zonder die vlag hergebruikte Metro de eerste
bundel en stond er `oauthGoogle:""` in, ook met de vlag op `aan` (gemeten bij het maken
van deze afdrukken). De deploy bouwt altijd met `--clear` (QS8-837).
