import { useRouter } from 'expo-router';
import { useMemo, useRef, useState } from 'react';

import { onvolledigMelding, pasPlanToe } from '@/modules/ai';
import { useProfiel, useSession, userClock } from '@/modules/auth';
import {
  categorieLabels,
  naEenNieuwDoel,
  sjabloonRijen,
  sjabloonTeksten,
  zoekSjablonen,
  type Sjabloon,
} from '@/modules/goals';
import { opmaaktaal, t } from '@/shared/i18n';
import { useVolgTaal } from '@/shared/i18n/react';
import { kapAf } from '@/shared/tekst';
import { addDays, localDateIn, now, toonDatum, type IsoDate } from '@/shared/time';
import { Button, Caption, EmptyState, Field, Pictogramknop, Regel, Regellijst, Screen, Knoppenrij, Toelichting } from '@/shared/ui';

/**
 * Kant-en-klare doelen in een lijst met zoekbalk — QS8-934.
 *
 * ⚠️ **Eén tik maakt een gewoon doel via de bestaande route.** `pasPlanToe()` schrijft doel, drie mijlpalen en een
 *    eerste weekdoel met vloer en plafond, precies als het plan van de Doelcoach; daarna gaat het scherm naar dezelfde
 *    vervolgstap (`naEenNieuwDoel()`). Er is geen tweede schrijfpad en geen AI-aanroep.
 */
export default function Sjablonen() {
  useVolgTaal();
  const router = useRouter();
  const { userId } = useSession();
  const { profiel } = useProfiel();
  const [term, setTerm] = useState('');
  const [bezigId, setBezigId] = useState<string | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  // ⚠️ Een slot en geen state: twee tikken in dezelfde render zien allebei `bezigId === null`.
  const slot = useRef(false);

  const lijst = useMemo(() => zoekSjablonen(term), [term]);
  const vandaag = profiel === null ? null : localDateIn(profiel.tz, now());

  async function start(sjabloon: Sjabloon) {
    if (slot.current || !userId || !profiel || vandaag === null) return;
    slot.current = true;
    setBezigId(sjabloon.id);
    setFout(null);
    const uitkomst = await pasPlanToe(userId, sjabloonRijen(sjabloon, vandaag), userClock(profiel), null);
    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      slot.current = false;
      setBezigId(null);
      return;
    }
    router.replace(naEenNieuwDoel(uitkomst.waarde.goalId, onvolledigMelding(uitkomst.waarde) === null));
  }

  return (
    <Screen title={t('sjablonen.titel')} eyebrow={t('sjablonen.eyebrow')} terug={{ naar: '/doelen' }}>
      <Toelichting onderwerp={t('sjablonen.titel')} tekst={t('sjablonen.uitleg')} />
      <Field label={t('sjablonen.zoek')} hint={t('sjablonen.zoek_hint')} value={term} onChangeText={setTerm} />
      {profiel === null ? <Caption>{t('sjablonen.wacht')}</Caption> : null}
      {fout === null ? null : <Caption danger>{fout}</Caption>}
      {lijst.length === 0 ? (
        <GeenResultaat term={term} />
      ) : (
        <Regellijst>
          {lijst.map((s) => (
            <SjabloonRegel
              key={s.id}
              sjabloon={s}
              vandaag={vandaag}
              bezig={bezigId === s.id}
              uit={bezigId !== null || profiel === null}
              onStart={() => void start(s)}
            />
          ))}
        </Regellijst>
      )}
    </Screen>
  );
}

function SjabloonRegel({
  sjabloon,
  vandaag,
  bezig,
  uit,
  onStart,
}: {
  readonly sjabloon: Sjabloon;
  readonly vandaag: IsoDate | null;
  readonly bezig: boolean;
  readonly uit: boolean;
  readonly onStart: () => void;
}) {
  const x = sjabloonTeksten(sjabloon.id);
  return (
    <Regel
      markering={{ soort: 'leeg' }}
      titel={x.titel}
      omschrijving={x.omschrijving}
      meta={
        <>
          <Caption>{categorieLabels()[sjabloon.categorie]}</Caption>
          <Caption>{`${t('plan.vloer')}: ${x.vloer}`}</Caption>
          <Caption>{`${t('plan.plafond')}: ${x.plafond}`}</Caption>
          {vandaag === null ? null : (
            <Caption>{t('sjablonen.streef', { datum: toonDatum(addDays(vandaag, sjabloon.dagen), opmaaktaal()) })}</Caption>
          )}
        </>
      }
      acties={
        <Pictogramknop
          glyph="play"
          accessibilityLabel={t('sjablonen.start_label', { titel: x.titel })}
          laden={bezig}
          disabled={uit}
          onPress={onStart}
        />
      }
    />
  );
}

function GeenResultaat({ term }: { readonly term: string }) {
  const router = useRouter();
  return (
    <>
      <EmptyState
        symbool="zoeken"
        title={t('sjablonen.geen_resultaat_titel')}
        body={t('sjablonen.geen_resultaat_tekst', { term: kapAf(term.trim(), 40) })}
      />
      <Knoppenrij>
        <Button variant="secundair" onPress={() => router.push('/doel/plan')}>
          {t('sjablonen.naar_coach')}
        </Button>
        <Button variant="stil" onPress={() => router.push('/doel/nieuw')}>
          {t('sjablonen.zelf')}
        </Button>
      </Knoppenrij>
    </>
  );
}
