# Een mijlpaal wordt per groep één keer gemeld (QS8-986)

**Besluit van Quinten, 23-12-2026** (MC bij Orchestrator B): V1 = a en V2 = a.

## Wat er was

`meld_mijlpaal()` plaatste bij elke overgang naar `done` een bericht. Afvinken,
terugzetten (QS8-919, of via `dropped`) en opnieuw afvinken gaf de groep hetzelfde
bericht twee keer.

## Wat er nu is (migratie 0367)

- **De eenheid is (mijlpaal, groep).** Geen groep ziet het twee keer. Een groep die
  het nooit zag, omdat het doel pas later gekoppeld is, ziet het bij opnieuw
  afvinken nog één keer.
- **Wat bij de uitrol al op `done` staat, geldt voor de nu gekoppelde groepen als
  gemeld.** Ook als daar nooit een bericht van was: één bericht te weinig, nooit
  een herhaling.
- **De database onthoudt het**, in `milestone_announcements` met de primaire sleutel
  op (mijlpaal, groep). Geen client leest, schrijft of wist daar.

## Waarom zo

- Geen kolom op `milestones`: die rij schrijft de eigenaar zelf.
- Geen mijlpaal-id in `chat_messages.payload`: een groepslid leest de payload en zou
  er berichten en mijlpalen mee aan elkaar kunnen knopen.
- `meld_mijlpaal()` gaat niet meer via `plaats_systeembericht_in_doelgroepen()`,
  omdat de groepen gefilterd worden. De uitzondering voor een teamaandeel (0321)
  staat daarom ook in deze functie; `aandeel-dicht.test.ts` wordt rood zonder haar.

## Wat dit niet belooft

- De tabel zegt "hier is niet nóg een bericht nodig", niet "het bericht staat er".
  `plaats_systeembericht()` slikt zijn eigen fouten; mislukt het plaatsen, dan komt
  er ook later geen bericht.
- Een mijlpaal verwijderen en een nieuwe aanmaken is een andere mijlpaal, en die
  geeft een eigen bericht.
- De vulstap kent alleen wat bij de uitrol op `done` staat en gekoppeld is. Een
  mijlpaal die eerder gemeld is en dan teruggezet of ontkoppeld is, kan in die
  groep nog één keer gemeld worden. Achteraf is dat niet te zien: een
  chatbericht draagt geen mijlpaal-id.
