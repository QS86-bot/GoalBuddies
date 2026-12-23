# Afdrukken van "wie is deze week bezig" op het groepsscherm — QS8-927

Gemaakt op 22-12-2026. Breedte 390 en 1280 px, schaal 1, Chromium, licht en donker, uiterlijk B, Nederlands.

| bestand | wat |
|---|---|
| `deze-week-B-<modus>-<breedte>.png` | De ledenkaart in drie standen onder elkaar |

1. **Drie leden zeiden ja, Cor niet.** Bij Cor staat geen regel, precies als voor dit issue.
2. **Niemand zei ja, of een teamgroep.** De kaart is zoals hij was, ook de hulptekst.
3. **Storing.** Eén regel onder de lijst, en van niemand "nog niet".

## Wat dit is en niet is

De echte `MemberRow`, `Sectie` en teksten met nagemaakte leden, in een tijdelijk harnas (niet gecommit). Niet te zien:
de rest van het groepsscherm. Dat het scherm deze standen echt zo aansluit, toetst `tests/render/groep-deze-week.test.ts`.
