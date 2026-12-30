import { useState } from 'react';
import { View } from 'react-native';

import { fetchMeldingenOver, meldredenLabels, meldZinTerug, type Meldreden } from '@/modules/buddies';
import { t } from '@/shared/i18n';
import { Button, Caption, Meldpaneel, useAsync } from '@/shared/ui';

import { BlokkeerKnop } from '../profiel';

/**
 * "Meld deze zin" onder een zin terug op je eigen weekkaart — QS8-1073, migratie 0452.
 *
 * Besluiten van Quinten, 30-12-2026 (V1 tot V3):
 * - Vóór het versturen staat er wie de zin leest: een beheerder van je groep, of anders wij.
 * - Na het melden verdwijnt de zin meteen. `onGemeld` haalt hem weg uit de kaart, en de database geeft hem daarna ook
 *   niet meer terug (`bevestigingen_van_mijn_weken()`). De naam blijft staan.
 * - Daarna vraagt de kaart "Ook blokkeren?", met dezelfde knop en dezelfde bevestiging als op een profiel.
 *
 * ⚠️ De uitleg zegt niet dat de melding anoniem is. Alleen de eigenaar van de week kan een zin terug melden, dus wie
 *    beoordeelt weet wie het was. De schrijver ziet het nooit, en dat zegt de tekst wel.
 */
export function ZinMelden({
  approvalId,
  naam,
  onGemeld,
}: {
  readonly approvalId: string;
  readonly naam: string;
  readonly onGemeld: (onderwerp: string | null) => void;
}) {
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <Button variant="stil" accessibilityLabel={t('zin_melden.knop_label', { naam })} onPress={() => setOpen(true)}>
        {t('zin_melden.knop')}
      </Button>
    );
  }
  return <Formulier approvalId={approvalId} onDicht={() => setOpen(false)} onGemeld={onGemeld} />;
}

function Formulier({
  approvalId,
  onDicht,
  onGemeld,
}: {
  readonly approvalId: string;
  readonly onDicht: () => void;
  readonly onGemeld: (onderwerp: string | null) => void;
}) {
  const { data: over } = useAsync(() => fetchMeldingenOver(), []);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const redenen = Object.entries(meldredenLabels()).map(([waarde, label]) => ({ waarde, label }));

  async function verstuur(reden: string, toelichting: string) {
    setBezig(true);
    setFout(null);
    const uit = await meldZinTerug(approvalId, reden as Meldreden, toelichting);
    setBezig(false);
    if (!uit.ok) return setFout(uit.melding);
    onGemeld(uit.waarde.onderwerp);
  }

  return (
    <Meldpaneel
      redenen={redenen}
      bezig={bezig}
      fout={fout}
      over={over ?? null}
      uitleg={{ tekst: t('zin_melden.uitleg'), toelichtingHint: t('zin_melden.toelichting_hint') }}
      onVerstuur={(reden, toelichting) => void verstuur(reden, toelichting)}
      onAnnuleer={onDicht}
    />
  );
}

/**
 * Wat er na het melden op de plek van de zin staat: de bevestiging en "Ook blokkeren?" (V3).
 *
 * ⚠️ Zonder `onderwerp` (een server die hem niet meegeeft) blijft alleen de bevestiging staan. Blokkeren kan dan nog
 *    via het profiel; een knop zonder id zou niets doen.
 */
export function ZinGemeld({ onderwerp, naam }: { readonly onderwerp: string | null; readonly naam: string }) {
  const [klaar, setKlaar] = useState(false);
  return (
    <View accessibilityLiveRegion="polite">
      <Caption>{t('zin_melden.gemeld')}</Caption>
      {onderwerp === null || klaar ? null : (
        <>
          <Caption>{t('zin_melden.ook_blokkeren')}</Caption>
          <BlokkeerKnop userId={onderwerp} naam={naam} />
          <Button variant="stil" onPress={() => setKlaar(true)}>
            {t('zin_melden.niet_nu')}
          </Button>
        </>
      )}
    </View>
  );
}
