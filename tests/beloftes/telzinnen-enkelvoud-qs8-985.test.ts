import { afterEach, describe, expect, it } from 'vitest';

import { en } from '../../src/shared/i18n/en';
import { STANDAARDTAAL, tAantal, zetTaal, type TelSleutel } from '../../src/shared/i18n';
import { nl } from '../../src/shared/i18n/nl';
import { systeemberichtTekst } from '../../src/modules/buddies/systeemberichten';
import { dagenUitleg } from '../../src/shared/ui/dagenuitleg';
import { risicoUitleg } from '../../src/shared/ui/risico';

/**
 * QS8-985: de telzinnen die "1 dagen" zeiden.
 *
 * De verwachte zinnen staan hier voluit: een test die de catalogus tegen zichzelf legt, kan niet rood worden
 * op een verkeerde zin. 0 is meervoud, 1 enkelvoud, 2 meervoud.
 *
 * IJKING — met de hand, 23-12-2026, telkens één mutatie, allemaal rood: `tAantal()` kiest altijd meervoud; 0 telt
 * als enkelvoud; "1 dagen" terug in de catalogus (ook rood in de render-test van Vandaag); de risico-uitleg kiest
 * op een vast getal; de tak vloer = plafond = 1 weg; de recap kiest op een vast getal.
 */

/** Per basis de zin bij 0, 1 en 2, met de parameters die de aanroeper meegeeft. */
type Geval = readonly [TelSleutel, (n: number) => Record<string, string | number>, readonly [string, string, string]];

const geen = () => ({});

const NL: readonly Geval[] = [
  ['ritme.vloer_nog_niet', geen, ['Nog 0 dagen tot je vloer.', 'Nog 1 dag tot je vloer.', 'Nog 2 dagen tot je vloer.']],
  ['weekdoelform.dagen_aantal', geen, ['0 dagen', '1 dag', '2 dagen']],
  ['weekplan.over_weken', (n) => ({ weken: n }), ['Over 0 weken', 'Over 1 week', 'Over 2 weken']],
  ['ritme.dagen_gehaald', (n) => ({ gehaald: 0, plafond: n }), ['0 van 0 dagen', '0 van 1 dag', '0 van 2 dagen']],
  ['mijlpalen.voortgang', (n) => ({ done: 0, total: n }), ['0 van 0 mijlpalen', '0 van 1 mijlpaal', '0 van 2 mijlpalen']],
  ['mijlpaal.voortgang_label', (n) => ({ gehaald: 0, totaal: n }),
    ['0 van 0 mijlpalen gehaald', '0 van 1 mijlpaal gehaald', '0 van 2 mijlpalen gehaald']],
  ['doelscherm.weekdoelen_afgerond', (n) => ({ gedaan: 0, totaal: n }),
    ['0 van 0 weekdoelen afgerond', '0 van 1 weekdoel afgerond', '0 van 2 weekdoelen afgerond']],
  ['doelen.weken_afgerond', geen, ['0 weken afgerond', '1 week afgerond', '2 weken afgerond']],
  ['coach.alle_overnemen', geen, ['Alle 0 overnemen', 'Overnemen', 'Alle 2 overnemen']],
  ['coach.n_voorgesteld', geen, ['0 mijlpalen voorgesteld', '1 mijlpaal voorgesteld', '2 mijlpalen voorgesteld']],
  ['weekcoach.voorstellen', geen, ['0 weekstappen', '1 weekstap', '2 weekstappen']],
  ['paginakop.meldingen', geen, ['Te bevestigen, 0 wachten', 'Te bevestigen, 1 wacht', 'Te bevestigen, 2 wachten']],
  ['wachten.seconden', geen, ['0 seconden bezig', '1 seconde bezig', '2 seconden bezig']],
  ['deadline.nog_tekens', geen, ['Nog 0 tekens te gaan.', 'Nog 1 teken te gaan.', 'Nog 2 tekens te gaan.']],
  ['ontdek.over_nog', geen, [
    'Je kunt vandaag nog 0 groepen aanschrijven.',
    'Je kunt vandaag nog 1 groep aanschrijven.',
    'Je kunt vandaag nog 2 groepen aanschrijven.',
  ]],
  ['melden.verwijderd_doelen', geen, [
    'Dit lid zit niet meer in de groep. 0 doelen zijn ontkoppeld.',
    'Dit lid zit niet meer in de groep. 1 doel is ontkoppeld.',
    'Dit lid zit niet meer in de groep. 2 doelen zijn ontkoppeld.',
  ]],
  ['buddyzoek.over_vandaag', geen, [
    'Je kunt vandaag nog 0 keer zoeken.',
    'Je kunt vandaag nog 1 keer zoeken.',
    'Je kunt vandaag nog 2 keer zoeken.',
  ]],
  ['statistiek.dagdeel_regel', () => ({ naam: 'Ochtend' }),
    ['Ochtend: 0 keer ingediend', 'Ochtend: 1 keer ingediend', 'Ochtend: 2 keer ingediend']],
];

const EN: readonly Geval[] = [
  ['ritme.vloer_nog_niet', geen, ['0 more days to your minimum.', '1 more day to your minimum.', '2 more days to your minimum.']],
  ['weekdoelform.dagen_aantal', geen, ['0 days', '1 day', '2 days']],
  ['weekplan.over_weken', (n) => ({ weken: n }), ['In 0 weeks', 'In 1 week', 'In 2 weeks']],
  ['ritme.dagen_gehaald', (n) => ({ gehaald: 0, plafond: n }), ['0 of 0 days', '0 of 1 day', '0 of 2 days']],
  ['mijlpalen.voortgang', (n) => ({ done: 0, total: n }), ['0 of 0 milestones', '0 of 1 milestone', '0 of 2 milestones']],
  ['mijlpaal.voortgang_label', (n) => ({ gehaald: 0, totaal: n }),
    ['0 of 0 milestones reached', '0 of 1 milestone reached', '0 of 2 milestones reached']],
  ['doelscherm.weekdoelen_afgerond', (n) => ({ gedaan: 0, totaal: n }),
    ['0 of 0 weekly goals completed', '0 of 1 weekly goal completed', '0 of 2 weekly goals completed']],
  ['doelen.weken_afgerond', geen, ['0 weeks completed', '1 week completed', '2 weeks completed']],
  ['coach.alle_overnemen', geen, ['Take all 0', 'Take it', 'Take all 2']],
  ['coach.n_voorgesteld', geen, ['0 milestones suggested', '1 milestone suggested', '2 milestones suggested']],
  ['weekcoach.voorstellen', geen, ['0 weekly steps', '1 weekly step', '2 weekly steps']],
  ['paginakop.meldingen', geen, ['To confirm, 0 waiting', 'To confirm, 1 waiting', 'To confirm, 2 waiting']],
  ['wachten.seconden', geen, ['0 seconds in', '1 second in', '2 seconds in']],
  ['deadline.nog_tekens', geen, ['0 characters to go.', '1 character to go.', '2 characters to go.']],
  ['ontdek.over_nog', geen, [
    'You can approach 0 more groups today.',
    'You can approach 1 more group today.',
    'You can approach 2 more groups today.',
  ]],
  ['melden.verwijderd_doelen', geen, [
    'This member is no longer in the group. 0 goals have been unlinked.',
    'This member is no longer in the group. 1 goal has been unlinked.',
    'This member is no longer in the group. 2 goals have been unlinked.',
  ]],
  ['buddyzoek.over_vandaag', geen, [
    'You can search 0 more times today.',
    'You can search 1 more time today.',
    'You can search 2 more times today.',
  ]],
  ['statistiek.dagdeel_regel', () => ({ naam: 'Morning' }),
    ['Morning: submitted 0 times', 'Morning: submitted 1 time', 'Morning: submitted 2 times']],
];

afterEach(() => {
  zetTaal(STANDAARDTAAL);
});

describe.each([
  ['nl', NL, nl],
  ['en', EN, en],
] as const)('telzinnen in %s', (taalcode, gevallen, catalogus) => {
  it.each(gevallen)('%s bij 0, 1 en 2', (basis, params, verwacht) => {
    zetTaal(taalcode);
    expect([0, 1, 2].map((n) => tAantal(basis, n, params(n)))).toEqual(verwacht);
  });

  it('heeft van elke basis allebei de sleutels en geen kale sleutel meer', () => {
    for (const [basis] of gevallen) {
      expect(Object.keys(catalogus), basis).toEqual(expect.arrayContaining([`${basis}_een`, `${basis}_meer`]));
      expect(Object.keys(catalogus), basis).not.toContain(basis);
    }
  });
});

describe('de vloerzinnen onder de dagkeuze', () => {
  it('zegt bij plafond 1 zonder vloer wat niets afvinken kost', () => {
    expect(dagenUitleg(1, null)).toBe(
      'Je haalt deze week als je 1 dag afvinkt. Vink je niets af, dan telt het als een gemiste week.',
    );
    expect(dagenUitleg(2, null)).toBe('Je haalt deze week als je 2 dagen afvinkt. Eén dag minder telt als een gemiste week.');
  });

  it('noemt vloer en plafond in één zin als ze allebei 1 zijn', () => {
    expect(dagenUitleg(1, 1)).toBe('Bij 1 dag haal je je vloer en je plafond.');
    zetTaal('en');
    expect(dagenUitleg(1, 1)).toBe('At 1 day you reach your minimum and your stretch goal.');
  });

  it('zegt "1 dag" bij vloer 1 en een hoger plafond', () => {
    expect(dagenUitleg(3, 1)).toBe(
      'Vanaf 1 dag telt je week mee en loopt je reeks door; bij 3 dagen haal je je plafond.',
    );
    expect(dagenUitleg(3, 2)).toBe(
      'Vanaf 2 dagen telt je week mee en loopt je reeks door; bij 3 dagen haal je je plafond.',
    );
  });
});

describe('het werkwoord in de risico-uitleg volgt het aantal', () => {
  const reden = (open: number, weken: number) => ({ open_mijlpalen: open, weken_over: weken });

  it('bij een verstreken datum', () => {
    expect(risicoUitleg('unreachable', reden(1, 0))).toContain('er staat nog 1 mijlpaal open');
    expect(risicoUitleg('unreachable', reden(3, 0))).toContain('er staan nog 3 mijlpalen open');
    zetTaal('en');
    expect(risicoUitleg('unreachable', reden(1, 0))).toContain('1 milestone is still open');
    expect(risicoUitleg('unreachable', reden(3, 0))).toContain('3 milestones are still open');
  });

  it('bij te veel werk, voor allebei de aantallen los', () => {
    expect(risicoUitleg('unreachable', reden(3, 1))).toContain('Er staan nog 3 mijlpalen open en er is nog 1 week.');
    expect(risicoUitleg('unreachable', reden(1, 2))).toContain('Er staat nog 1 mijlpaal open en er zijn nog 2 weken.');
    zetTaal('en');
    expect(risicoUitleg('unreachable', reden(3, 1))).toContain('3 milestones are still open and there is 1 week left.');
    expect(risicoUitleg('unreachable', reden(1, 2))).toContain('1 milestone is still open and there are 2 weeks left.');
  });
});

describe('de seizoensrecap', () => {
  const recap = (weken: number, mijlpalen: number, schakels: number) =>
    systeemberichtTekst({
      system_event: 'season_recap',
      subject_name: null,
      actor_name: null,
      aantal: null,
      getallen: { weken, mijlpalen, schakels },
      prestatie: null,
      body: 'opgeslagen',
    });

  it('schrijft elk van de drie getallen met zijn eigen enkelvoud', () => {
    expect(recap(1, 1, 1)).toBe(
      'Het seizoen zit erop. Samen hebben jullie 1 week afgerond, 1 mijlpaal gehaald en 1 schakel aan De Ketting toegevoegd.',
    );
    expect(recap(2, 0, 1000)).toBe(
      'Het seizoen zit erop. Samen hebben jullie 2 weken afgerond, 0 mijlpalen gehaald en 1.000 schakels aan De Ketting toegevoegd.',
    );
    zetTaal('en');
    expect(recap(1, 1, 1)).toBe(
      'The season is done. Together you finished 1 week, reached 1 milestone and added 1 link to the Chain.',
    );
  });
});
