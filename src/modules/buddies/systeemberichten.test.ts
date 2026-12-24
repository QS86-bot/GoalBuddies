import { describe, expect, it } from 'vitest';

import { SYSTEEM_GEBEURTENISSEN } from './chat-schemas';
import { GEDEELDE_PRESTATIES, kentGebeurtenis, oudLid, systeemberichtTekst } from './systeemberichten';

/**
 * QS8-107 stap 2.
 *
 * ⚠️ De belangrijkste test hier is de eerste: hij wordt rood zodra er een
 *    gebeurtenis bij komt zonder zin. Zonder die test valt zo'n gebeurtenis
 *    stilletjes terug op `body` — de Nederlandse zin uit de database — en dan is
 *    de reparatie van 0059 op precies dat punt weer ongedaan gemaakt, zonder dat
 *    iemand het merkt.
 */

function invoer(over: Partial<Parameters<typeof systeemberichtTekst>[0]> = {}) {
  return {
    system_event: 'member_joined',
    subject_name: 'Sanne',
    actor_name: null,
    body: 'OPGESLAGEN ZIN',
    aantal: 25,
    // ⚠️ Álle sleutels die een gebeurtenis kan vragen, zodat de eerste test —
    //    "geen enkele bekende gebeurtenis valt terug op de opgeslagen zin" —
    //    blijft toetsen wat hij belooft. Zonder deze zou `season_recap` op zijn
    //    `body` terugvallen en de test groen blijven om de verkeerde reden.
    getallen: { weken: 47, mijlpalen: 12, schakels: 63 } as Readonly<Record<string, number>> | null,
    // ⚠️ Een bekende sleutel, zodat `prestatie_gedeeld` in de eerste test zijn eigen zin haalt
    //    en niet op de zin zonder prestatienaam terugvalt.
    prestatie: 'first_goal' as string | null,
    ...over,
  };
}

describe('elke toegestane gebeurtenis heeft een zin', () => {
  it('kent alle gebeurtenissen uit de allowlist', () => {
    for (const event of SYSTEEM_GEBEURTENISSEN) {
      expect(kentGebeurtenis(event), event).toBe(true);
    }
  });

  it('valt voor geen enkele bekende gebeurtenis terug op de opgeslagen zin', () => {
    // ⚠️ Dit is de test die de reparatie vasthoudt. `body` mag alleen nog gebruikt
    //    worden voor een rij van vóór 0059 of een gebeurtenis die deze app niet
    //    kent — nooit voor iets dat in de allowlist staat.
    for (const event of SYSTEEM_GEBEURTENISSEN) {
      const tekst = systeemberichtTekst(invoer({ system_event: event }));
      expect(tekst, event).not.toBe('OPGESLAGEN ZIN');
      expect(tekst.length, event).toBeGreaterThan(0);
    }
  });

  it('toont nooit de kale catalogussleutel', () => {
    // ⚠️ **Deze test bestond niet en daardoor viel het slot niet.** `t()` valt bij
    //    een onbekende sleutel terug op de sleutel zelf. Dat is een string die
    //    niet leeg is en niet gelijk aan `body`, dus de twee tests hierboven
    //    bleven groen terwijl `chain_milestone` (migratie 0070) in beide catalogi
    //    ontbrak — de groepschat toonde letterlijk
    //    "systeembericht.chain_milestone".
    //
    //    Precies de vorm uit onwrikbare regel 18: de tests toetsten een
    //    eigenschap van de zin ("niet leeg", "niet de terugval") terwijl de
    //    belofte "er ís een vertaling" was. Handmatig gebroken door de sleutel
    //    uit `nl.ts` te halen: dan wordt deze test rood en de andere twee niet.
    for (const event of SYSTEEM_GEBEURTENISSEN) {
      expect(systeemberichtTekst(invoer({ system_event: event })), event).not.toBe(
        `systeembericht.${event}`,
      );
    }
  });

  it('houdt geen enkele parameter onvervuld', () => {
    // Een `{naam}` of `{aantal}` die in de zin blijft staan, is een storing die
    // je in de catalogus niet ziet en op het scherm wel.
    for (const event of SYSTEEM_GEBEURTENISSEN) {
      expect(systeemberichtTekst(invoer({ system_event: event })), event).not.toMatch(/\{\w+\}/);
    }
  });
});

describe('de zinnen zelf', () => {
  it('noemt de persoon bij naam', () => {
    expect(systeemberichtTekst(invoer())).toBe('Sanne doet mee.');
  });

  it('noemt bij een bevestiging beide personen, in de juiste rol', () => {
    // "Tim bevestigde de week van Sanne" — en niet andersom. De omkering is een
    // fout die je in een zin niet ziet en in een test wel.
    const tekst = systeemberichtTekst(
      invoer({ system_event: 'completion_approved', subject_name: 'Sanne', actor_name: 'Tim' }),
    );

    expect(tekst).toBe('Tim bevestigde de week van Sanne.');
  });

  it('noemt nooit een titel, notitie of niveau', () => {
    // ⚠️ Beslisdocument 002 §3. Een systeembericht is een onveranderlijke kopie
    //    die de autorisatie overleeft waaronder hij gemaakt is: ontkoppelen trekt
    //    de toestemming in, maar wist geen chat. Daarom staat er nooit inhoud in.
    //
    //    De invoer bevat bewust geen doeltitel — er ís geen parameter voor, en
    //    dat is de bescherming. Deze test legt vast dat dat zo blijft: komt er
    //    ooit een veld bij, dan moet iemand deze lijst uitbreiden en dus nadenken.
    //    ⚠️ `aantal` is er in QS8-132 als vijfde bij gekomen, en de afweging hoort
    //       hier: het is een groepsbreed getal zonder eenheid van tijd of persoon
    //       (het aantal schakels van De Ketting), dus het valt buiten "titel,
    //       notitie of niveau". Een zesde veld vraagt dezelfde afweging opnieuw.
    //    ⚠️ **`getallen` is dat zesde veld, QS8-79, en de afweging is gemaakt.**
    //       Het draagt de drie cijfers van een seizoensrecap: afgeronde weken,
    //       gehaalde mijlpalen en schakels. Alle drie zijn **groepstotalen** —
    //       dezelfde vorm als `aantal`, alleen met meer dan één getal — en alle
    //       drie zijn ze monotoon: ze gaan alleen omhoog. Er zit geen persoon in,
    //       geen titel, en geen tijdstip dat aan één lid hangt.
    //
    //       Wat er bewust níét in mag: een `user_id`, een naam, een "wie het
    //       meest", of een cijfer dat kán dalen. Een ranglijst is ook een lijst
    //       van wie onderaan staat, en een dalend getal is een gemiste week met
    //       een omweg. Wie hier een zevende veld bij zet, maakt die afweging
    //       opnieuw en schrijft hem hier op.
    //    ⚠️ **`prestatie` is dat zevende veld, QS8-736, en de afweging is gemaakt.**
    //       Het draagt de badgesleutel van een prestatie die iemand **zelf** in deze
    //       groep deelde. Het is een sleutel en geen titel, notitie of niveau; het
    //       bericht bestaat alleen op een uitdrukkelijke handeling van die persoon, dus
    //       het ontbreken ervan zegt niets. Wat er bewust níét in mag: XP, zeldzaamheid,
    //       een datum of de vraag wie een prestatie *niet* heeft gedeeld. Een achtste
    //       veld vraagt dezelfde afweging opnieuw.
    const velden = Object.keys(invoer());
    expect(velden.sort()).toEqual([
      'aantal',
      'actor_name',
      'body',
      'getallen',
      'prestatie',
      'subject_name',
      'system_event',
    ]);
  });

  it('noemt bij een ketting-mijlpaal het aantal en geen persoon', () => {
    const tekst = systeemberichtTekst(
      invoer({ system_event: 'chain_milestone', subject_name: 'Sanne', aantal: 25 }),
    );

    expect(tekst).toBe('De Ketting van deze groep telt 25 schakels.');
    expect(tekst).not.toContain('Sanne');
  });

  it('valt bij een ketting-mijlpaal zonder aantal terug op de opgeslagen zin', () => {
    // Een rij van vóór migratie 0075. Liever de Nederlandse zin uit de database
    // dan "telt {aantal} schakels" in het gesprek.
    const tekst = systeemberichtTekst(invoer({ system_event: 'chain_milestone', aantal: null }));

    expect(tekst).toBe('OPGESLAGEN ZIN');
  });

  it('zegt bij een verschuldigde inzet wat er gebeurd is en oordeelt niet', () => {
    // QS8-84: nuchter, niet vernederend. Dit is de enige benoemde uitzondering op
    // domeinregel 7, en de toon is er een acceptatiecriterium.
    const tekst = systeemberichtTekst(invoer({ system_event: 'commitment_due' }));

    expect(tekst).toContain('zelf heeft vastgelegd');
    expect(tekst).not.toMatch(/!|gefaald|mislukt|helaas|niet gehaald/i);
  });

  it('gaat bij een slapende groep over de groep en niet over een persoon', () => {
    const tekst = systeemberichtTekst(
      invoer({ system_event: 'group_sleeping', subject_name: null }),
    );

    expect(tekst).not.toContain(oudLid());
    expect(tekst).toContain('groep');
  });
});

describe('iemand die er niet meer is', () => {
  it('wordt "Een oud-lid" in plaats van een lege plek', () => {
    // ⚠️ Dit is het gedrag dat `on delete set null` op `subject_id` oplevert
    //    (0059, in de lijn van 0031 en 0033): de rij blijft, de persoon niet.
    //    Een lege naam midden in een zin leest als een storing.
    expect(systeemberichtTekst(invoer({ subject_name: null }))).toBe(`${oudLid()} doet mee.`);
    expect(systeemberichtTekst(invoer({ subject_name: '   ' }))).toBe(`${oudLid()} doet mee.`);
  });

  it('doet hetzelfde met de bevestiger', () => {
    const tekst = systeemberichtTekst(
      invoer({ system_event: 'completion_approved', actor_name: null }),
    );

    expect(tekst).toBe(`${oudLid()} bevestigde de week van Sanne.`);
  });
});

describe('een gebeurtenis die deze app niet kent', () => {
  it('valt terug op de opgeslagen zin', () => {
    // Een server die vooruitloopt op een geïnstalleerde app. Beter een zin in de
    // verkeerde taal dan een lege regel in het gesprek.
    expect(systeemberichtTekst(invoer({ system_event: 'iets_nieuws' }))).toBe('OPGESLAGEN ZIN');
    expect(kentGebeurtenis('iets_nieuws')).toBe(false);
  });

  it('toont niets als er ook geen opgeslagen zin is', () => {
    // Geen "onbekend bericht": dat is ruis in een gesprek.
    expect(systeemberichtTekst(invoer({ system_event: null, body: '' }))).toBe('');
  });
});

describe('een gedeelde prestatie — QS8-736', () => {
  it('noemt de persoon en de prestatie, en verder niets', () => {
    const tekst = systeemberichtTekst(invoer({ system_event: 'prestatie_gedeeld', prestatie: 'streak_4' }));
    expect(tekst).toBe('Sanne deelt een prestatie: Vier weken op rij.');
    // Geen XP, geen zeldzaamheid, geen niveau en geen datum in de zin.
    expect(tekst).not.toMatch(/\bXP\b|niveau|zeldzaam|ongewoon|\d/i);
  });

  it('valt voor een onbekende of ontbrekende sleutel terug op een zin zonder prestatienaam', () => {
    for (const prestatie of [null, 'bestaat_niet']) {
      expect(systeemberichtTekst(invoer({ system_event: 'prestatie_gedeeld', prestatie }))).toBe(
        'Sanne deelt een prestatie.',
      );
    }
  });

  it('toont na een accountverwijdering een oud-lid en niet de opgeslagen zin', () => {
    const tekst = systeemberichtTekst(
      invoer({ system_event: 'prestatie_gedeeld', subject_name: null, prestatie: 'first_goal' }),
    );
    expect(tekst).toBe('Een oud-lid deelt een prestatie: Eerste doel af.');
  });

  it('deelbaar of bewust niet: elke badge staat in precies één lijst (een nieuwe badge is een rode test)', async () => {
    const { BADGES } = await import('../goals/badges');
    // ⚠️ Een nieuwe badge is niet vanzelf deelbaar: hij moet langs de twee vragen van domeinregel 7
    //    en dan hier óf in `GEDEELDE_PRESTATIES` (en in `prestatie_deelbaar()`, migratie 0309) óf hieronder.
    const NIET_DEELBAAR: readonly string[] = [];
    const ingedeeld = [...GEDEELDE_PRESTATIES, ...NIET_DEELBAAR].sort();
    expect(ingedeeld).toEqual([...BADGES].sort());
  });
});

describe('een gearchiveerde organisatie (QS8-880, securityreview M2)', () => {
  // De beheerder die archiveerde is meestal geen lid van het team, en dan geeft `groepschat()` geen naam.
  // "Een oud-lid" zou zeggen dat er iemand vertrok; het moet "een beheerder" zijn.
  it('noemt de beheerder bij naam als die leesbaar is', () => {
    expect(systeemberichtTekst(invoer({ system_event: 'organisatie_gearchiveerd', actor_name: 'Sanne' }))).toContain('Sanne');
  });

  it('valt zonder naam terug op een beheerder en nooit op een oud-lid', () => {
    for (const leeg of [null, '', '  ']) {
      const tekst = systeemberichtTekst(invoer({ system_event: 'organisatie_gearchiveerd', actor_name: leeg }));
      expect(tekst).not.toContain(oudLid());
      expect(tekst).toBe('Een beheerder heeft de organisatie gearchiveerd.');
    }
  });
});

describe('approval_rule_changed (QS8-1048)', () => {
  it('noemt de persoon en de gebeurtenis, geen regel en geen getal', () => {
    const zin = systeemberichtTekst(invoer({ system_event: 'approval_rule_changed', subject_name: 'Sanne' }));
    expect(zin).toContain('Sanne');
    expect(zin).not.toBe('OPGESLAGEN ZIN');
    expect(zin).not.toMatch(/quorum|meerderheid|majority|any|\d/i);
  });
});
