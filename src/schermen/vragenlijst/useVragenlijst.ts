import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';

import { useProfiel, useSession } from '@/modules/auth';
import {
  beantwoordeVragen,
  eigenGevoelSchoon,
  type GevoelWissen,
  type VragenlijstInvoer,
} from '@/modules/goals';

import { doelenNaVragenlijst } from '../belofte/verwijzingsparameter';

import { useAntwoorden } from './antwoorden';
import { HERKOMST_PARAM, komtVanProfiel } from './herkomst';
import { bewaarAlles, bewaarTussendoor } from './bewaar';
import { eigenTeLang } from './vragen/Gevoel';
import { beginStap, GEVOEL, isVraag, SAMENVATTING, volgendeStap, type Stap } from './stappen';
import { useHeldkeuze } from './useHeldkeuze';

/**
 * De toestand van de vragenlijst: waar je bent, wat je antwoordde, en het bewaren.
 *
 * ⚠️ **Bij elke "Volgende" gaat wat er staat meteen naar het profiel**, zodat wie
 *    halverwege afhaakt zijn antwoorden terugvindt. Een mislukte tussentijdse
 *    bewaring blokkeert niets (offline blijf je niet hangen) maar toont de melding;
 *    alleen "Bewaren en verder" aan het eind moet slagen.
 */
export function useVragenlijst() {
  const router = useRouter();
  const vanProfiel = komtVanProfiel(useLocalSearchParams<Record<string, string | string[]>>()[HERKOMST_PARAM]);
  const { userId } = useSession();
  const { profiel, herlaad } = useProfiel();
  const a = useAntwoorden(profiel);
  const held = useHeldkeuze(userId ?? null);

  // ⚠️ Wat er al stond of al bewaard is: alleen dán is leegmaken een wisopdracht.
  const eerder = useRef({ feeling: profiel?.feeling != null, feeling_own: profiel?.feeling_own != null });
  const wis = (): GevoelWissen => wisUit(a.invoer, eerder.current);
  const { stap, verder, naar, overslaan, vorige } = useStappen(beginStap(beantwoordeVragen(a.invoer)));
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  function volgende() {
    if (userId && isVraag(stap)) {
      void bewaarTussendoor(userId, a.invoer, wis()).then((u) => setFout(u.ok ? null : u.melding));
    }
    eerder.current = onthoud(a.invoer);
    verder();
  }

  async function bewaar() {
    if (!userId) return;
    setBezig(true);
    setFout(null);

    const uitkomst = await bewaarAlles(userId, a.invoer, held.keuze, wis());
    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      setBezig(false);
      return;
    }

    herlaad();
    // ⚠️ Via de vaste ingang op Profiel terug naar Profiel, zonder de verwijzing naar
    //    de belofte — QS8-817, besluit Quinten (ii). Zie `./herkomst.ts`.
    if (vanProfiel) return router.replace('/profiel');
    // ⚠️ Naar de doelen en niet naar Vandaag: wie net verteld heeft waar hij zich op
    //    wil richten, hoort meteen bij de plek te komen waar hij dat vastlegt.
    // ⚠️ Met de parameter van QS8-762: alleen zo, direct na het afronden, kan de
    //    doelenlijst naar de weekbelofte wijzen. Ze schrijft niets.
    router.replace(doelenNaVragenlijst());
  }

  return {
    ...a,
    held,
    profiel,
    stap,
    bezig,
    fout,
    // ⚠️ Ook op de samenvatting: daar is je eigen tekst sinds QS8-1036 ook te wijzigen.
    geblokkeerd: (stap === GEVOEL || stap === SAMENVATTING) && eigenTeLang(a.invoer.feeling_own ?? null),
    volgende,
    vorige,
    naar,
    overslaan,
    bewaar,
  };
}

/**
 * Waar je bent, en waar "Volgende", "Vorige" en "Overslaan" heen gaan.
 *
 * ⚠️ QS8-1036, V3 (b): wie vanaf de samenvatting naar zijn held gaat, komt na de laatste heldenvraag direct terug op
 *    de samenvatting (`volgendeStap()`).
 */
function useStappen(begin: Stap) {
  const [stap, setStap] = useState<Stap>(begin);
  const vanafSamenvatting = useRef(false);
  return {
    stap,
    verder: () =>
      setStap((s) => {
        const volgende = volgendeStap(s, vanafSamenvatting.current);
        if (volgende === SAMENVATTING) vanafSamenvatting.current = false;
        return volgende;
      }),
    naar: (doel: Stap) => {
      vanafSamenvatting.current = stap === SAMENVATTING;
      setStap(doel);
    },
    overslaan: () => {
      vanafSamenvatting.current = false;
      setStap(SAMENVATTING);
    },
    vorige: () => setStap((s) => Math.max(s - 1, 0)),
  };
}

/** Welke gevoelskolommen nu een waarde dragen. */
function onthoud(invoer: VragenlijstInvoer) {
  return { feeling: (invoer.feeling ?? null) !== null, feeling_own: eigenGevoelSchoon(invoer.feeling_own) !== null };
}

/** Eerder gezet en nu leeg: de gebruiker haalde het bewust weg. */
function wisUit(invoer: VragenlijstInvoer, eerder: { feeling: boolean; feeling_own: boolean }): GevoelWissen {
  const nu = onthoud(invoer);
  return { feeling: eerder.feeling && !nu.feeling, feeling_own: eerder.feeling_own && !nu.feeling_own };
}
