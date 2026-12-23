# Een verwijderd account telt niet meer mee

**Datum:** 23-12-2026
**Issue:** QS8-988 (vondst B bij QS8-973)
**Besluit:** Quinten, 22-12 en 23-12-2026, via meerkeuzevragen bij Orchestrator B: twee keer optie A.
**Migratie:** `supabase/migrations/0407_een_verwijderd_account_laat_geen_dagteller_achter.sql` (nummer voorlopig)

## Het besluit

1. Wie zijn account verwijdert, neemt alle dagtellers met zijn id meteen mee. Een token van een verwijderd account wordt
   geweigerd bij alles wat een dagteller begrenst. Tellers van een groep of organisatie blijven staan.
2. De bestaande wezen gaan eenmalig weg, ook als het er meer dan 43 zijn. Dat is onomkeerbaar.

Niet gekozen: wissen zonder die weigering, en tellers een dag bewaren tot een geplande taak ze wist.

## De meting

Een dagteller draagt ook een limiet (onwrikbare regel 5). De vraag was of wissen iemand een limiet laat omzeilen.

**Via een nieuw account: nee.** Dat krijgt een nieuw id, en had dus altijd al een verse limiet.

**Via het token van het oude account: ja.** Dat blijft werken tot het verloopt. 📏 Lokale stack, zoeklimiet 200 per dag,
200 keer gezocht en daarna het account verwijderd:

| Vorm | Extra zoekopdrachten | Na nog een keer verwijderen |
|---|---|---|
| Vandaag (teller blijft staan) | 0 | 0 |
| Wissen in `verwijder_mijn_account()` | 200 | weer 200, telkens |
| Wissen in een trigger op `profiles` | 200 | 0 |
| Die trigger plus de weigering in `tel_dagteller()` | 0 | 0 |

📏 Zo'n token kon vandaag ook al zoeken, een organisatiecode proberen en een avatarbestand uploaden, en maakte daarbij
steeds een nieuwe wees. Alleen wissen had de tabel dus niet schoon gehouden.

## Waarom zo

- **Een trigger en geen regel in `verwijder_mijn_account()`.** Zie de tabel. Bovendien dekt hij een verwijdering via het
  dashboard, en raakt hij de functie niet die QS8-963 ook verandert.
- **De weigering in `tel_dagteller()`**, want daar komt elke dagteller langs. Ze kijkt naar de persoon in de sleutel en
  niet naar wie ingelogd is. De eerste versie keek naar de sessie; de security-reviewer vond dat een upload die Storage
  pas na de verwijdering afrondt, zonder gebruiker binnenkomt. 📏 Nagemeten: tien avatars door, en weer een teller. Dat
  Storage zo afrondt is kennis van dat product en hier niet te meten.
- **De sleutel is exact `<uid>` of `<iets>/<uid>`.** Een map als `map-<uuid>` is geen persoon; een bestaande test ving dat.
- **`for key share` op het profiel.** Loopt een aanroep op het moment van verwijderen, dan wacht de een op de ander.
  Zonder die lock bleef in de test een teller achter.

## IJKING

Test: `tests/rls/dagteller-na-accountverwijdering.test.ts`. 📏 Met de hand gebroken op 23-12-2026, één mutatie per keer,
daarna hersteld (groen):

| Mutatie | Rood |
|---|---|
| De trigger wist niets | 5 |
| Alleen de vorm `<uid>`, niet `<groep>/<uid>` | 4 |
| De weigering weg | 2 |
| `for key share` weg | 1, de race |
| De weigering op de sessie in plaats van de sleutel | 1, de late afronding |
| De weigering ook voor groep en organisatie | 1 |
| De sleutel op de laatste 36 tekens gelezen | 1, in `tests/rls/avatarbucket.test.ts` |
| Eenmalige opruiming op de laatste 36 tekens | 1 |
| Eenmalige opruiming zonder toets op het account | 1 |
| Wissen in de functie in plaats van de trigger | 2 |

Twintig bestaande toetsen uploadden onder een verzonnen account en werden terecht rood. Die fixtures maken nu een account.

## Wat dit niet dekt

- Een token van een verwijderd account blijft geldig. Wat geen dagteller gebruikt, wordt hier niet geweigerd.
- `tel_dagteller()` weigert ook elke latere aanroeper met zo'n token. QS8-975 (PR #971) laat `invite_preview()` er langs
  tellen: dan krijgt zo iemand op een uitnodigingslink een fout in plaats van de kaart.
