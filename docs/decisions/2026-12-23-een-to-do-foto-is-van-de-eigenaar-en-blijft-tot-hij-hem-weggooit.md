# Een foto in To-do is van de eigenaar en blijft tot hij hem weggooit (QS8-901)

**Datum:** 23-12-2026. **Besluit van Quinten:** QS8-896 (14-12: foto en plek blijven altijd prive) en MC1 tot en met MC6
op QS8-901 (23-12: overal optie A).

## Wat er geldt

- Een strook kleine foto's onder het invoerveld van De Lijst. Een foto opent een eigen pagina met de spelden en de
  actiepunten eronder. Het blijft een extra: zonder foto staan er alleen knoppen.
- Je prikt een nieuw actiepunt of een open taak die al in de lijst staat. Een taak staat op hoogstens één foto.
- Een afgevinkte speld blijft staan, gedempt en met een vinkje.
- Een foto verwijderen laat de taken staan; alleen de spelden verdwijnen.
- Tien foto's tegelijk, tien uploads per dag.

## Keuzes in de bouw

| Keuze | Waarom |
|---|---|
| De plek staat op `todo_details` | `todo_items` leest de groep zodra de taak gedeeld is, en RLS beperkt geen kolommen |
| Een eigen tabel en een eigen emmer | een foto zonder speld moet vindbaar blijven, en de andere emmers hebben een ander publiek |
| De plek is een fractie van 0 tot 1 | dan klopt hij op elk scherm |
| De foreign key bevat `user_id` | je prikt alleen op je eigen foto, en een vreemd id geeft dezelfde fout als een verzonnen id |
| Geen update op foto of bestand | een andere foto is een nieuwe foto, zoals bij elke emmer sinds 0239 |
| Het nummer is de volgorde van prikken | een speld verzetten verandert zijn nummer niet; weghalen schuift de latere nummers op |

## Bewaren en wissen

**Aanname:** een foto heeft geen einddatum. Hij verdwijnt als de gebruiker hem verwijdert of zijn account opzegt. Een
moodboard dat na dertig dagen weg is, is geen moodboard. Het plafond van tien houdt de opslag klein.

De app wist het bestand meteen. Lukt dat niet, of is het account weg, dan geeft `verlopen_todofotos()` het pad aan de
uurlijkse `rollover`, die het bestand verwijdert. Een bestand zonder rij wacht een dag, zodat een upload die nog bezig is
niet onder je handen verdwijnt. ⚠️ Dit werkt pas als `rollover` opnieuw gedeployd is.

De twee tellers (dagrem en plafond) kijken eerst of de map van de aanroeper is. Een trigger draait voor de policy, en zonder
die toets verklapt de foutcode dat een ander aan zijn grens zit (security-review, met de hand gebroken).

Net als bij de datum en de omschrijving (QS8-906) staat de planner-statistiek op `todo_fotos` en de speldkolommen uit:
met `count=planned` telt Postgres anders andermans rijen mee.

## Wat niet gemeten is

- De camera en de toestemmingsvraag op een echt toestel.
- Een echte upload via de Storage-API: de lokale stack heeft die niet. De policies zijn getoetst op `storage.objects`.
- In de native app wordt een te grote foto geweigerd en niet verkleind; verkleinen vraagt daar een extra dependency.
