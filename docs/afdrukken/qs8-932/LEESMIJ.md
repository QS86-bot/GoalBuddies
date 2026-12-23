# Afdrukken van de applausrij in de groepschat — QS8-932

Gemaakt op 22-12-2026 van tak `quintenstrijdonk/qs8-932-applaus-op-een-voltooiing-een-paar` (de stand van commit `0285d8cb`: `applaus_bij` en de accentrand). Breedte 390 en 1280 px, schaal 2, Chromium, licht en donker, uiterlijk B, Nederlands.

| bestand | scherm |
|---|---|
| `chat-applaus-B-<modus>-<breedte>.png` | Groepschat (`/groep/chat/<id>`) van "Hardloopclub", ingelogd als Sanne |
| `chat-applaus-na-klik-B-licht-390.png` | Hetzelfde, na een klik op "Top" onder de week van Bram |

Samen 5 afdrukken.

## Wat er te zien is

- Een bericht van Bram, daaronder het systeembericht "Noor bevestigde de week van Bram." met de applausrij: drie knoppen met pictogram en tekst, **Applaus** (handjes), **Top** (duim) en **Sterk** (arm). "Applaus" is al gegeven en heeft de accentrand (`variant="accent"`), volle dekking; "Top" en "Sterk" hebben de stille rand.
- Een bericht van Noor, daaronder "Bram bevestigde de week van Sanne." met de regel **"Applaus van Bram en Noor"**: de eigen voltooiing krijgt geen knoppen, alleen wie applaus gaf.
- Na de klik heeft ook "Top" de accentrand (optimistisch aangezet); het verzoek naar `geef_applaus` ging met `p_soort: "top"` en kreeg `{ok: true}`.
- Geen emoji: de pictogrammen zijn vectoren.

## Hoe ze gemaakt zijn

Een echte web-export (`npx expo export --platform web`) met `EXPO_PUBLIC_SUPABASE_URL` op een nepadres en een neppe anon key, lokaal geserveerd, Playwright erop. Een sessie en de uiterlijkvoorkeur (B, licht of donker) staan vooraf in `localStorage`. Elk verzoek naar het nepadres is afgevangen en kreeg nepdata: het profiel van Sanne (`mijn_profiel`), de groep (`groups`), de uiterlijkvoorkeur (`gebruikersvoorkeuren`), vier berichten (`rpc/groepschat`), drie applausrijen (`rpc/applaus_bij`, POST met `p_completion_ids`) en `rpc/geef_applaus`. Het harnas is niet gecommit.

⚠️ Noor schrijft in de nepdata ook een gewoon bericht. Dat is nodig: de namen onder een eigen voltooiing komen uit de afzenders in het gesprek (`sprekersUit`). Een lid dat niet schreef, heet daar "een groepslid".

## Gemeten in dezelfde run

- De knoppen in de werkbalk hadden de toegankelijke namen "Applaus, Gegeven", "Top" en "Sterk"; na de klik "Top, Gegeven". Een gegeven knop heeft `aria-pressed="true"`, is niet uitgeschakeld en heeft dekking 1.
- Randkleur van een gegeven knop: licht `rgb(168, 122, 34)`, donker `rgb(232, 182, 72)`. Van een niet-gegeven knop: licht `rgb(216, 221, 232)`, donker `rgba(255, 255, 255, 0.09)`.
- Eén `applaus_bij`-verzoek per pagina, met beide voltooiingen erin.

## Wat opvalt

- Een gegeven knop is niet meer uitgeschakeld, maar een tweede tik doet niets: `onPress` roept `onGeef` alleen aan voor een soort die nog niet gegeven is. Wie de client omzeilt, krijgt van de database `already`, en dat telt als gelukt. Gelezen in `Applausrij.tsx` en `applaus.ts`, niet gemeten en niet op een afdruk.
- De samenvattingsregel zegt "Bram en Noor" (met `voegNamenSamen`), niet "Bram, Noor".

## Wat niet te zien is

- De foutregels (`applaus.fout_*`, `applaus.niet_beschikbaar`) en een weigering die de knop terugzet.
- Realtime: het harnas vangt de websocket af en geeft geen antwoord.
- Aanraakweergave, hover, en een samengevouwen reeks systeemberichten (die krijgt geen applausrij).
