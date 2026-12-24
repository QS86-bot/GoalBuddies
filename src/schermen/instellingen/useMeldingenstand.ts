import { useEffect, useRef, useState } from 'react';

import {
  huidigeMeldingenstand,
  laatstePushWeigering,
  pushTokenOpServer,
  registreerPushToken,
  standMetAbonnement,
  verwijderPushToken,
  zetMeldingenAan,
  zetMeldingenUit,
  type Meldingenstand,
} from '@/modules/notifications';
import type { clientEnv } from '@/lib/env';
import { t } from '@/shared/i18n';

/**
 * Corrigeert de stand bij het openen: toestemming zonder abonnement, of zonder rij
 * op de server, is `uit` en niet `aan` (QS8-117 en QS8-857, zie
 * `standMetAbonnement()`). Alleen lezen, één keer.
 *
 * ⚠️ **Een klik wint van deze lezing** (QS8-857). Drukte de gebruiker al op een
 *    knop voordat de lezing terug was, dan is wat die klik zette nieuwer dan wat
 *    hier binnenkomt. Zonder `gehandeld` zag wie snel op "uitzetten" drukte daarna
 *    weer "aan", terwijl rij en abonnement weg waren.
 */
function useStandMetAbonnement(
  sleutel: ReturnType<typeof clientEnv>['vapidPublicKey'],
  setStand: (stand: Meldingenstand) => void,
  gehandeld: { readonly current: boolean },
): void {
  useEffect(() => {
    let actief = true;
    void standMetAbonnement(huidigeMeldingenstand(sleutel), pushTokenOpServer).then((echt) => {
      if (actief && !gehandeld.current) setStand(echt);
    });
    return () => {
      actief = false;
    };
  }, [sleutel, setStand, gehandeld]);
}

/**
 * De stand van de pushmeldingen en de twee handelingen die hem veranderen.
 *
 * Gedeeld door het meldingenpaneel en de kaart "Hoor het meteen" op Vandaag (QS8-1065). ⚠️ Beide knoppen roepen `zetAan`
 * rechtstreeks aan in hun `onPress`: wat ervoor wacht, haalt de toestemmingsvraag uit de klik (QS8-117).
 */
export function useMeldingenstand(
  userId: string,
  sleutel: ReturnType<typeof clientEnv>['vapidPublicKey'],
) {
  const [stand, setStand] = useState<Meldingenstand>(() => huidigeMeldingenstand(sleutel));
  const [bezig, setBezig] = useState(false);
  const gehandeld = useRef(false);
  useStandMetAbonnement(sleutel, setStand, gehandeld);
  // ⚠️ **De stille kant van QS8-377.** `Pushwacht` registreert bij elke start
  //    opnieuw en heeft geen scherm om iets op te tonen; een melding bij elke
  //    start zou erger zijn dan geen. Mislukte die registratie, dan onthoudt de
  //    datalaag de reden en leest hij hier mee — dit is de plek waar iemand
  //    kijkt als hij zich afvraagt waarom hij niets binnenkrijgt.
  const stilleWeigering = laatstePushWeigering();
  const [fout, setFout] = useState<string | null>(null);
  const [melding, setMelding] = useState<string | null>(null);

  // ⚠️⚠️ **Hier begint de klik, en vóór `zetMeldingenAan()` mag niets staan dat
  //    wacht** (QS8-117). Een `await` ervoor (een sessiecheck, een
  //    analytics-aanroep) haalt `requestPermission()` uit de gebruikersklik, en
  //    dan zegt iOS nee zonder prompt. `tests/render/meldingenpaneel.test.ts`
  //    wordt daar rood van (QS8-858).
  async function zetAan() {
    gehandeld.current = true;
    setBezig(true);
    setFout(null);

    const uitkomst = await zetMeldingenAan(sleutel);
    if (uitkomst.ok) {
      // Pas hierna registreren: nu bestaat het abonnement en heeft
      // `haalToken()` iets te lezen.
      //
      // ⚠️⚠️ **Hier stond `await registreerPushToken(userId); setStand('aan');`,
      //    en dat tweede gebeurde ongeacht de uitkomst** (QS8-377). Het
      //    abonnement in de browser bestond dan wel, maar zonder geregistreerd
      //    token krijgt de gebruiker niets — en het scherm zei "meldingen staan
      //    aan". Dat is de ergste vorm van een ontbrekende error-staat: hij
      //    liegt in plaats van te zwijgen.
      const geregistreerd = await registreerPushToken(userId);
      if (geregistreerd.ok) {
        setStand('aan');
      } else {
        setFout(geregistreerd.melding);
      }
    } else if (uitkomst.reden === 'mislukt') {
      setFout(t('profiel.meldingen_mislukt'));
    } else {
      setStand(uitkomst.reden);
    }

    setBezig(false);
  }

  /**
   * ⚠️ **`stand` wordt hierna met de hand op `uit` gezet en niet opnieuw uit de
   *    browser gelezen.** De toestemming blijft namelijk `granted` — die kan
   *    alleen de gebruiker zelf intrekken in zijn browserinstellingen — dus
   *    `huidigeMeldingenstand()` zou hier `aan` blijven zeggen terwijl er geen
   *    abonnement meer is. Het scherm zou dan liegen over wat de knop net deed.
   */
  async function zetUit() {
    gehandeld.current = true;
    setBezig(true);
    setFout(null);
    setMelding(null);

    const uitkomst = await zetMeldingenUit(verwijderPushToken);
    if (uitkomst.ok) {
      setStand('uit');
      setMelding(t('profiel.meldingen_uit_gelukt'));
    } else {
      setFout(t('profiel.meldingen_uit_mislukt'));
    }

    setBezig(false);
  }

  return { stand, bezig, fout, melding, stilleWeigering, zetAan, zetUit };
}
