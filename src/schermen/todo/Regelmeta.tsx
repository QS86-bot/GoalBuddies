import type { Taak } from '@/modules/todos';
import type { TimeZone } from '@/shared/time';

import { Datumlabel } from './Datumlabel';
import { Omschrijving } from './Omschrijving';

/** Onder de titel van een to-do: de omschrijving (ingeklapt) en het datumlabel. */
export function Regelmeta({ taak, tz }: { readonly taak: Taak; readonly tz: TimeZone | null }) {
  return (
    <>
      {taak.omschrijving === null ? null : <Omschrijving titel={taak.body} tekst={taak.omschrijving} />}
      <Datumlabel taak={taak} tz={tz} />
    </>
  );
}
