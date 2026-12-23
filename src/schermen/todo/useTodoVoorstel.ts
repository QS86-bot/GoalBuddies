import { useEffect, useRef, useState } from 'react';

import { neemTodoVoorstellen, vraagTodoVoorstellen, werkTodoVoorstellenAf, type VoorstelStand } from '@/modules/ai';
import type { AiToestemming } from '@/shared/aitoestemming';
import { t } from '@/shared/i18n';

import { alsRegels, voegVoorstellenToe, type Voorstelregel } from './voorstel-toevoegen';

export type Stand =
  | { readonly fase: 'rust' }
  | { readonly fase: 'vraag' }
  | { readonly fase: 'bezig' }
  | {
      readonly fase: 'voorstellen';
      readonly regels: readonly Voorstelregel[];
      readonly onvolledig: boolean;
      readonly bezig: boolean;
      readonly melding: string | null;
    }
  | { readonly fase: 'mislukt'; readonly melding: string };

/** Samen ruim boven de timeout van de Edge Function; daarna is hij gestrand. */
const RONDES = 30;
const WACHT_MS = 2000;

/** De stand na de aanvraag, of een mislukking. Gooit niet. */
async function haalVoorstellen(tekst: string, toestemming: AiToestemming, leeft: () => boolean): Promise<Stand> {
  const aanvraag = await vraagTodoVoorstellen(tekst, toestemming);
  if (!aanvraag.ok) return { fase: 'mislukt', melding: aanvraag.melding };

  const { jobId, hergebruikt } = aanvraag.waarde;
  const gestart = await werkTodoVoorstellenAf(jobId);
  // ⚠️ Een job die al liep weigert de tweede start, en is dan niet mislukt: gewoon wachten. Een nieuwe job die niet
  //    startte krijgt één blik, want het antwoord kan onderweg verloren zijn terwijl het werk klaar is.
  const rondes = gestart.ok || hergebruikt ? RONDES : 1;

  for (let ronde = 0; ronde < rondes && leeft(); ronde += 1) {
    if (ronde > 0) await new Promise((klaar) => setTimeout(klaar, WACHT_MS));
    const nu = await neemTodoVoorstellen(jobId);
    if (nu.stand !== 'bezig') return naarStand(nu);
  }
  return { fase: 'mislukt', melding: t('todovoorstel.mislukt') };
}

function naarStand(nu: Exclude<VoorstelStand, { stand: 'bezig' }>): Stand {
  if (nu.stand === 'mislukt') return { fase: 'mislukt', melding: nu.melding };
  const { voorstellen, onvolledig } = nu.uitkomst;
  if (voorstellen.length === 0) return { fase: 'mislukt', melding: t('todovoorstel.niets_gevonden') };
  return { fase: 'voorstellen', regels: alsRegels(voorstellen), onvolledig, bezig: false, melding: null };
}

/** Telt op bij het verlaten van het scherm, zodat een laat antwoord zijn beurt kwijt is. */
function useBeurt() {
  const beurtRef = useRef(0);
  useEffect(
    () => () => {
      beurtRef.current += 1;
    },
    [],
  );
  return beurtRef;
}

/**
 * Van tekst naar voorstellen naar taken — QS8-902.
 *
 * ⚠️ `beurtRef` maakt stoppen echt: wie stopt of het scherm verlaat, krijgt een laat antwoord niet alsnog in beeld.
 */
export function useTodoVoorstel({
  userId,
  tekst,
  onKlaar,
}: {
  readonly userId: string | null;
  readonly tekst: string;
  /** Er staan nieuwe taken op de lijst. `verwerkt` is de tekst waar ze uit komen. */
  readonly onKlaar: (verwerkt: string) => void;
}) {
  const [stand, setStand] = useState<Stand>({ fase: 'rust' });
  const beurtRef = useBeurt();
  const verwerkt = useRef('');

  const naar = (nieuw: Stand) => {
    beurtRef.current += 1;
    setStand(nieuw);
  };

  const splits = async (toestemming: AiToestemming) => {
    naar({ fase: 'bezig' });
    const mijn = beurtRef.current;
    verwerkt.current = tekst;
    const uit = await haalVoorstellen(tekst.trim(), toestemming, () => beurtRef.current === mijn);
    if (beurtRef.current === mijn) setStand(uit);
  };

  const wijzig = (id: number, deel: Partial<Voorstelregel>) =>
    setStand((nu) =>
      nu.fase === 'voorstellen'
        ? { ...nu, regels: nu.regels.map((r) => (r.id === id ? { ...r, ...deel } : r)) }
        : nu,
    );

  const voegToe = async () => {
    if (userId === null || stand.fase !== 'voorstellen' || stand.bezig) return;
    setStand({ ...stand, bezig: true, melding: null });
    const mijn = beurtRef.current;
    const { over, toegevoegd, melding } = await voegVoorstellenToe(userId, stand.regels);
    if (toegevoegd > 0) onKlaar(verwerkt.current);
    if (beurtRef.current !== mijn) return;
    // ⚠️ Wat niet gekozen is, blijft staan tot de gebruiker het weggooit, en een melding blijft leesbaar.
    const af = over.length === 0 && melding === null;
    setStand(af ? { fase: 'rust' } : { ...stand, regels: over, bezig: false, melding });
  };

  const vraag = () => naar({ fase: 'vraag' });
  const sluit = () => naar({ fase: 'rust' });
  return { stand, vraag, sluit, splits, wijzig, voegToe };
}
