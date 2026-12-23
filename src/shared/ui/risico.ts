import { getal, t, type Sleutel, tAantal } from '../i18n';
import type { RisicoReden, RisicoStand } from '../standen';

/**
 * De Risico-radar in gewone taal — QS8-93, QS8-94.
 *
 * Puur, zonder renderer. De berekening zelf staat in `herbereken_risico()` in
 * de database (migratie 0051), want die moet draaien bij de rollover én bij elke
 * goedkeuring en er hoort maar één implementatie te zijn. Dit bestand vertaalt
 * de uitkomst; het rekent niets opnieuw uit.
 *
 * ⚠️ **Rood mag hier, en alleen hier.** `shared/theme/tokens.ts` zegt het bij de
 *    kleur zelf: `red` is uitsluitend voor deadline-risico en nooit voor een
 *    gemiste week (domeinregel 7). De Risico-radar is precies waar die kleur
 *    voor bedoeld is — en dan nog alleen bij de zwaarste stand.
 *
 * ⚠️ **Uitsluitend voor de eigenaar.** QS8-94 zegt het met zoveel woorden en
 *    migratie 0050 dwingt het af: `goal_risk` is eigenaar-only. Kopieer deze
 *    labels nooit naar een groepsscherm — een risicostand is een afgeleide van
 *    gemiste weken, en dat is het soort signaal waar domeinregel 7 over gaat.
 */

/** Het label op de kaart. Kort — de uitleg staat achter "waarom?". */
export function risicoLabel(stand: RisicoStand): string {
  return t(`risico.label.${stand}` as Sleutel);
}

/**
 * De kleurrol. Vorm én kleur dragen de betekenis (QS8-94, criterium 2), dus dit
 * gaat altijd samen met een eigen vorm — kleur alleen is onbruikbaar voor wie
 * hem niet onderscheidt.
 */
export function risicoToon(stand: RisicoStand): 'progress' | 'pending' | 'atRisk' | 'neutral' {
  switch (stand) {
    case 'on_track':
      return 'progress';
    case 'at_risk':
      return 'pending';
    case 'behind':
      return 'pending';
    case 'unreachable':
      return 'atRisk';
  }
}

/**
 * Het vormteken naast het label.
 *
 * ⚠️ Vier verschillende vormen en niet vier tinten van hetzelfde. Ongeveer één
 *    op de twaalf mannen ziet rood en groen niet uit elkaar; met alleen kleur is
 *    "op koers" dan niet te onderscheiden van "deadline onhaalbaar", en dat zijn
 *    net de twee die het verst uit elkaar liggen.
 */
export function risicoTeken(stand: RisicoStand): string {
  switch (stand) {
    case 'on_track':
      return '●';
    case 'at_risk':
      return '◐';
    case 'behind':
      return '◑';
    case 'unreachable':
      return '▲';
  }
}

/** Een aantal mét zijn zelfstandig naamwoord: "1 mijlpaal" of "9 mijlpalen". */
function aantal(woord: 'mijlpaal' | 'week', n: number): string {
  return tAantal(`eenheid.${woord}`, n);
}

/**
 * Waarom staat dit doel zo? — QS8-93 criterium 5, QS8-94 criterium 4.
 *
 * ⚠️ De toon is beschrijvend en niet bestraffend. "Je hebt drie van de vier
 *    weken gemist" is waar en het is precies de zin die iemand de app laat
 *    sluiten; "je haalde één van de vier weken" zegt hetzelfde zonder het
 *    verwijt. Dit scherm is privé, maar domeinregel 7 gaat ook over toon.
 *
 * ⚠️ Elke tak controleert of de getallen er zijn. Een doel zonder geschiedenis
 *    heeft geen tempo, en dan hoort er een zin te staan die dát uitlegt in
 *    plaats van een berekening met gaten erin. Er staat een test op die voor
 *    élke stand met een lege onderbouwing eist dat er geen "NaN", "null" of
 *    "undefined" in de tekst staat.
 */
export function risicoUitleg(stand: RisicoStand, reden: RisicoReden | null): string {
  const r = reden ?? {};
  const weken = r.weken_over ?? null;
  const open = r.open_mijlpalen ?? null;
  const bekeken = r.cycli_bekeken ?? null;
  const gehaald = r.cycli_gehaald ?? null;

  if (stand === 'unreachable') {
    if (weken === 0 && open !== null && open > 0) {
      return tAantal('risico.unreachable.datum_is_er', open, { mijlpalen: aantal('mijlpaal', open) });
    }
    if (open !== null && weken !== null) {
      return tAantal('risico.unreachable.te_veel_werk', open, {
        mijlpalen: aantal('mijlpaal', open),
        tijd: tAantal('risico.tijd_over', weken),
      });
    }
    return t('risico.unreachable.kaal');
  }

  if (stand === 'behind') {
    if (bekeken !== null && gehaald !== null && gehaald === 0) {
      return t('risico.behind.niets_afgerond', { weken_bekeken: aantal('week', bekeken) });
    }
    if (bekeken !== null && gehaald !== null && open !== null && weken !== null) {
      return t('risico.behind.tempo', {
        gehaald,
        weken_bekeken: aantal('week', bekeken),
        mijlpalen: aantal('mijlpaal', open),
        weken: aantal('week', weken),
      });
    }
    return t('risico.behind.kaal');
  }

  if (stand === 'at_risk') {
    const vloer = r.vloeraandeel ?? null;
    if (vloer !== null && vloer >= 0.75) {
      return t('risico.at_risk.vloer');
    }
    // ⚠️ **Vóór de tempozin, want die zou hier "je zit nu op 0" zeggen.** Een
    //    tempo van nul betekent sinds 0163 niet meer dat er niets afkwam: het
    //    betekent dat geen énkele week helemaal af kwam. Wie elke week iets
    //    goedgekeurd kreeg, hoort dat te lezen en niet een nul.
    if (r.tempo === 0 && (r.cycli_deels ?? 0) > 0 && bekeken !== null) {
      return t('risico.at_risk.deels', { weken_bekeken: aantal('week', bekeken) });
    }
    if (open !== null && weken !== null && r.benodigd_tempo != null && r.tempo != null) {
      return t('risico.at_risk.tempo', {
        mijlpalen: aantal('mijlpaal', open),
        weken: aantal('week', weken),
        benodigd: getal(r.benodigd_tempo),
        tempo: getal(r.tempo),
      });
    }
    return t('risico.at_risk.kaal');
  }

  // on_track
  if (bekeken === null || bekeken === 0) {
    return t('risico.on_track.geen_geschiedenis');
  }
  // QS8-1008: op koers kan ook met 0 van 1 (behind en at_risk vragen drie cycli). Dan geen teller.
  if (bekeken === 1 && gehaald === 0) {
    return t('risico.on_track.kaal');
  }
  if (gehaald !== null && open !== null && weken !== null) {
    return tAantal('risico.on_track.tempo', bekeken, {
      gehaald,
      weken_bekeken: aantal('week', bekeken),
      mijlpalen: aantal('mijlpaal', open),
      weken: aantal('week', weken),
    });
  }
  return t('risico.on_track.kaal');
}
