import { Fragment, useState, type ReactElement, type ReactNode } from 'react';

import { useSession } from './SessionProvider';

/**
 * Een scherm dat onder account A geladen is, begint opnieuw zodra de sessie van B is — QS8-961.
 *
 * ⚠️ **De navigator houdt schermen gemount, en hun toestand is van wie ze laadde.** Beoordelen
 *    toonde na een wissel de wachtrij van A, omdat niets in dat scherm naar het account keek.
 *    Per scherm een `userId` in de `deps` zetten vergeet het volgende scherm; dit hangt als
 *    `screenLayout` op de navigators en geldt daarom voor elk scherm, ook een nieuw.
 *
 * ⚠️ **Hij toetst het user-id en niet het uitlogbericht.** Een tabblad dat dat bericht mist, gaat
 *    rechtstreeks van A naar B. Het oude scherm verdwijnt in dezelfde render: er is er geen
 *    waarin B's sessie boven A's rijen staat. Zijn effecten worden opgeruimd, dus een antwoord
 *    van A dat nog onderweg was, landt nergens meer.
 *
 * ⚠️ Inloggen vanuit niets begint niet opnieuw: wat zonder account geladen is, is van niemand.
 *    Uitloggen ook niet; pas wie er daarna inlogt, bepaalt of het een ander is.
 */
export function PerAccount({ children }: { readonly children: ReactNode }): ReactElement {
  const { userId } = useSession();
  const [stand, setStand] = useState({ van: userId, beurt: 0 });

  if (userId !== null && userId !== stand.van) {
    setStand({ van: userId, beurt: stand.van === null ? stand.beurt : stand.beurt + 1 });
  }

  return <Fragment key={stand.beurt}>{children}</Fragment>;
}
