import { router } from 'expo-router';
import { useRef, useState } from 'react';

import { ROUTE_AANMELDEN } from '@/modules/auth';
import { bewaarProefplan, PROEFPLAN_BEWAARDAGEN, trekProefplanIn, type ProefplanInvoer } from '@/modules/goals';
import { PlanGevoeligheidsVraag, type Gevoeligheid } from '@/schermen/doel';
import { t } from '@/shared/i18n';
import { Body, Button, Caption, Card, Knoppenrij, Sectie } from '@/shared/ui';

/**
 * Het plan meenemen naar een account — QS8-952.
 *
 * ⚠️ **Er gaat pas iets naar de server na een tik op de bewaarknop**, en die knop bestaat pas na een antwoord op de
 *    gezondheidsvraag. Dezelfde vorm als `/doel/plan` (besluit h16 (a), QS8-965): bij ja is de knop zelf de toestemming.
 */
export function Meenemen({ invoer }: { readonly invoer: ProefplanInvoer }) {
  const [gevoelig, setGevoelig] = useState<Gevoeligheid>(null);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  // ⚠️ Een slot en geen state: twee tikken in dezelfde render zien allebei `bezig === false`.
  const slot = useRef(false);

  async function bewaar() {
    if (slot.current) return;
    slot.current = true;
    setBezig(true);
    setFout(null);
    const uitkomst = await bewaarProefplan(invoer);
    slot.current = false;
    setBezig(false);
    if (uitkomst.ok) router.push(ROUTE_AANMELDEN);
    else setFout(uitkomst.melding);
  }

  /** ⚠️ Eerst intrekken: bewaarde de bezoeker eerder een plan, dan hoort "zonder dit plan" dat ook te betekenen. */
  async function zonder() {
    if (slot.current) return;
    slot.current = true;
    await trekProefplanIn();
    slot.current = false;
    router.push(ROUTE_AANMELDEN);
  }

  return (
    <Card>
      <Sectie kop={t('proefplan.mee_kop')}>
        <Body muted>{t('proefplan.mee_tekst', { dagen: PROEFPLAN_BEWAARDAGEN })}</Body>
        <PlanGevoeligheidsVraag waarde={gevoelig} onKies={setGevoelig} disabled={bezig} />
        {gevoelig === 'ja' ? <Body>{t('proefplan.mee_toestemming')}</Body> : null}
        {fout === null ? null : <Caption danger>{fout}</Caption>}
        <Knoppenrij>
          <Button symbool="account-outline"
            // QS8-1064 (K54): de variant wisselt, dus de tekst staat er met zoveel woorden bij; anders is hij als
            // secundaire knop alleen een symbool.
            metTekst
            variant={gevoelig === 'ja' ? 'secundair' : 'primair'}
            busy={bezig}
            disabled={gevoelig === null}
            onPress={() => void bewaar()}
          >
            {gevoelig === 'ja' ? t('proefplan.mee_knop_ja') : t('proefplan.mee_knop')}
          </Button>
          <Button variant="secundair" disabled={bezig} onPress={() => void zonder()}>
            {t('proefplan.mee_zonder')}
          </Button>
        </Knoppenrij>
      </Sectie>
    </Card>
  );
}
