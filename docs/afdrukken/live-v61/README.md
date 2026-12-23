# Live afdrukken na uitrol v6.1 (alleen gelezen)

Gemaakt op 23-12-2026 op goalbuddies.q-projects.tech, bouw `0b4cf2d631299242`, Chromium, 390 breed, deviceScaleFactor 2.
Niet ingelogd. Alle verzoeken naar Supabase en Sentry zijn in de browser afgevangen, dus er is niets geschreven.

- `qs8-937-*`: /proefplan, leeg en ingevuld.
- `qs8-949-*`: de startmelding, met de hoofdbundel in de browser geblokkeerd.
- `qs8-964-*-nagebootst`: de uitnodigingspagina met een **nagebootst** antwoord van `invite_preview`; geen echte groep.

**Code live:** een nabouw van `bc106ddc` met dezelfde publieke instellingen heeft 1538 van 1538 app-modules gelijk
aan de live bundel (vergeleken zonder module-id's en afhankelijkhedenlijst). Alleen de polyfill-aanhef verschilt.

**Bevinding (QS8-916):** de service worker installeert niet. 23 van de 78 schilbestanden (alle op één na van de 24 PNG's)
komen van de Hostinger-CDN (`server: hcdn`) met andere bytes dan `sw-lijst.json` noemt, bijvoorbeeld
`/badge-72.png`: 517 bytes in de bouw en de lijst, 1104 bytes live. `install` wordt geweigerd en de cache gewist.
