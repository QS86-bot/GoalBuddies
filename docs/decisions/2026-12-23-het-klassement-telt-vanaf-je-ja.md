# Het klassement telt per lid vanaf zijn ja

| | |
|---|---|
| **Status** | Gebouwd 23-12-2026 (QS8-959), migratie 0368. Landt na 0367 (QS8-925) |
| **Besluit** | Quinten, 23-12-2026: MC1 (a), MC2 (a), MC3 (a), MC4 (a), en na de security-review MC5 tot en met MC8, alle vier (a), en akkoord op de afdrukken; doorgegeven door Orchestrator B. Eerder, 22-12-2026 op QS8-929: q8, h1, h9, h10, h13 |
| **Raakt** | `002-domeinregel7-oppervlakken.md` rij 28, 62, 63 en 71 · domeinregel 10 · `2026-09-03-een-klassement-in-elke-groep.md` besluit 46 |

## Wat besloten is

* **MC1 (a):** de punten van een lid tellen vanaf zijn eigen ja, ook als het klassement pas later aangaat. Het klassement uit
  en weer aan zetten kost niemand punten. Wie zijn ja intrekt en later weer geeft, begint opnieuw.
* **MC2 (a):** ook in een nieuwe groep staat alleen wie ja zei erin.
* **MC3 (a):** een groep die vindbaar is of ooit was, kan geen klassement meer hebben. **Dit vervangt het besluit van
  21-11-2026 (besluit 46)** op dit punt. Daar ging het klassement uit bij vindbaar maken en kon een beheerder het daarna apart
  weer aanzetten. Dat laatste kan niet meer, ook niet nadat de groep weer verborgen is.
* **MC4 (a):** wie geen ja gaf, ziet de lijst van wie dat wel deed, en alleen voor zichzelf de zin *"Jij staat er niet in,
  want je deelt dit niet met de groep."*
* **h10 (a), 22-12-2026:** een klassement dat al aanstond, wordt niet teruggezet. Die groep houdt elk lid en alle punten.

Na de security-review koos Quinten vier keer (a). Het zijn alle vier zinnen; het gedrag verandert niet:

* **MC5:** de toestemmingstekst zegt *"Heeft de groep een klassement, dan zien anderen meteen dat je er niet in staat."* De
  tekstversie blijft 1, want deze zin gaat mee in de uitrol waarin 0367 live gaat. **Komt hij later, dan is het versie 2.**
* **MC6:** archiveren en terughalen laat ieders ja vervallen (h14), en daarmee begint ieders stand opnieuw. Dat blijft zo en
  staat nu in allebei de bevestigingen.
* **MC7:** in een groep met de oude regel staat *"Het klassement van deze groep bestond al. Daar sta je in, ook als je nee
  zegt."* bij de vraag en in Instellingen.
* **MC8:** Instellingen zegt dat uit en later weer aan je stand opnieuw laat beginnen.

Drie keuzes bij het bouwen, omdat de zin anders ergens niet klopt (akkoord van Quinten, 23-12-2026):

* In een groep met de oude regel vervangt de zin van MC7 die van MC5: daar sta je er juist wél in.
* In zo'n groep zegt de bevestiging van MC6 alleen dat iedereen opnieuw kiest, want dat klassement loopt door.
* Een teamgroep, een automatisch gevormde groep en een groep die ooit vindbaar was krijgen de zin van MC6 niet: daar kan
  niemand een ja geven.

## Hoe het gebouwd is

1. **Eén bron voor beide klassementen.** `klassement_standen()` beslist wie erin staat en met hoeveel punten;
   `groep_klassement()` en `mijn_klassementen()` lezen hem allebei. De poort blijft in die twee staan. Geen client roept de
   helper aan.
2. **De oude regel is een kolom.** `groups.klassement_vanaf_ja` is waar, behalve voor een groep die bij de migratie een
   klassement had en nog niet met de uitleg van 0367 begon (`not ruim_standaard`). Die blijft oud, ook na uit en weer aan, want het bevestigingsblad belooft dat de punten terugkomen.
3. **Een correctie telt op het moment van de boeking die ze terugdraait.** Zonder dat verlaagt een intrekking na je ja je stand
   voor een week die nooit meetelde. Vindt ze haar boeking in deze groep niet, dan telt ze niet.
4. **MC3 is een CHECK** (`groups_vindbaar_geen_klassement`). `zet_groepsklassement()` weigert met `vindbaar`,
   `zet_groepszichtbaarheid()` slaat de groep over bij het vanzelf aanzetten, en een trigger zet het klassement uit bij de
   overgang naar vindbaar.
5. **Een groep zonder deelnemers heeft geen kaart op Alle klassementen.** Hij telt ook niet mee in `total_groups`: de client
   leest een bladzijde met minder groepen dan gevraagd als de laatste.

## Wat dit prijsgeeft

* **Wie er niet in staat, heeft geen ja gegeven.** Dat volgt uit MC2 en MC4, en is voor groepsgenoten af te leiden zodra het
  klassement aanstaat. `groep_toestemming` zelf blijft eigenaar-only: niet te zien is of iemand nee zei of nog niet antwoordde.
* **De lijst kan per kijker verschillen.** `groep_deelleden()` laat een geblokkeerd paar over en weer weg, en dan schuift ook
  een plek op. Een blokkade is daardoor voor een oplettend lid te vermoeden (rij in `docs/ENGINEER-REVIEW.md`).

## Meting

📏 Productie, 23-12-2026, alleen gelezen: 3 groepen, 2 met een klassement, 0 puntboekingen met een groep, 0 groepen ooit
vindbaar. De backfill raakt daar 2 rijen, de CHECK geen enkele.

📏 Elke grendel is met de hand gebroken en werd rood op de bedoelde toets: het filter op het ja, zijn richting, de oude en de
nieuwe tak, de lege groep in het totaal, de trigger, de beginstand, het kolomrecht, de grant op de helper, het openzetten, de
reden `vindbaar` en de CHECK. Zie `tests/rls/klassement-vanaf-ja.test.ts` en `tests/rls/klassement-zet.test.ts`.
