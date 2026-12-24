import { useState } from 'react';

import { useProfiel } from '@/modules/auth';
import { beslisVerzoek, fetchOpenstaandeVerzoeken, type Verleden } from '@/modules/buddies';
import { opmaaktaal, t } from '@/shared/i18n';
import { toonKlokDatum, type TimeZone } from '@/shared/time';
import { Body, Button, Caption, Card, Sectie, useAsync, Knoppenrij } from '@/shared/ui';

import type { BeheerContext } from './context';

/**
 * Was deze aanvrager eerder lid van deze groep — QS8-332.
 *
 * ⚠️ **Nuchter en geen `danger`.** Dit is een feit over een geschiedenis en geen fout van de aanvrager; rood eromheen
 *    maakt van de beslislijst een oordeel.
 *
 * ⚠️ **`null` betekent "nooit lid geweest" en levert niets op.** Zou hier een regel staan bij élke aanvrager, dan zegt
 *    hij niets meer; zou hij er alleen staan bij een uitzetting, dan ís zijn aanwezigheid het oordeel (migratie 0206).
 */
function EerderLid({ eerder, tz }: { readonly eerder: Verleden | null; readonly tz: TimeZone | null }) {
  if (eerder === null) return null;
  const datum = eerder.op !== null && tz !== null ? toonKlokDatum(eerder.op, tz, opmaaktaal()) : '';
  if (datum === '' || eerder.soort === 'eerder_lid') return <Caption>{t('ontdek.eerder_lid')}</Caption>;
  return (
    <Caption>
      {eerder.soort === 'verwijderd' ? t('ontdek.eerder_verwijderd', { datum }) : t('ontdek.eerder_vertrokken', { datum })}
    </Caption>
  );
}

/**
 * De openstaande aanvragen — QS8-231.
 *
 * ⚠️ **`fn` is `null` zolang je geen beheerder bent**: `group_join_requests_select` laat een gewoon lid niets zien, dus
 *    zonder die voorwaarde zou elk lid een lege lijst ophalen die nooit iets kan bevatten. Deze kaart wordt alleen aan een
 *    beheerder getoond, dus hier is de voorwaarde er altijd; hij staat in de aanroeper.
 *
 * ⚠️ **Beslist-zijn is afgeleid en geen tweede kopie van de lijst.** Zou de lijst in eigen state staan en uit dit antwoord
 *    geseed worden, dan is er een moment waarop de twee uit elkaar lopen.
 */
function useVerzoeken({ groep, meldingen }: BeheerContext) {
  const aanvragen = useAsync(() => fetchOpenstaandeVerzoeken(groep.id), [groep.id]);
  const [beslist, setBeslist] = useState<readonly string[]>([]);
  const [bezig, setBezig] = useState(false);

  async function beslis(requestId: string, naar: 'accepted' | 'declined') {
    setBezig(true);
    meldingen.wis();
    const uitkomst = await beslisVerzoek(requestId, naar);
    setBezig(false);
    if (!uitkomst.ok) {
      meldingen.faal(uitkomst.melding);
      return;
    }
    setBeslist((huidig) => [...huidig, requestId]);
    meldingen.meld(naar === 'accepted' ? t('ontdek.aangenomen') : t('ontdek.afgewezen'));
  }
  return { aanvragen, verzoeken: (aanvragen.data ?? []).filter((v) => !beslist.includes(v.id)), bezig, beslis };
}

/**
 * ⚠️ Een mislukte lading is geen lege lijst (onwrikbare regel 16): zonder deze regel stond er bij een storing "geen
 *    aanvragen" terwijl er wel aanvragen kunnen zijn.
 */
function Fout({ onRetry }: { readonly onRetry: () => void }) {
  return (
    <>
      <Caption danger>{t('laden.kop_mislukt')}</Caption>
      <Button symbool="refresh" variant="stil" onPress={onRetry}>
        {t('laden.opnieuw')}
      </Button>
    </>
  );
}

/**
 * ⚠️ **Deze kaart staat er ook als de groep niet meer vindbaar is.** Wie zich verbergt houdt de aanvragen die al binnen
 *    waren, en dat staat in de bevestigingstekst. Zou de kaart met de schakelaar meeverdwijnen, dan is die belofte niet
 *    waar te maken.
 *
 * ⚠️ **En ze staat er zolang het laden mislukt is (QS8-1023, besluit Quinten 23-12-2026).** Een mislukte lading is een
 *    lege lijst, en bij een groep die niet vindbaar is verdween de kaart dan met fout en al: de beheerder zag niets en
 *    wist niet dat er aanvragen konden zijn.
 */
export function VerzoekenKaart({ ctx }: { readonly ctx: BeheerContext }) {
  const { profiel } = useProfiel();
  const { aanvragen, verzoeken, bezig, beslis } = useVerzoeken(ctx);
  if (verzoeken.length === 0 && aanvragen.error === null && !ctx.groep.ontdekbaar) return null;
  return (
    <Card>
      <Sectie kop={t('ontdek.verzoeken_titel')} hulp={t('ontdek.verzoeken_uitleg')}>
        {aanvragen.error === null ? null : <Fout onRetry={aanvragen.herlaad} />}
        {aanvragen.error === null && !aanvragen.loading && verzoeken.length === 0 ? (
          <Caption>{t('ontdek.verzoeken_leeg')}</Caption>
        ) : null}
        {verzoeken.map((verzoek) => (
          <Card key={verzoek.id}>
            <Body>{verzoek.naam}</Body>
            {/* ⚠️ Alleen voor de zone waarin een datum getoond wordt; zonder profiel de zin zónder datum (regel 7). */}
            <EerderLid eerder={verzoek.eerder} tz={profiel?.tz ?? null} />
            <Body muted>{verzoek.bericht ?? t('ontdek.zonder_bericht')}</Body>
            <Knoppenrij>
              <Button symbool="check" variant="primair" busy={bezig} onPress={() => void beslis(verzoek.id, 'accepted')}>
                {t('ontdek.aannemen')}
              </Button>
              <Button variant="stil" busy={bezig} onPress={() => void beslis(verzoek.id, 'declined')}>
                {t('ontdek.afwijzen')}
              </Button>
            </Knoppenrij>
          </Card>
        ))}
      </Sectie>
    </Card>
  );
}
