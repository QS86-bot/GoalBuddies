# Een por belt hooguit één keer en zegt niet wie

**Datum:** 23-12-2026 · **Issue:** QS8-976 · **Migratie:** 0370, gestapeld op 0367, 0368 en 0369

## Besluiten van Quinten (23-12-2026, op QS8-976)

1. Titel "Een porretje", tekst "Een groepsgenoot denkt aan je." Geen naam, geen groepsnaam. Tikken opent het startscherm.
2. De schakelaar heet "Melding bij een por", staat bij de meldingsoorten en is standaard uit. Zolang `porpush_aan()`
   `false` geeft, is hij niet te zien.
3. Bij "Samenvatting" is hij grijs, met "Werkt alleen bij Direct." De keuze blijft bewaard.
4. De melding gaat mee met de bestaande uurjob. Geen nieuwe verzendroute.
5. Hooguit één por-melding per dag, ook bij meer porren.
6. Na de stille uren komt hij alsnog, maar alleen als de por nog niet gezien is en jonger is dan 24 uur.

De vlag blijft uit. Aanzetten is een eigen migratie, na een eigen besluit.

## Keuzes in de bouw

| Keuze | Wat | Waarom |
|---|---|---|
| Wie beslist | `porpush_voor()` in de database, ja of nee | De job weet niet wie porde, dus hij kan het ook niet versturen |
| Grens in de database | Een trigger op `notifications_sent` vraagt dezelfde functie | Een vergeten controle in de job stuurt dan niets |
| Dezelfde por, volgende dag | Telt niet meer mee: alleen een por van na de vorige melding | Een por van gisteravond is de volgende ochtend nog geen 24 uur oud, en zou anders twee keer bellen |
| Welke porren | Dezelfde poorten als `mijn_porren()` | Anders belt een por die je in de app niet ziet, na een blokkade of een ingetrokken ja |
| Gedempte groep | Belt niet; de kaart in de app blijft | De app belooft: "Dempen zet de meldingen van deze groep uit" |
| Telling van de job | De por telt niet mee in `verstuurd` of `onderdrukt` | Dat antwoord staat bij de reserverun in een openbaar log; de gever zou eruit kunnen lezen dat je de melding aan hebt (security-review) |
| Verlopen | Zes uur bij Expo, zoals al bij web push | Een toestel dat twee dagen uit stond, belt niet alsnog over een oude por |
| Vlag lezen mislukt | Schakelaar verborgen, fout gemeld | Een schakelaar die niets doet, is een belofte die niet geldt |

## Aannames

- **De gedempte groep** en **de Engelse teksten** ("A nudge", "A group member is thinking of you.", "Notify me about
  nudges", "Only works with Right away.") stonden niet in het besluit en zijn voorgelegd aan Quinten.
- Bezorging op een echt toestel is niet gemeten: de vlag staat uit en er is hier geen toestel.

## Besluiten op het plan

Quinten, 23-12-2026: een gedempte groep geeft geen pushmelding, alleen de kaart (MC1). De Engelse teksten zijn "A nudge",
"A group member is thinking of you.", "Notify me about nudges" en "Only works with Direct." (MC2). ⚠️ De knop waar die laatste
zin naar verwijst heet in het Engels "Right away". Het plan noemde dat niet; of de zin of de knop mee moet, is een open vraag.
Zolang de vlag uit staat, ziet niemand hem.

## Restsignaal

"Eén per dag" is per kalenderdag van de ontvanger. Twee porren rond middernacht kunnen dus twee meldingen vlak na elkaar
geven, en zonder stille uren ook 's nachts. Dat volgt de letter van besluit 5.

Wie de melding uitzet, valt niet op: de gever ziet nergens of er een melding uitging. Een omstander die je vergrendelde
scherm leest, ziet dat iemand uit een groep aan je denkt, en niet wie.
