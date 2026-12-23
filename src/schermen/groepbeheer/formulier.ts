import { useState } from 'react';

import {
  leesGoedkeuringsregel,
  leesSeizoenscadans,
  leesVoertaal,
  type Bewijseis,
  type Goedkeuringsregel,
  type Groep,
  type Seizoenscadans,
  type Voertaal,
} from '@/modules/buddies';
import { CATEGORIEEN, type Categorie } from '@/shared/categorieen';
import type { Weekday } from '@/shared/time';

/**
 * De velden van het groepsformulier.
 *
 * ⚠️ `quorum` is een string en geen getal, want dat is wat een invoerveld oplevert. Een half getypt getal ("1" onderweg
 *    naar "12") mag geen storingsmelding geven; `patchVan()` maakt er pas op het laatste moment een getal van, en het
 *    schema weigert wat er niet doorheen kan.
 *
 * ⚠️ `categorie` en `voertaal` zijn `'geen'` en niet `null`: `Choice` werkt met een waarde en een lege keuze bestaat daar
 *    niet. Zou dit `null` zijn, dan is "nog niet gekozen" niet te onderscheiden van "net leeggemaakt", en dan blijft een
 *    categorie staan die de beheerder weghaalde.
 */
export interface FormulierWaarden {
  readonly naam: string;
  readonly huddledag: Weekday;
  readonly bewijseis: Bewijseis;
  readonly regel: Goedkeuringsregel;
  readonly quorum: string;
  readonly cadans: Seizoenscadans;
  readonly categorie: Categorie | 'geen';
  readonly omschrijving: string;
  readonly voertaal: Voertaal | 'geen';
}

export function beginWaarden(g: Groep): FormulierWaarden {
  return {
    naam: g.name ?? '',
    huddledag: ((g.huddle_day ?? 0) % 7) as Weekday,
    bewijseis: (g.evidence_policy ?? 'note_required') as Bewijseis,
    regel: leesGoedkeuringsregel(g.approval_rule),
    quorum: g.approval_quorum == null ? '' : String(g.approval_quorum),
    cadans: leesSeizoenscadans(g.season_cadence),
    categorie: CATEGORIEEN.includes(g.categorie as Categorie) ? (g.categorie as Categorie) : 'geen',
    omschrijving: g.omschrijving ?? '',
    // ⚠️ `leesVoertaal()` en geen `as Voertaal` (QS8-301): de gegenereerde `string` wordt gelezen, niet weggemoffeld.
    voertaal: leesVoertaal(g.voertaal) ?? 'geen',
  };
}

export type ZetVeld = <K extends keyof FormulierWaarden>(sleutel: K, waarde: FormulierWaarden[K]) => void;

export function useFormulier(g: Groep): { readonly w: FormulierWaarden; readonly zet: ZetVeld } {
  const [w, setW] = useState(() => beginWaarden(g));
  return { w, zet: (sleutel, waarde) => setW((huidig) => ({ ...huidig, [sleutel]: waarde })) };
}
