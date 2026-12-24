import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';
import { groepInhoud } from '../../src/schermen/groep/inhoud';
import { en } from '../../src/shared/i18n/en';
import { nl } from '../../src/shared/i18n/nl';

/**
 * De rij "Op deze pagina" en de kop "Jouw groep" — QS8-778 (besluit Quinten 20-11-2026, optie A).
 *
 * ⚠️ **De belofte is dat de rij niets noemt wat er niet staat, en niets weglaat wat er wel staat.** Een rij die in
 *    een beschermde groep het klassement noemt, belooft een onderdeel dat een lid daar nooit krijgt (A41, A54:
 *    `groep_klassement()` en `groep_helden()` geven er nul rijen). De rij, de kop en de onderdelen staan in één
 *    scherm en in één helper; deze test legt ze naast elkaar.
 *
 * IJKING — met de hand, 20-11-2026 (en voor het klassement 22-11-2026, A57):
 *   A  `...(stand.helden ? ... : [])` in `inhoud.ts` altijd laten tonen -> rood: 'geen helden zonder open groep'
 *   B  `helden: s.groep.zichtbaarheid === 'open'` in de pagina op `true` -> rood: 'de pagina geeft open door'
 *   F  `klassement:` in de pagina weer aan `s.groep.zichtbaarheid === 'open'` hangen -> rood: 'klassement hangt aan de lijst'
 *   C  `'groepdetail.nu_kop'` uit de helper halen (QS8-1066: was `groepdetail.gesprek`) -> rood: 'elk genoemd onderdeel staat op de pagina' (volledigheid)
 *   D  `groepdetail.titel_naam` uit de kop halen -> rood: 'kop'
 *   E  `&& !isTeamgroep(s.groep)` bij de rij weg -> rood: 'een teamgroep is nooit open'
 *   G  `isTeamgroep(s.groep) ? null :` voor `GroepstakenKaart` weg -> rood: 'een teamgroep krijgt geen kaart …'
 */
const pagina = zonderCommentaar(readFileSync(join(__dirname, '../../app/groep/[id].tsx'), 'utf8'));

describe('Groepspagina: de rij noemt wat er in deze groep staat', () => {
  it('beschermd zonder klassement: geen klassement en geen helden', () => {
    const rij = groepInhoud({ klassement: false, helden: false, kanUitnodigen: true, dagzetten: false });
    expect(rij).not.toContain('klassement.kop');
    expect(rij).not.toContain('groepshelden.kop');
    expect(rij).toEqual(['groepdetail.nu_kop', 'ketting.kop', 'groepskaart.uitnodigen', 'groepscherm.wie_meedoen']);
  });

  it('beschermd mét klassement (A57): het klassement staat er en de helden niet', () => {
    expect(groepInhoud({ klassement: true, helden: false, kanUitnodigen: true, dagzetten: false })).toEqual([
      'groepdetail.nu_kop',
      'ketting.kop',
      'groepskaart.uitnodigen',
      'groepscherm.wie_meedoen',
      'klassement.kop',
    ]);
  });

  it('open zonder klassement: de helden staan er en het klassement niet', () => {
    const rij = groepInhoud({ klassement: false, helden: true, kanUitnodigen: true, dagzetten: false });
    expect(rij).toContain('groepshelden.kop');
    expect(rij).not.toContain('klassement.kop');
  });

  it('open met klassement: beide staan er, in de volgorde waarin de kaarten op de pagina staan', () => {
    expect(groepInhoud({ klassement: true, helden: true, kanUitnodigen: true, dagzetten: false })).toEqual([
      'groepdetail.nu_kop',
      'ketting.kop',
      'groepskaart.uitnodigen',
      'groepscherm.wie_meedoen',
      'klassement.kop',
      'groepshelden.kop',
    ]);
  });

  it('zonder deelbare uitnodiging staat Uitnodigen er niet', () => {
    expect(groepInhoud({ klassement: true, helden: true, kanUitnodigen: false, dagzetten: false })).not.toContain('groepskaart.uitnodigen');
  });

  it('elk genoemd onderdeel is een kop op de pagina zelf, en elke kop heeft zijn plek in de rij', () => {
    const alle = groepInhoud({ klassement: true, helden: true, kanUitnodigen: true, dagzetten: true });
    for (const sleutel of alle) {
      // Geen eigen kop op de pagina: Uitnodigen is de knop in de Groepskaart (een andere component), en de kop van
      // de Ketting tekent `Ketting`.
      if (['groepskaart.uitnodigen', 'ketting.kop', 'dagzet.groep_kop', 'groepdetail.nu_kop'].includes(sleutel)) continue;
      expect(pagina, sleutel).toMatch(new RegExp(`t\\('${sleutel.replace('.', '\\.')}'\\)`));
    }
    // Volledigheid: de koppen die de pagina zelf tekent staan alle in de rij.
    for (const kop of ['groepscherm.wie_meedoen', 'groepdetail.nu_kop', 'klassement.kop', 'groepshelden.kop']) {
      expect(alle, kop).toContain(kop);
    }
    // QS8-1066 (K34): de kop "Nu" tekent `NuBlok`, en de pagina tekent `NuBlok` vóór De Ketting.
    const nu = zonderCommentaar(readFileSync(join(__dirname, '../../src/schermen/groep/NuBlok.tsx'), 'utf8'));
    expect(nu).toMatch(/t\('groepdetail\.nu_kop'\)/);
    expect(pagina).toMatch(/<NuBlok[\s\S]*?<Ketting /);
  });

  it('de Dagzetten staan in de rij als er een gedeeld is, op de plek van de kaart, en anders nergens (QS8-956)', () => {
    expect(groepInhoud({ klassement: true, helden: false, kanUitnodigen: false, dagzetten: true })).toEqual([
      'groepdetail.nu_kop', 'ketting.kop', 'groepscherm.wie_meedoen', 'dagzet.groep_kop', 'klassement.kop',
    ]);
    expect(pagina).toMatch(/dagzetten: s\.dagzetten\.staat === 'ok' && s\.dagzetten\.pagina\.rijen\.length > 0/);
    expect(pagina).toMatch(/wie_meedoen[\s\S]*?<GroepsDagzetten[\s\S]*?<KlassementUitnodiging/);
    const kaart = zonderCommentaar(readFileSync(join(__dirname, '../../src/schermen/groep/GroepsDagzetten.tsx'), 'utf8'));
    expect(kaart).toMatch(/t\('dagzet\.groep_kop'\)/);
  });

  it('de Ketting-kaart tekent zijn eigen kop met dezelfde sleutel', () => {
    const ketting = zonderCommentaar(readFileSync(join(__dirname, '../../src/shared/ui/Ketting.tsx'), 'utf8'));
    expect(ketting).toMatch(/t\('ketting\.kop'\)/);
  });

  it('klassement hangt aan de lijst en niet aan de zichtbaarheid, en de uitnodiging staat op de plek van de kaart (A57)', () => {
    // QS8-959: ook de kaart 'niemand' draagt de kop Klassement, dus de rij noemt hem dan ook.
    expect(pagina).toMatch(/klassement: \['lijst', 'niemand'\]\.includes\(\s*klassementPlek\(s\.klassement, s\.groep, s\.beheerder, s\.uitnodigingWeg\),?\s*\)/);
    expect(pagina).toMatch(/=== 'niemand' \?[\s\S]*?<KlassementNiemand \/>[\s\S]*?<GroepsklassementKaart/);
    // MC4: wie er niet in staat, leest waarom. Alleen voor zichzelf.
    expect(pagina).toMatch(/kijkerOntbreekt\([\s\S]*?mijnId\)[\s\S]*?t\('klassement\.jij_niet'\)/);
    expect(pagina).toMatch(/klassementPlek\(s\.klassement, s\.groep, s\.beheerder, s\.uitnodigingWeg\) === 'uitnodiging' \?[\s\S]*?<KlassementUitnodiging[\s\S]*?<GroepsklassementKaart/);
    // De kaart tekent zijn eigen kop met dezelfde sleutel als de rij.
    expect(pagina).toMatch(/t\('klassement\.kop'\)/);
  });

  it('een teamgroep is nooit open voor de heldenrij: daar is nooit een heldenlijst (besluit 22)', () => {
    expect(pagina).toMatch(/helden: s\.groep\.zichtbaarheid === 'open' && !isTeamgroep\(s\.groep\)/);
    // De heldenkaart krijgt dezelfde beslissing als de rij: één regel, niet twee.
    expect(pagina).toMatch(/<HeldenKaart[\s\S]*?open=\{s\.groep\?\.zichtbaarheid === 'open' && !isTeamgroep\(s\.groep\)\}/);
  });

  it('een teamgroep krijgt geen kaart met gedeelde to-do\'s (QS8-1013, besluit V7)', () => {
    expect(pagina.match(/<GroepstakenKaart/g)).toHaveLength(1);
    expect(pagina).toMatch(/isTeamgroep\(s\.groep\) \? null : <GroepstakenKaart/);
  });

  it('de pagina geeft deelbaar door en niet iets vasts', () => {
    expect(pagina).toMatch(/kanUitnodigen:\s*deelbaarBericht\([\s\S]*?\) !== null/);
  });

  it('kop: "Jouw groep" met de naam, "Jouw groep" zolang hij laadt, neutraal als er geen groep is', () => {
    expect(pagina).toMatch(/t\('groepdetail\.titel_naam', \{ naam: stand\.groep\.name \}\)/);
    expect(pagina).toMatch(/stand === undefined\) return t\('groepdetail\.titel'\)/);
    expect(pagina).toMatch(/stand\.groep === null\s*\?\s*t\('groepdetail\.titel_zonder_groep'\)/);
    expect(nl['groepdetail.titel_zonder_groep']).toBe('Groep');
    expect(nl['groepdetail.titel_naam']).toContain('{naam}');
    expect(nl['groepdetail.titel']).toBe('Jouw groep');
    expect(en['groepdetail.titel']).toBe('Your group');
    expect(Object.keys(en)).toContain('groepdetail.inhoud');
  });
});
