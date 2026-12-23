# De eigenaar hoort dat zijn week niet vanzelf goedkomt (QS8-1053)

**Besluit van Quinten, 23-12-2026, via de MC bij Orchestrator B:** tekst A, in een eigen issue, met de knop "Naar het doel".
De afdrukken van de drie voorstellen staan in `docs/afdrukken/qs8-1027/`.

> Door een wijziging in je groep kan deze week niet meer genoeg goedkeuringen krijgen. Hij wordt daarom niet vanzelf
> goedgekeurd. Vraag een nieuwe buddy erbij of laat de groep minder goedkeuringen vragen.

## 1. Waarom

QS8-1027 (0419) zet de stempel zodra een handeling van de eigenaar de bevroren drempel van een open week onbereikbaar maakt.
Pad 3 keurt zo'n week dan niet meer vanzelf goed. Op Vandaag bleef zo'n week staan onder "Wacht nog op je buddy", met "1 van
de 2 bevestigd", en er stond nergens dat wachten niets meer oplevert.

## 2. Wat er gebouwd is

- **0420, `mijn_weken_zonder_termijn(uuid[])`.** Dit is een security definer. Hij geeft alleen ids terug, alleen van de
  aanroeper, en alleen voor open weken die aan twee voorwaarden voldoen:
  - de stempel valt in het venster van die week. Dat is dezelfde toets als de eerste helft van `beurt_bij_eigenaar` in
    `vastgelopen_goedkeuringen()`;
  - de drempel is nu nergens te halen (`drempel_haalbaar()`, 0419).

  Daarna volgen `revoke … from public, anon, authenticated` en `grant … to authenticated`. Meer dan honderd ids geeft een fout
  in plaats van een stille afkapping.
- **De stempel blijft voor geen client leesbaar (0236).** Die rij is groepsleesbaar, en daar is de stempel een
  tegenslag-signaal over een ander. De eigenaar leert alleen dat zijn eigen handeling de week vastzette, en dat weet hij al.
- **Vandaag:** onder een wachtende week staat hoogstens één regel. Is er helemaal niemand meer die kan goedkeuren, dan staat
  de regel van QS8-1017 er. Die noemt de weg die dan echt helpt: het doel weer delen. Anders staat tekst A er, als de week
  vastzit. De keuze staat in `regelOnderWeek()`. De knop "Naar het doel" is dezelfde als bij QS8-1017.

## 3. Aannames

- **Alleen in het blok "Wacht nog op je buddy", niet in de lijst van de lopende week.** Dat volgt de opdracht ("naast het blok
  van QS8-1017"). Pad 3 keurt pas zeven dagen na het indienen goed, dus wie het mist in de lopende week, ziet het daarna in
  het blok. Een week van de lopende cyclus met een stempel krijgt nu nog geen regel.
- **Tekst A verdwijnt zodra de week weer te halen is.** Treedt er een nieuwe buddy toe, of verlaagt de groep de regel, dan
  liegt de tekst niet langer dan één keer laden.
- **`database.types.ts` is met de hand aangevuld**, in de vorm van de generator, zoals QS8-938 deed. Na de uitrol draai je
  `npm run types:db`.

## 4. Ijking

Elke grendel is apart met de hand gebroken. Telkens werd precies de bedoelde test rood:

| Mutatie | Rood |
|---|---|
| Z1: geen eigenaartoets | een groepsgenoot en een vreemde krijgen niets |
| Z2: geen drempeltoets | must-allow: een nieuwe buddy maakt de week weer te halen |
| Z3: geen stempeltoets | must-allow: zelf vertrekken (pad 3) geeft geen tekst |
| Z4: geen plafond | meer dan honderd weekdoelen geeft een fout |
| Z5: anon mag uitvoeren | anon krijgt een fout |
| UI: volgorde van de twee regels omgedraaid | de unittest en de render-test "QS8-1017 gaat voor" |

## 5. Landen

Deze tak bevat de tak van QS8-1027, want hij heeft `drempel_haalbaar()` uit 0419 nodig. Hij landt na #1064, en 0420 is een
voorlopig nummer.
