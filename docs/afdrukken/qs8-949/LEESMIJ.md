# Afdrukken QS8-949

De melding als de app niet start: `melding-<licht|donker>-<breedte>-<taal>.png`, op 390 en 1280 breed, in nl en en, met
dubbele pixeldichtheid.

**Wat dit is:** de echte webexport van deze branch in Chromium. De hoofdbundel is op de server weggehaald, en de afdruk
is gemaakt zodra de melding verscheen (na 8 seconden).

**Wat dit niet is:** Safari of een echt toestel. Het lettertype is dat van het systeem en verschilt dus per apparaat.

Opnieuw maken: `npm run build`, en daarna
`STARTMELDING_EXPORT=dist STARTMELDING_AFDRUKKEN=docs/afdrukken/qs8-949 npm run test:browser`.
