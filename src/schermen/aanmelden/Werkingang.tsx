import { useState } from 'react';

import { bewaarWerkcode } from '@/modules/organisaties';
import { t } from '@/shared/i18n';
import { Button, Caption, Card, Field, Sectie } from '@/shared/ui';

/**
 * De tweede ingang, "Ik kom via mijn werk" — QS8-663. De code wordt alleen
 * onthouden: lid worden kan pas met een sessie en blijft een druk op de knop na
 * de onboarding (`organisaties/pending.ts`).
 *
 * Sinds QS8-1063 (K11 A) zit het blok achter de link "Kom je via je werk?".
 */
export function Werkingang() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="stil" block onPress={() => setOpen((o) => !o)}>
        {t('aanmelden.werk_link')}
      </Button>
      {open ? <Werkblok /> : null}
    </>
  );
}

function Werkblok() {
  const [werkcode, setWerkcode] = useState('');
  const [melding, setMelding] = useState<string | null>(null);

  async function onthoud() {
    setMelding(null);
    const gelukt = await bewaarWerkcode(werkcode);
    setMelding(gelukt ? t('aanmelden.werk_onthouden') : t('organisatie.code_ongeldig'));
  }

  return (
    <Card nested>
      <Sectie kop={t('aanmelden.werk_kop')} toelichting={t('aanmelden.werk_tekst')}>
        <Field
          label={t('organisatie.code_label')}
          value={werkcode}
          onChangeText={setWerkcode}
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder="VYHC-2X9G-SRVH"
          zonderSpraak
          knoppen={
            <Button variant="secundair" onPress={() => void onthoud()}>
              {t('aanmelden.werk_knop')}
            </Button>
          }
        />
        {melding === null ? null : <Caption muted={false}>{melding}</Caption>}
      </Sectie>
    </Card>
  );
}
