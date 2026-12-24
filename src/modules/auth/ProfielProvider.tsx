import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { reportError } from '../../lib/observability';
import { zetTaal } from '../../shared/i18n';

import { fetchProfiel, type Profiel } from './profile';
import type { NaAfronden } from './routewacht';
import { useSession } from './SessionProvider';

/**
 * Het profiel van de ingelogde gebruiker, één keer geladen.
 *
 * ⚠️ Bijna elk scherm heeft dit nodig: de week-startdag en de tijdzone voeden
 *    `currentUserCycle()`, en zonder die twee klopt "deze week" nergens. Zou elk
 *    scherm het zelf ophalen, dan is dat een query per scherm én een kans dat
 *    twee schermen met een verschillende versie rekenen.
 */

interface ProfielContextWaarde {
  readonly profiel: Profiel | null;
  readonly loading: boolean;
  readonly error: unknown;
  /** Na een wijziging: opnieuw laden zodat de hele app meeschuift. */
  readonly herlaad: () => void;
  /** Direct bijwerken na een geslaagde opslag, zonder extra netwerkronde. */
  readonly zetProfiel: (profiel: Profiel) => void;
  /**
   * Waar de routewacht na het in deze sessie afronden van de onboarding heen
   * stuurt — QS8-793. `null` als er niets te sturen is. Zie `bestemmingVoor()`.
   */
  readonly naAfronden: NaAfronden | null;
  /**
   * Het profiel bijwerken ná `rondOnboardingAf()`, in één stap met `naAfronden`.
   *
   * ⚠️⚠️ **Gebruik hier niet `zetProfiel()`, en dat is een gemeten fout en geen
   *    smaak (QS8-793).** Op de web-export kwam de navigatie van het profielscherm
   *    één render ná het profiel binnen. In die render zag de routewacht een
   *    afgerond profiel op `/onboarding/profiel`, stuurde naar `/`, en die replace
   *    won: een nieuw account kwam nooit op de bedoelde volgende stap. Hier gaan
   *    profiel en bestemming in dezelfde batch, dus er is geen render waarin de
   *    wacht het één ziet en het ander niet. De wacht stuurt daarna zelf.
   *
   * ⚠️ **`na: null` zet het profiel zonder bestemming — QS8-805.** Wie met een
   *    uitnodiging, een werkcode of een al gedane toetreding afrondt, gaat eerst naar
   *    zijn groep; dat doet `Uitnodigingswacht`. Een bestemming zou de routewacht daar
   *    tegenin laten sturen (📏 0,1 s in beeld op de web-export). Ook wie alleen komt
   *    helpen krijgt geen bestemming en gaat naar Vandaag.
   */
  readonly zetAfgerondProfiel: (profiel: Profiel, opties: AfrondOpties) => void;
  /** De gebruiker is de onboarding uit, of staat op de vragenlijst: de bestemming is gedaan. Roept de routewacht aan. */
  readonly afrondenVoorbij: () => void;
}

/** Waar de gebruiker na het afronden heen gaat, `null` bij een instap of bij alleen komen helpen. */
export interface AfrondOpties {
  readonly na: NaAfronden | null;
}

const ProfielContext = createContext<ProfielContextWaarde>({
  profiel: null,
  loading: true,
  error: null,
  herlaad: () => undefined,
  zetProfiel: () => undefined,
  naAfronden: null,
  zetAfgerondProfiel: () => undefined,
  afrondenVoorbij: () => undefined,
});

/**
 * Het profiel laden, en bij elke uitkomst weten van wíé die is — QS8-961.
 *
 * ⚠️⚠️ **Alles wat hier naar buiten gaat, is van de huidige gebruiker of het gaat niet.** Er stond
 *    `userId ? profiel : null`, met de uitleg dat een oude rij zo nooit kon doorlekken. Dat klopte
 *    alleen voor uitloggen. Zodra B inlogde was er weer een gebruiker, en kreeg hij het profiel
 *    van A tot het zijne binnen was — en mislukte dat, dan bleef het staan en rekende Vandaag met
 *    de tijdzone en de weekstart van A.
 *
 * ⚠️ Geen `setProfiel(null)` bij een wissel. Dat zou een setState in de effectbody zijn: een render
 *    te laat, en dus één beeld met de verkeerde naam. Afleiden heeft die render niet.
 */
function useGeladenProfiel(userId: string | null, sessieLaadt: boolean) {
  const [profiel, setProfiel] = useState<Profiel | null>(null);
  const [fout, setFout] = useState<{ readonly van: string; readonly fout: unknown } | null>(null);
  /** Voor wie de laatste laadbeurt klaar is, gelukt of niet. */
  const [klaarVoor, setKlaarVoor] = useState<string | null>(null);
  const [teller, setTeller] = useState(0);

  useEffect(() => {
    if (sessieLaadt || !userId) return;

    // Bij een herlaadronde blijft het oude profiel staan tot het nieuwe binnen
    // is. Dat is met opzet: een spinner over data die al klopt, laat de app
    // knipperen bij elke kleine wijziging.
    let levend = true;

    fetchProfiel(userId)
      .then((gevonden) => {
        if (!levend) return;
        setProfiel(gevonden);

        // ⚠️ De taal volgt het profiel zodra dat binnen is — QS8-113.
        //
        //    Alleen als er écht een keuze staat. `locale` is `null` zolang de
        //    gebruiker niets gekozen heeft, en dan blijft de taal gelden die
        //    `_layout` uit het apparaat heeft afgeleid. Zou hier altijd gezet
        //    worden, dan krijgt iemand met een Engelse telefoon bij elke start
        //    Nederlands terug — dat is precies waarom `locale` nullable is.
        if (gevonden?.locale) zetTaal(gevonden.locale);

        setFout(null);
      })
      .catch((reden: unknown) => {
        reportError(reden, 'profile.provider', { user_id: userId });
        if (levend) setFout({ van: userId, fout: reden });
      })
      .finally(() => {
        if (levend) setKlaarVoor(userId);
      });

    return () => {
      levend = false;
    };
  }, [userId, sessieLaadt, teller]);

  const eigen = userId !== null && profiel?.id === userId ? profiel : null;
  const ontbreekt = eigen === null;
  // ⚠️ Is er nog geen profiel, dan telt een herlaadronde als laden: anders blijft de fout staan en
  //    lijkt de herlaadknop niets te doen (QS8-950). Staat er al een profiel, dan geen spinner.
  const herlaad = useCallback(() => {
    if (ontbreekt) setKlaarVoor(null);
    setTeller((n) => n + 1);
  }, [ontbreekt]);

  return {
    profiel: eigen,
    // Zonder gebruiker is er geen profiel, en valt er ook niets te laden.
    loading: sessieLaadt || (userId !== null && klaarVoor !== userId),
    error: fout !== null && fout.van === userId ? fout.fout : null,
    herlaad,
    zetProfiel: useAlleenVanNu(userId, setProfiel),
  };
}

/**
 * Een opslag van A die pas na de wissel terugkomt, mag het profiel van B niet verdringen: dan stond
 * er voor B geen profiel meer, zonder dat er iets laadt.
 */
function useAlleenVanNu(userId: string | null, zet: (profiel: Profiel) => void): (profiel: Profiel) => void {
  const nu = useRef(userId);
  useEffect(() => {
    nu.current = userId;
  }, [userId]);
  return useCallback(
    (nieuw: Profiel) => {
      if (nieuw.id === nu.current) zet(nieuw);
    },
    [zet],
  );
}

export function ProfielProvider({ children }: { readonly children: React.ReactNode }) {
  const { userId, loading: sessieLaadt } = useSession();
  const { profiel, loading, error, herlaad, zetProfiel } = useGeladenProfiel(userId, sessieLaadt);
  // ⚠️ Van wie de bestemming is, en niet alleen of hij er is: zo lekt hij nooit
  //    naar de volgende gebruiker op dit apparaat, zonder setState bij het uitloggen.
  const [bestemming, setBestemming] = useState<{ readonly voor: string; readonly na: NaAfronden } | null>(null);

  const zetAfgerondProfiel = useCallback((afgerond: Profiel, opties: AfrondOpties) => {
    zetProfiel(afgerond);
    if (opties.na !== null) setBestemming({ voor: afgerond.id, na: opties.na });
  }, [zetProfiel]);
  const afrondenVoorbij = useCallback(() => setBestemming(null), []);
  const naAfronden = bestemming !== null && bestemming.voor === userId ? bestemming.na : null;

  const waarde = useMemo<ProfielContextWaarde>(
    () => ({
      profiel,
      loading,
      error,
      herlaad,
      zetProfiel,
      naAfronden,
      zetAfgerondProfiel,
      afrondenVoorbij,
    }),
    [profiel, loading, error, herlaad, zetProfiel, naAfronden, zetAfgerondProfiel, afrondenVoorbij],
  );

  return <ProfielContext.Provider value={waarde}>{children}</ProfielContext.Provider>;
}

export function useProfiel(): ProfielContextWaarde {
  return useContext(ProfielContext);
}
