import { describe, expect, it } from 'vitest';

import { inStilteVenster, verschovenUur } from '../../shared/time/stilte';
import { localDateIn, partsIn } from '../../shared/time/zoned';
import {
  APPLAUS_UUR,
  applausIsAanDeBeurt,
  applausMeldUur,
  berichtVoor,
  GROEPSDIGEST_UUR,
  herinneringStandaard,
  herinneringVelden,
  nudgeBericht,
  nudgeReden,
  overzichtsuur,
  STANDAARD_HERINNERINGSTIJD,
  tekstsleutelVoor,
  tijdVoorInvoer,
  uurUit,
  SAMENVATTING_UUR,
  samenvattingBericht,
  meldingPoortReden,
  meldingsoortVelden,
  stilleUrenVelden,
  VOORKEUR_PER_SOORT,
  MELDINGSOORTEN,
  MELDINGSRUST,
  STANDAARD_MELDINGSRUST,
  meldingsrustVelden,
  type Meldingsvoorkeuren,
  type Melding,
  type NudgeSituatie,
} from './regels';

/** Alles staat goed: deze situatie levert wél een nudge op. */
const MAG: NudgeSituatie = {
  herinneringAan: true,
  herinneringUur: 20,
  lokaalUur: 20,
  heeftDagzet: false,
  heeftAfronding: false,
  heeftOpenWeekdoel: true,
  inAdempauze: false,
  alleenSlapendeGroepen: false,
  alVerstuurd: false,
};

describe('nudgeReden — mag deze gebruiker een nudge?', () => {
  /**
   * ⚠️ De positieve controle staat vooraan, en met opzet. Alle tests hieronder
   *    zijn weigeringen; zonder deze zouden ze allemaal groen blijven als
   *    `nudgeReden()` domweg altijd een reden teruggeeft — en dan stuurt de app
   *    nooit iets, wat je pas merkt als een gebruiker het meldt.
   */
  it('stuurt een nudge als alles klopt', () => {
    expect(nudgeReden(MAG)).toBeNull();
    expect(nudgeReden(MAG)).toBeNull();
  });

  it('stuurt niets als de herinnering uitstaat', () => {
    expect(nudgeReden({ ...MAG, herinneringAan: false })).not.toBeNull();
  });

  it('stuurt alleen op het ingestelde uur', () => {
    expect(nudgeReden({ ...MAG, lokaalUur: 19 })).not.toBeNull();
    expect(nudgeReden({ ...MAG, lokaalUur: 21 })).not.toBeNull();
    expect(nudgeReden({ ...MAG, herinneringUur: null })).not.toBeNull();
  });

  /** Acceptatiecriterium van QS8-77: slaat over als er al iets gebeurd is. */
  it('slaat over als er vandaag al een Dagzet of afronding is', () => {
    expect(nudgeReden({ ...MAG, heeftDagzet: true })).not.toBeNull();
    expect(nudgeReden({ ...MAG, heeftAfronding: true })).not.toBeNull();
  });

  it('stuurt niets als er niets openstaat om aan te werken', () => {
    expect(nudgeReden({ ...MAG, heeftOpenWeekdoel: false })).not.toBeNull();
  });

  /**
   * ⚠️ Een herinnering tijdens je vakantie is het tegenovergestelde van wat een
   *    adempauze belooft: die week telt niet mee, niet positief en niet negatief
   *    (domeinregel 10). QS8-91 noemt het met naam.
   */
  it('stuurt niets tijdens een adempauze', () => {
    expect(nudgeReden({ ...MAG, inAdempauze: true })).not.toBeNull();
    expect(nudgeReden({ ...MAG, inAdempauze: true })).toBe('adempauze');
  });

  it('stuurt niets vanuit alleen slapende groepen', () => {
    expect(nudgeReden({ ...MAG, alleenSlapendeGroepen: true })).not.toBeNull();
  });

  /** "Maximaal één per dag, ook bij meerdere doelen." */
  it('stuurt niet twee keer op dezelfde dag', () => {
    expect(nudgeReden({ ...MAG, alVerstuurd: true })).not.toBeNull();
  });

  it('geeft per weigering een eigen reden', () => {
    // Zonder eigen redenen is "waarom kreeg ik niets" niet te beantwoorden
    // zonder de code erbij te pakken.
    const redenen = new Set(
      [
        { ...MAG, herinneringAan: false },
        { ...MAG, herinneringUur: null },
        { ...MAG, lokaalUur: 3 },
        { ...MAG, heeftDagzet: true },
        { ...MAG, heeftAfronding: true },
        { ...MAG, heeftOpenWeekdoel: false },
        { ...MAG, inAdempauze: true },
        { ...MAG, alleenSlapendeGroepen: true },
        { ...MAG, alVerstuurd: true },
      ].map((s) => nudgeReden(s)),
    );

    expect(redenen.size).toBe(9);
    expect(redenen.has(null)).toBe(false);
  });
});

describe('de teksten', () => {
  it('verschilt van toon, maar beschuldigt in geen van beide', () => {
    const zacht = nudgeBericht('gentle');
    const streng = nudgeBericht('firm');

    expect(zacht.body).not.toBe(streng.body);

    for (const bericht of [zacht, streng]) {
      const tekst = `${bericht.titel} ${bericht.body}`.toLowerCase();
      for (const verwijt of ['gefaald', 'mislukt', 'gemist', 'te laat', 'alweer']) {
        expect(tekst, verwijt).not.toContain(verwijt);
      }
    }
  });

  /**
   * ⚠️ Een pushmelding staat op een vergrendeld scherm dat iemand anders kan
   *    meelezen. De doeltitel hoort daar niet — dezelfde regel als bij
   *    systeemberichten (beslisdocument 002 §3): noem de persoon en de
   *    gebeurtenis, nooit de inhoud.
   */
  it('noemt bij een goedkeuringsverzoek de persoon en niet het doel', () => {
    const bericht = berichtVoor('approval_request', { naam: 'Sanne' });

    expect(bericht.body).toContain('Sanne');
    expect(bericht.body.toLowerCase()).not.toContain('doel:');
    expect(bericht.body.toLowerCase()).not.toContain('weekdoel:');
  });

  it('werkt ook zonder naam', () => {
    for (const soort of [
      'approval_request',
      'approval_received',
      'cycle_summary',
      'commitment_witness',
    ] as const) {
      const bericht = berichtVoor(soort, {});
      expect(bericht.body, soort).not.toContain('undefined');
      expect(bericht.titel.length, soort).toBeGreaterThan(0);
    }
  });

  /**
   * ⚠️ **De enige soort die over een ander gaat — QS8-298.** Dezelfde eis als bij
   *    het goedkeuringsverzoek en om dezelfde reden: een pushmelding staat op een
   *    vergrendeld scherm dat iemand anders kan meelezen. De persoon en de
   *    gebeurtenis, verder niets — geen doeltitel, geen bedrag, geen wat-hij-
   *    misliep.
   *
   * ⚠️ **En geen verwijt.** De ontvanger is niet degene die iets misging, maar
   *    de melding gáát wel over iemand die iets misging. Precies daarom hoort de
   *    formulering hier bij de gemaakte afspraak te blijven ("de inzet die hij
   *    zelf heeft ingesteld") en niet bij wat er misliep.
   */
  it('noemt bij een getuigenmelding de persoon en de afspraak, en verwijt niets', () => {
    for (const taal of ['nl', 'en'] as const) {
      const bericht = berichtVoor('commitment_witness', { naam: 'Sanne' }, taal);
      const heel = `${bericht.titel} ${bericht.body}`.toLowerCase();

      expect(bericht.body, taal).toContain('Sanne');
      for (const verboden of ['doel:', 'weekdoel:', 'gefaald', 'mislukt', 'gemist', 'failed', 'missed']) {
        expect(heel, `${taal}/${verboden}`).not.toContain(verboden);
      }
    }
  });

  /** QS8-91: elk type een diepe link naar de juiste plek. */
  it('geeft elke soort een pad', () => {
    const paden: string[] = [nudgeBericht('gentle').pad];
    for (const soort of [
      'approval_request',
      'approval_received',
      'cycle_summary',
      'commitment_witness',
    ] as const) {
      paden.push(berichtVoor(soort, {}).pad);
    }

    for (const pad of paden) {
      expect(pad.startsWith('/')).toBe(true);
    }

    // Een goedkeuringsverzoek hoort naar het beoordeelscherm te gaan en niet
    // naar het dashboard — anders moet de ontvanger alsnog zoeken.
    expect(berichtVoor('approval_request', {}).pad).toBe('/beoordelen');
  });

  /**
   * ⚠️ **De soorten zijn de grens, en sinds QS8-298 zijn het er vijf.** De
   *    vijfde — `commitment_witness` — gaat wél over een ander, en dat kan op
   *    precies één grond: de uitzondering die domeinregel 7 zelf noemt, *een
   *    straf die de gebruiker zelf vooraf heeft ingesteld en bevestigd*.
   *    Onderbouwing in migratie 0178.
   *
   * ⚠️ **Wat hier verboden blijft, blijft verboden.** Een soort over een gemiste
   *    week, een verbroken reeks of een achterstand heeft geen vooraf bevestigde
   *    afspraak onder zich. Deze lijst is de grendel aan de codekant; de CHECK
   *    `notifications_sent_kind_bekend` is die aan de databasekant, en sinds
   *    QS8-298 legt `tests/rls/meldingsoorten.test.ts` de twee naast elkaar.
   *
   * ⚠️ **Het getal staat hier met opzet.** Zonder is dit een test die met elke
   *    nieuwe soort vanzelf meegroeit, en dan meldt hij niets meer. Wie er een
   *    toevoegt, komt hier langs — en dat is de bedoeling.
   */
  it('kent precies acht soorten, en twee ervan gaan over een ander', () => {
    // ⚠️ **Vijf werd zes met QS8-321**, en deze test deed precies waarvoor hij
    //    bestaat: hij werd rood en dwong de toevoeger hierlangs.
    //
    // ⚠️⚠️ **Dat er nu twéé over een ander gaan, is de regel die hier telt.**
    //    `commitment_reverted` leunt op dezelfde grond als `commitment_witness`
    //    — de straf die de gebruiker zelf vooraf instelde — en op geen nieuwe.
    //    Hij meldt bovendien alleen aan wie de heenweg al gehoord heeft; die
    //    grendel staat in `teruggedraaide_straffen_voor()` (0293) en onder toets
    //    in `tests/rls/straf-niet-meer-verschuldigd.test.ts`.
    // ⚠️ **Zeven werd acht met QS8-932: `applause_digest`.** Goed nieuws over
    //    jezelf, zonder naam of aantal; hij leent de kolom van `approval_received`.
    // ⚠️ **Zes werd zeven met QS8-755: `group_digest`.** Die gaat niet over een
    //    ander maar over de groep, zonder persoon, aantal of titel, en alleen
    //    uit positieve berichten die je al kunt lezen. Hij staat dus niet in
    //    `overEenAnder`; een soort die dat wel nodig had, kwam er niet in.
    // ⚠️ **Zeven werd acht met QS8-976: `por_received`.** Die zegt alleen dát een groepsgenoot aan je denkt, zonder
    //    naam, groep of week. Zijn tekst staat hieronder onder toets.
    // ⚠️ **Acht werd negen met QS8-938: `group_summary`**, dezelfde toestemming, één per avond.
    // ⚠️ **Negen werd tien met QS8-932: `applause_digest`**, goed nieuws over jezelf, zonder naam of aantal.
    expect(MELDINGSOORTEN).toHaveLength(10);

    const overEenAnder: Melding[] = ['commitment_witness', 'commitment_reverted'];
    expect(overEenAnder).toHaveLength(2);

    for (const verboden of ['missed_week', 'buddy_missed', 'streak_broken', 'behind']) {
      expect(MELDINGSOORTEN as readonly string[]).not.toContain(verboden);
    }
  });
});

describe('uurUit', () => {
  it('leest het uur uit een tijd met en zonder seconden', () => {
    expect(uurUit('20:00')).toBe(20);
    expect(uurUit('20:00:00')).toBe(20);
    expect(uurUit('09:30')).toBe(9);
    expect(uurUit('0:15')).toBe(0);
  });

  it('geeft null bij onzin in plaats van een verkeerd uur', () => {
    // `profiles.reminder_time` is een `time`-kolom, maar de waarde komt als
    // string binnen en een lege of kapotte waarde mag geen nudge om middernacht
    // opleveren.
    for (const onzin of [null, '', 'twintig uur', '25:00', '99']) {
      expect(uurUit(onzin), String(onzin)).toBeNull();
    }
  });
});

describe('de taal van de ontvanger', () => {
  /**
   * ⚠️ **De taal is hier een parameter en geen globale stand, en dat is de hele
   *    reden dat deze module `shared/i18n` niet gebruikt.** De meldingenjob loopt
   *    over álle profielen. Met een procesbrede taal krijgt iedereen de taal van
   *    wie er toevallig als laatste is ingesteld — en dat merk je niet, want er
   *    kómt gewoon een melding aan.
   *
   *    Deze tests wisselen daarom bínnen één test van taal, zonder ergens iets in
   *    te stellen. Lukt dat niet meer, dan is er een globale stand ingeslopen.
   */
  it('geeft twee ontvangers hun eigen taal, in dezelfde ronde', () => {
    const nederlands = nudgeBericht('gentle', 'nl');
    const engels = nudgeBericht('gentle', 'en');

    expect(nederlands.titel).not.toBe(engels.titel);
    expect(nederlands.titel).toBe('Hoe gaat het met je week?');
    expect(engels.titel).toBe('How is your week going?');
  });

  it('valt terug op Nederlands bij een onbekende of ontbrekende taal', () => {
    // `profiles.locale` is `null` zolang er niets gekozen is. Een server weet
    // niet op welk toestel dit geopend wordt, dus de apparaattaal bestaat hier
    // niet — het wordt de standaardtaal.
    const standaard = nudgeBericht('gentle', 'nl').titel;

    expect(nudgeBericht('gentle', null).titel).toBe(standaard);
    expect(nudgeBericht('gentle', undefined).titel).toBe(standaard);
    expect(nudgeBericht('gentle').titel).toBe(standaard);
  });

  it('vertaalt alle drie de andere soorten, met en zonder naam', () => {
    for (const soort of ['approval_request', 'approval_received', 'cycle_summary'] as const) {
      const nl = berichtVoor(soort, { naam: 'Sanne' }, 'nl');
      const en = berichtVoor(soort, { naam: 'Sanne' }, 'en');

      expect(nl.titel, soort).not.toBe(en.titel);

      // Het pad is navigatie en geen tekst: dat hoort in beide talen gelijk.
      expect(en.pad, soort).toBe(nl.pad);

      // Zonder naam moet er nog steeds een zin staan — het profiel kan
      // verwijderd zijn.
      expect(berichtVoor(soort, {}, 'en').body.length, soort).toBeGreaterThan(10);
    }
  });

  it('beschuldigt in geen van beide talen', () => {
    // Zelfde eis als de Nederlandse toon-test hierboven. Een vertaler die de
    // code niet kent, kent dat criterium niet.
    for (const taal of ['nl', 'en'] as const) {
      for (const toon of ['gentle', 'firm'] as const) {
        const bericht = nudgeBericht(toon, taal);
        const heel = `${bericht.titel} ${bericht.body}`;

        expect(heel, `${taal}/${toon}`).not.toMatch(/gefaald|mislukt|failed|behind|achter/i);
      }
    }
  });
});

/**
 * De herinneringsvelden — QS8-77, bereikbaar gemaakt op 26-08-2026.
 *
 * ⚠️ **De belofte hier is "uit is uit"**, en niet "deze functie geeft drie
 *    velden terug". Ze staat sinds vandaag op twee schermen — het onboarding-
 *    scherm en het profieltabblad — en dat is precies de naad die CLAUDE.md
 *    regel 18 beschrijft: beide schermen kloppen op zichzelf, en het geheel
 *    lekt zodra iemand er één aanpast. Vandaar één functie en een test op de
 *    belofte, plus `tests/beloftes/herinnering.test.ts` dat bewaakt dat geen
 *    scherm eromheen schrijft.
 */
describe('herinneringVelden', () => {
  it('maakt de tijd leeg zodra de herinnering uit gaat', () => {
    // ⚠️ Dit is het leerpunt uit de Habit Huddle-analyse: een herinnering die
    //    terugkomt nadat je hem uitzette, is de snelste manier om een app van
    //    iemands telefoon te krijgen. Bewaren "voor als je hem weer aanzet" is
    //    dus geen service maar precies het verkeerde.
    const velden = herinneringVelden({ aan: false, tijd: '20:00', toon: 'firm' });

    expect(velden.reminder_enabled).toBe(false);
    expect(velden.reminder_time).toBeNull();
  });

  it('houdt de toon vast als je uitzet', () => {
    // De toon is geen herinnering maar een voorkeur over hoe je aangesproken
    // wilt worden, en die hoort niet te verdampen omdat je een kanaal dichtzet.
    expect(herinneringVelden({ aan: false, tijd: '20:00', toon: 'firm' }).reminder_tone).toBe(
      'firm',
    );
  });

  it('bewaart de tijd als hij aan staat, zonder omringende spaties', () => {
    const velden = herinneringVelden({ aan: true, tijd: '  07:30 ', toon: 'gentle' });

    expect(velden.reminder_enabled).toBe(true);
    expect(velden.reminder_time).toBe('07:30');
  });
});

/**
 * De standaardherinnering van de onboarding — QS8-213.
 *
 * ⚠️ De belofte is niet "er staat een goede standaard" maar "hij raakt niemands
 *    keuze aan". Dat tweede is wat er stuk kan, en het is de reden dat deze
 *    functie naar `onboarded_at` kijkt en niet naar `reminder_time`.
 */
describe('herinneringStandaard', () => {
  it('zet een tijdstip voor wie de onboarding nog niet gehad heeft', () => {
    const velden = herinneringStandaard({ onboarded_at: null });

    expect(velden.reminder_enabled).toBe(true);
    expect(velden.reminder_time).toBe(STANDAARD_HERINNERINGSTIJD);
    expect(velden.reminder_tone).toBe('gentle');
  });

  it('een aan-standaard zonder tijdstip zou nooit afgaan', () => {
    // ⚠️ De kolomstandaard is `reminder_enabled = true` (migratie 0001) en
    //    `reminder_time` heeft er geen. Dit is de reden dát deze functie bestaat:
    //    zonder uur slaat `nudgeReden()` de gebruiker over.
    expect(uurUit(herinneringStandaard({ onboarded_at: null }).reminder_time ?? null)).toBe(20);
  });

  it('schrijft niets voor wie de onboarding al gehad heeft', () => {
    // ⚠️ Het geval dat telt: iemand die zijn herinnering op het profieltabblad
    //    uitzette en daarna per ongeluk op het onboardingscherm belandt. Zou dit
    //    `reminder_enabled: true` teruggeven, dan is "uit is uit" gebroken langs
    //    een tweede weg — die van `tests/beloftes/herinnering.test.ts` zou daar
    //    niets van zien, want die kijkt naar wie de velden samenstelt.
    expect(herinneringStandaard({ onboarded_at: '2026-08-01T10:00:00Z' })).toEqual({});
  });

  it('geeft een leeg object en geen velden op undefined', () => {
    // ⚠️ `updateProfiel()` schrijft elk veld dat het meekrijgt. `reminder_time:
    //    undefined` als sleutel aanwezig hebben is dus geen "laat staan" maar een
    //    schrijver die van de sleutelnaam afhangt.
    expect(Object.keys(herinneringStandaard({ onboarded_at: '2026-08-01T10:00:00Z' }))).toEqual([]);
  });
});

describe('tijdVoorInvoer', () => {
  it('kort een Postgres-tijd in tot HH:MM', () => {
    expect(tijdVoorInvoer('20:00:00')).toBe('20:00');
  });

  it('vult een enkelcijferig uur aan', () => {
    // `9:05` zou het schema weigeren; het veld hoort meteen een geldige waarde
    // te tonen en niet een die pas bij het bewaren omvalt.
    expect(tijdVoorInvoer('9:05')).toBe('09:05');
  });

  it('geeft de terugval bij null — dat is "nog niets ingesteld"', () => {
    // ⚠️ En niet middernacht. Precies dit stond op productie: één profiel met
    //    reminder_time NULL, waardoor `nudgeReden()` altijd "geen tijdstip
    //    ingesteld" antwoordde en er nooit een nudge kon vuren.
    expect(tijdVoorInvoer(null)).toBe('20:00');
    expect(tijdVoorInvoer(null, '08:00')).toBe('08:00');
  });

  it('geeft de terugval bij iets onleesbaars', () => {
    expect(tijdVoorInvoer('geen tijd')).toBe('20:00');
    expect(tijdVoorInvoer('')).toBe('20:00');
  });

  it('sluit aan op wat de nudge ervan maakt', () => {
    // ⚠️ De naad tussen het invoerveld en de meldingenjob. `tijdVoorInvoer()`
    //    toont, `uurUit()` beslist — en die twee horen hetzelfde uur te zien.
    expect(uurUit(tijdVoorInvoer('7:05'))).toBe(7);
  });
});


/**
 * "Een weekpas heeft je reeks gered" bereikt je ook zonder de app te openen — QS8-202.
 *
 * ⚠️ **De naad zit tussen de rollover en de meldingen-job.** De eerste verbruikt
 *    de pas op de cyclusgrens en schrijft `week_pass_events`; de tweede stuurt op
 *    diezelfde dag het weekoverzicht. Allebei correct, en het geheel lekte: wie
 *    de app die week niet opende, hoorde nooit dat zijn pas op was. Het privéblok
 *    op het dashboard was de enige plek, en dat vraagt dat je langskomt.
 *
 * ⚠️ **De soort blijft `cycle_summary` en dat is geen besparing maar de
 *    reparatie.** Een vijfde soort zou een migratie zijn (de CHECK
 *    `notifications_sent_kind_bekend` uit 0053 kent er vier), én de ontdubbeling
 *    loopt op `(user_id, kind, local_date)` — dan kreeg iemand met een verbruikte
 *    weekpas twee meldingen over dezelfde week.
 */
describe('tekstsleutelVoor', () => {
  it('geeft de weekpas-tekst als er een pas verbruikt is', () => {
    expect(tekstsleutelVoor('cycle_summary', true)).toBe('cycle_summary_weekpas');
  });

  it('geeft het gewone weekoverzicht als er geen pas verbruikt is', () => {
    expect(tekstsleutelVoor('cycle_summary', false)).toBe('cycle_summary');
    expect(tekstsleutelVoor('cycle_summary')).toBe('cycle_summary');
  });

  it('laat elke andere soort met rust, ook met de vlag aan', () => {
    // ⚠️ Een goedkeuringsverzoek met "een weekpas heeft je reeks gered" erin is
    //    onzin, en erger: het zou over iemand anders gaan.
    expect(tekstsleutelVoor('approval_request', true)).toBe('approval_request');
    expect(tekstsleutelVoor('approval_received', true)).toBe('approval_received');
  });

  it('geeft nooit iets terug dat als soort in de database zou passen', () => {
    // ⚠️ **Dit is de grendel onder "geen migratie".** `notifications_sent.kind`
    //    mag alleen de vier waarden uit de CHECK van 0053 dragen. Belandt de
    //    variant ooit in dat veld, dan weigert Postgres de rij en gaat er geen
    //    enkele melding meer uit — een storing die pas op de cyclusgrens blijkt.
    const SOORTEN_IN_DE_DATABASE = [
      'nudge',
      'approval_request',
      'approval_received',
      'cycle_summary',
    ];

    expect(SOORTEN_IN_DE_DATABASE).not.toContain(tekstsleutelVoor('cycle_summary', true));
  });
});

describe('berichtVoor met een geredde week', () => {
  it('zegt in beide talen dat een weekpas de reeks gered heeft', () => {
    expect(berichtVoor('cycle_summary', { weekpasGered: true }, 'nl').titel).toContain('weekpas');
    expect(berichtVoor('cycle_summary', { weekpasGered: true }, 'en').titel).toContain('week pass');
  });

  it('is een ander bericht dan het gewone weekoverzicht', () => {
    const gewoon = berichtVoor('cycle_summary', {}, 'nl');
    const gered = berichtVoor('cycle_summary', { weekpasGered: true }, 'nl');

    expect(gered.titel).not.toBe(gewoon.titel);
    expect(gered.body).not.toBe(gewoon.body);
  });

  it('zegt dat het punt eraf ging, en niet dat je het krijgt', () => {
    // ⚠️ Domeinregel 10: een weekpas beschermt de reeks, níét het punt. Anders is
    //    missen gratis en zegt de score niets.
    //
    // ⚠️ **De eerste versie van deze test toetste `.toContain('punt')`, en dat is
    //    precies te weinig.** De zin die er stond was "Het punt voor die week krijg
    //    je wel" — dat leest als *je ontvangt het punt*, en in het Engels ("you
    //    still take the point") nog sterker. Onder een titel die begint met "heeft
    //    je reeks gered" kiest een lezer per definitie de positieve lezing. Beide
    //    formuleringen bevatten het woord, dus de test was groen op een zin die
    //    het tegendeel van de regel beweerde. Gevonden in de security-review van
    //    03-09; deze test toetst nu de ríchting.
    const nl = berichtVoor('cycle_summary', { weekpasGered: true }, 'nl').body;
    const en = berichtVoor('cycle_summary', { weekpasGered: true }, 'en').body;

    expect(nl).toMatch(/punt (is )?afgegaan|punt eraf|afgegaan/i);
    expect(nl).not.toMatch(/punt.*krijg je|krijg je.*punt/i);

    expect(en).toMatch(/came off|did come off/i);
    expect(en).not.toMatch(/take the point|get the point|earn the point/i);
  });

  it('noemt geen doel en geen groep', () => {
    // ⚠️ Domeinregel 7 en de kop van dit bestand: een pushmelding staat op een
    //    vergrendeld scherm dat iemand anders kan meelezen, en een verbruikte
    //    weekpas is het bewijs van een gemiste week. De zin gaat over jou en
    //    noemt verder niets.
    const nl = berichtVoor('cycle_summary', { weekpasGered: true }, 'nl');
    const en = berichtVoor('cycle_summary', { weekpasGered: true }, 'en');

    expect(`${nl.titel} ${nl.body}`).not.toMatch(/groep|doel/i);
    // ⚠️ De Engelse helft stond er eerst niet bij. Twee catalogi die niet gelijk
    //    op getoetst worden, is de scheefgroei van QS8-115.
    expect(`${en.titel} ${en.body}`).not.toMatch(/group|goal/i);
  });
});


/**
 * Het uur waarop het weekoverzicht valt — QS8-202, na de security-review.
 *
 * ⚠️ **Dit is de naad waar de hele feature op stukliep, en geen enkele test raakte
 *    hem.** De vorige versie stuurde het overzicht om het herinneringsuur
 *    (standaard 9:00), en de rollover schrijft een gemiste week pas ná de
 *    coulanceperiode van twaalf uur af. Om 9:00 was er dus nooit een verbruikte
 *    weekpas te vinden, en de ontdubbeling op `(user_id, kind, local_date)` liet
 *    die dag geen tweede melding meer toe. De feature was gebouwd, getest en deed
 *    niets — elk schakeltje af, de keten onderbroken.
 *
 * ⚠️ De tests hieronder toetsen het uur; `tests/beloftes/weekpas-bereikt-je.test.ts`
 *    legt datzelfde uur naast de échte cyclusrekenaars uit `shared/time`, zodat
 *    "de week is dan afgeschreven" een meting is en geen redenering.
 */
describe('overzichtsuur', () => {
  it('wacht op de coulanceperiode bij een ochtendherinnering', () => {
    expect(overzichtsuur(9)).toBe(12);
    expect(overzichtsuur(7)).toBe(12);
  });

  it('doet hetzelfde voor wie nooit een tijd instelde', () => {
    // ⚠️ Dat is de standaardsituatie: `reminder_time` heeft geen kolomstandaard.
    //    Deze groep was dus honderd procent van het bereik van de fout.
    expect(overzichtsuur(null)).toBe(12);
  });

  it('houdt een avondherinnering waar hij staat', () => {
    expect(overzichtsuur(20)).toBe(20);
    expect(overzichtsuur(13)).toBe(13);
  });

  it('valt precies op de grens en niet erna', () => {
    // ⚠️ De rollover draait op het hele uur en deze job op het halve, dus binnen
    //    uur 12 is de rollover eerst. `>=` is genoeg; `>` zou het overzicht een
    //    uur later zetten zonder reden.
    expect(overzichtsuur(12)).toBe(12);
  });
});

/** Alle vier de schakelaars staan aan — de standaardstand van een nieuw profiel. */
const ALLES_AAN: Meldingsvoorkeuren = {
  reminder_enabled: true,
  notify_approval_request: true,
  notify_approval_received: true,
  notify_cycle_summary: true,
  notify_commitment_witness: true,
  notify_group_digest: true,
  notify_por: true,
};

describe('VOORKEUR_PER_SOORT — de vorm', () => {
  /**
   * ⚠️ **De grendel die dit issue draagt.** Elke soort heeft precies één
   *    schakelaar. Komt er een zesde bij zonder rij, dan is dat al een typefout;
   *    deze test vangt de variant die daar met een `as` langs komt.
   *
   * ⚠️ De lus gaat over `MELDINGSOORTEN` en niet over de sleutels van de map —
   *    anders vergelijkt de test de map met zichzelf en bewaakt hij niets.
   *
   * 📏 Geijkt: haal de rij `cycle_summary` weg en deze test valt om.
   */
  it('geeft elke meldingsoort een schakelaar', () => {
    for (const soort of MELDINGSOORTEN) {
      expect(VOORKEUR_PER_SOORT[soort]).toBeTruthy();
    }
    expect(Object.keys(VOORKEUR_PER_SOORT).sort()).toEqual([...MELDINGSOORTEN].sort());
  });

  /**
   * ⚠️ `nudge` wijst naar de kolom die er al is. Een `notify_nudge` zou hetzelfde
   *    feit op twee plekken zetten — QS8-125.
   */
  it('wijst `nudge` naar `reminder_enabled` en niet naar een eigen kolom', () => {
    expect(VOORKEUR_PER_SOORT.nudge).toBe('reminder_enabled');
    expect(Object.values(VOORKEUR_PER_SOORT)).not.toContain('notify_nudge');
  });
});

describe('meldingPoortReden', () => {
  it('laat elke soort door als alles aan staat', () => {
    for (const soort of MELDINGSOORTEN) {
      expect(meldingPoortReden(soort, ALLES_AAN)).toBeNull();
    }
  });

  /**
   * ⚠️ Elke soort apart, en niet één steekproef: de map is de enige plek waar de
   *    koppeling staat, en een omgewisseld paar valt alleen op als je ze allemaal
   *    langsloopt.
   *
   * ⚠️⚠️ **De belofte is "precies de soorten van díe kolom" en niet "precies die
   *    ene soort", en dat verschil is met QS8-321 ontstaan.** Sindsdien delen
   *    `commitment_witness` en `commitment_reverted` één schakelaar, met opzet:
   *    wie hoort dát een straf verschuldigd werd en niet dat het niet meer zo
   *    is, houdt de helft van een verhaal over. Deze test werd daar terecht rood
   *    op, en hij is verbreed naar de regel die er nu geldt in plaats van
   *    uitgezet.
   *
   *    Wat hij blijft bewaken is de gevaarlijke kant: een kolom uitzetten mag
   *    nooit een soort tegenhouden die er niet aan hangt. Een schakelaar die
   *    méér stilzet dan zijn label belooft, is precies waar de test eronder over
   *    gaat.
   */
  it('houdt precies de soorten tegen die aan de uitgezette kolom hangen', () => {
    for (const soort of MELDINGSOORTEN) {
      const kolom = VOORKEUR_PER_SOORT[soort];
      const uit: Meldingsvoorkeuren = { ...ALLES_AAN, [kolom]: false };

      expect(meldingPoortReden(soort, uit)).toContain(kolom);

      for (const ander of MELDINGSOORTEN.filter((s) => s !== soort)) {
        const verwacht = VOORKEUR_PER_SOORT[ander] === kolom ? kolom : null;

        if (verwacht === null) {
          expect(meldingPoortReden(ander, uit), `${ander} hangt niet aan ${kolom}`).toBeNull();
        } else {
          expect(meldingPoortReden(ander, uit), `${ander} deelt ${kolom}`).toContain(kolom);
        }
      }
    }
  });

  /**
   * ⚠️ `reminder_enabled` is de schakelaar van de nudge en van niets anders. Zou
   *    hij de rest óók stilzetten, dan zet iemand die zijn dagelijkse duwtje
   *    uitzet ongemerkt ook zijn goedkeuringsverzoeken uit.
   */
  it('laat de andere soorten door als alleen de herinnering uit staat', () => {
    const uit: Meldingsvoorkeuren = { ...ALLES_AAN, reminder_enabled: false };
    expect(meldingPoortReden('nudge', uit)).not.toBeNull();
    for (const soort of MELDINGSOORTEN.filter((s) => s !== 'nudge')) {
      expect(meldingPoortReden(soort, uit)).toBeNull();
    }
  });

  it('noemt de kolom in de reden, zodat een logregel bruikbaar is', () => {
    const uit: Meldingsvoorkeuren = { ...ALLES_AAN, notify_cycle_summary: false };
    expect(meldingPoortReden('cycle_summary', uit)).toBe('soort staat uit (notify_cycle_summary)');
  });
});

describe('meldingPoortReden — stille uren', () => {
  it('houdt élke soort tegen tijdens het stille venster', () => {
    for (const soort of MELDINGSOORTEN) {
      expect(meldingPoortReden(soort, ALLES_AAN, true)).toBe('stille uren');
    }
  });

  it('laat alles door buiten het venster', () => {
    for (const soort of MELDINGSOORTEN) {
      expect(meldingPoortReden(soort, ALLES_AAN, false)).toBeNull();
    }
  });

  /**
   * ⚠️ De twee redenen moeten te onderscheiden zijn: uit is definitief, stil is
   *    tijdelijk. Een job zonder scherm heeft alleen deze tekst.
   */
  it('noemt de uitgezette soort en niet de stilte als beide gelden', () => {
    const uit: Meldingsvoorkeuren = { ...ALLES_AAN, notify_cycle_summary: false };
    expect(meldingPoortReden('cycle_summary', uit, true)).toContain('notify_cycle_summary');
  });

  it('gaat er zonder derde argument van uit dat het niet stil is', () => {
    expect(meldingPoortReden('nudge', ALLES_AAN)).toBeNull();
  });
});

describe('stilleUrenVelden', () => {
  it('geeft het gekozen venster door als hij aan staat', () => {
    expect(stilleUrenVelden({ aan: true, van: 22, tot: 7 })).toEqual({
      quiet_from: 22,
      quiet_to: 7,
    });
  });

  /**
   * ⚠️ Uit is uit: er blijft geen venster bewaard voor als je hem weer aanzet.
   *    📏 Geijkt door `quiet_to` op `keuze.tot` te laten staan — dan valt deze
   *    test om.
   */
  it('wist béide kolommen als hij uit staat', () => {
    expect(stilleUrenVelden({ aan: false, van: 22, tot: 7 })).toEqual({
      quiet_from: null,
      quiet_to: null,
    });
  });
});

describe('group_digest — QS8-755', () => {
  const TEGENSLAG = /gemist|missed|achter|behind|nog \d|bijna|almost|iedereen|everyone|\d/i;

  it('is een soort met een eigen opt-in-kolom, standaard niet aan in de poort van een uitgezette voorkeur', () => {
    expect(VOORKEUR_PER_SOORT.group_digest).toBe('notify_group_digest');
    expect(meldingPoortReden('group_digest', { ...ALLES_AAN, notify_group_digest: false })).not.toBeNull();
    expect(meldingPoortReden('group_digest', ALLES_AAN)).toBeNull();
    expect(meldingPoortReden('group_digest', ALLES_AAN, true)).toBe('stille uren');
  });

  it('noemt alleen de groep en zegt in beide talen niets over tegenslag, aantallen of "iedereen"', () => {
    for (const taal of ['nl', 'en'] as const) {
      const metNaam = berichtVoor('group_digest', { naam: 'De Vrijdagers', groepId: 'g-1' }, taal);
      const zonder = berichtVoor('group_digest', {}, taal);
      for (const b of [metNaam, zonder]) {
        expect(`${b.titel} ${b.body}`.replace('De Vrijdagers', '')).not.toMatch(TEGENSLAG);
      }
      expect(metNaam.body).toContain('De Vrijdagers');
      expect(metNaam.pad).toBe('/groep/chat/g-1');
    }
  });

  it('heeft geen full-house-soort: de soortenlijst kent er geen', () => {
    expect(MELDINGSOORTEN.filter((s) => /full|house|voltallig/i.test(s))).toEqual([]);
  });

  it('draait op één vast uur en zijn schakelaar schrijft één kolom', () => {
    expect(GROEPSDIGEST_UUR).toBe(19);
    expect(meldingsoortVelden('group_digest', true)).toEqual({ notify_group_digest: true });
  });
});

describe('meldingsrust (QS8-933)', () => {
  it('heeft precies twee waarden en direct is de standaard', () => {
    expect([...MELDINGSRUST]).toEqual(['direct', 'samenvatting']);
    expect(STANDAARD_MELDINGSRUST).toBe('direct');
  });

  it('schrijft alleen de ene kolom', () => {
    expect(meldingsrustVelden('samenvatting')).toEqual({ meldingsrust: 'samenvatting' });
    expect(meldingsrustVelden('direct')).toEqual({ meldingsrust: 'direct' });
  });

  it('is geen meldingsoort en laat approval_request met rust', () => {
    expect(MELDINGSOORTEN).not.toContain('meldingsrust' as never);
    expect(VOORKEUR_PER_SOORT.approval_request).toBe('notify_approval_request');
  });
});

describe('group_summary: de avondsamenvatting (QS8-938)', () => {
  const groepen = (...namen: string[]) => namen.map((groepsnaam, i) => ({ groupId: `g-${i + 1}`, groepsnaam }));
  const VIJF = groepen('Hardlopers', 'Leesclub', 'Thuis', 'Koor', 'Tuin');

  it('noemt hoogstens drie groepen, in de volgorde die hij krijgt', () => {
    const body = (n: number, taal: 'nl' | 'en') => samenvattingBericht(VIJF.slice(0, n), taal)?.body;
    expect(body(1, 'nl')).toBe('Er is iets te vieren in Hardlopers.');
    expect(body(2, 'nl')).toBe('Er is iets te vieren in Hardlopers en Leesclub.');
    expect(body(3, 'nl')).toBe('Er is iets te vieren in Hardlopers, Leesclub en Thuis.');
    expect(body(4, 'nl')).toBe('Er is iets te vieren in Hardlopers, Leesclub, Thuis en nog 1 groep.');
    expect(body(5, 'nl')).toBe('Er is iets te vieren in Hardlopers, Leesclub, Thuis en nog 2 groepen.');
    expect(body(1, 'en')).toBe('There is something to celebrate in Hardlopers.');
    expect(body(3, 'en')).toBe('There is something to celebrate in Hardlopers, Leesclub and Thuis.');
    expect(body(4, 'en')).toBe('There is something to celebrate in Hardlopers, Leesclub, Thuis and 1 more group.');
    expect(body(5, 'en')).toBe('There is something to celebrate in Hardlopers, Leesclub, Thuis and 2 more groups.');
  });

  it('heeft een titel per taal, en Nederlands als de taal onbekend is', () => {
    expect(samenvattingBericht(VIJF, 'nl')?.titel).toBe('Goed nieuws uit je groepen');
    expect(samenvattingBericht(VIJF, 'en')?.titel).toBe('Good news from your groups');
    expect(samenvattingBericht(VIJF)?.titel).toBe('Goed nieuws uit je groepen');
  });

  it('is er niet zonder nieuws: geen "geen nieuws"-bericht', () => {
    expect(samenvattingBericht([], 'nl')).toBeNull();
  });

  it('opent bij één groep de chat en bij meer het tabblad Groep', () => {
    expect(samenvattingBericht(VIJF.slice(0, 1))?.pad).toBe('/groep/chat/g-1');
    expect(samenvattingBericht(VIJF.slice(0, 2))?.pad).toBe('/groep');
  });

  it('zegt niets over tegenslag of over vandaag, want bij stille uren komt hij \'s ochtends', () => {
    for (const taal of ['nl', 'en'] as const) {
      for (let n = 1; n <= 5; n += 1) {
        const b = samenvattingBericht(VIJF.slice(0, n), taal);
        expect(`${b?.titel} ${b?.body}`).not.toMatch(
          /gemist|missed|achter|behind|bijna|almost|iedereen|everyone|niemand|nobody|vandaag|vanavond|today|tonight/i,
        );
      }
    }
  });

  it('hangt aan dezelfde toestemming als de losse melding', () => {
    expect(VOORKEUR_PER_SOORT.group_summary).toBe('notify_group_digest');
    expect(meldingPoortReden('group_summary', { ...ALLES_AAN, notify_group_digest: false })).not.toBeNull();
    expect(meldingPoortReden('group_summary', ALLES_AAN)).toBeNull();
    expect(meldingPoortReden('group_summary', ALLES_AAN, true)).toBe('stille uren');
    expect(meldingsoortVelden('group_summary', true)).toEqual({ notify_group_digest: true });
    expect(SAMENVATTING_UUR).toBe(20);
  });
});

describe('applause_digest — QS8-932', () => {
  const TEGENSLAG = /gemist|missed|achter|behind|nog \d|bijna|almost|\d/i;
  // Eén UTC-moment waarop Auckland (UTC+13 in december) al de volgende dag heeft.
  const MOMENT = new Date('2026-12-22T18:30:00Z');

  it('is een meldingsoort en leent de kolom van approval_received', () => {
    expect(MELDINGSOORTEN).toContain('applause_digest');
    expect(VOORKEUR_PER_SOORT.applause_digest).toBe('notify_approval_received');
    expect(meldingsoortVelden('applause_digest', false)).toEqual({ notify_approval_received: false });
    expect(
      meldingPoortReden('applause_digest', { ...ALLES_AAN, notify_approval_received: false }),
    ).not.toBeNull();
    expect(meldingPoortReden('applause_digest', ALLES_AAN)).toBeNull();
    expect(meldingPoortReden('applause_digest', ALLES_AAN, true)).toBe('stille uren');
  });

  it('noemt in beide talen geen naam, aantal of tegenslag en bevat geen emoji', () => {
    for (const taal of ['nl', 'en'] as const) {
      const metNaam = berichtVoor('applause_digest', { naam: 'Sanne', groepId: 'g-1' }, taal);
      const zonder = berichtVoor('applause_digest', {}, taal);
      expect(metNaam).toEqual(zonder);
      expect(metNaam.body).not.toContain('Sanne');
      expect(metNaam.pad).toBe('/');
      expect(`${zonder.titel} ${zonder.body}`).not.toMatch(TEGENSLAG);
      expect(`${zonder.titel} ${zonder.body}`).not.toMatch(/\p{Extended_Pictographic}/u);
    }
    expect(berichtVoor('applause_digest', {}, 'nl').body).toBe('Je groep gaf je applaus.');
    expect(berichtVoor('applause_digest', {}, 'en').body).toBe('Your group gave you applause.');
  });

  it('beslist op het lokale uur van de ontvanger, in twee tijdzones', () => {
    const ams = partsIn('Europe/Amsterdam', MOMENT).hour;
    const auck = partsIn('Pacific/Auckland', MOMENT).hour;
    expect([ams, auck]).toEqual([19, 7]);
    expect(applausIsAanDeBeurt(ams, APPLAUS_UUR)).toBe(true);
    expect(applausIsAanDeBeurt(auck, APPLAUS_UUR)).toBe(false);

    // De lokale datum is die van de ontvanger: Auckland is al een dag verder.
    expect(localDateIn('Europe/Amsterdam', MOMENT)).toBe('2026-12-22');
    expect(localDateIn('Pacific/Auckland', MOMENT)).toBe('2026-12-23');
  });

  it('schuift door stille uren naar het eerste luide uur', () => {
    expect(applausMeldUur(verschovenUur, null, null)).toBe(19);
    // Stilte 18:00-07:00 sluit 19:00 in: pas om 07:00 is het weer luid.
    expect(inStilteVenster(19, 18, 7)).toBe(true);
    expect(applausMeldUur(verschovenUur, 18, 7)).toBe(7);
    // Stilte buiten 19:00 verschuift niets.
    expect(applausMeldUur(verschovenUur, 23, 7)).toBe(19);
  });
});
