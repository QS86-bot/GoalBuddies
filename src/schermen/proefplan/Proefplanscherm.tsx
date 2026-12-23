import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { useSession } from '@/modules/auth';
import {
  dagopties,
  DRUKTES,
  ERVARINGEN,
  maakProefplan,
  proefplanInvoerSchema,
  type Drukte,
  type Ervaring,
} from '@/modules/goals';
import { t } from '@/shared/i18n';
import { useTheme } from '@/shared/theme';
import { Body, Button, Caption, Card, Choice, Field, Pictogram, Sectie, Subheading, Toelichting } from '@/shared/ui';

import { Meenemen } from './Meenemen';
import { Weken } from './Weken';

/**
 * De gratis proeftool — QS8-937. Alles leeft in React-state en verdwijnt met het scherm, tot de bezoeker op de
 * bewaarknop in `Meenemen` tikt (QS8-952).
 *
 * ⚠️ **Dit bestand roept niets aan en bewaart niets**: geen fetch, geen opslag, geen AI, geen query in een URL.
 *    `tests/beloftes/proefplan-bewaart-niets.test.ts` houdt dat vast, en ook dat `Meenemen` de enige uitgang is.
 */
export function Proefplanscherm() {
  const { afstand } = useTheme();
  const { userId } = useSession();
  const [doel, setDoel] = useState('');
  const [dagen, setDagen] = useState('3');
  const [drukte, setDrukte] = useState<Drukte>('gewoon');
  const [ervaring, setErvaring] = useState<Ervaring>('nieuw');

  const uitkomst = useMemo(
    () => proefplanInvoerSchema.safeParse({ doel, dagenPerWeek: Number(dagen), drukte, ervaring }),
    [doel, dagen, drukte, ervaring],
  );
  const plan = uitkomst.success ? maakProefplan(uitkomst.data) : null;
  const ingelogd = userId !== null && userId !== undefined;

  return (
    <View style={{ gap: afstand.l }}>
      <Toelichting onderwerp={t('proefplan.titel')} tekst={t('proefplan.intro')} />
      <Card>
        <Field
          label={t('proefplan.doel_label')}
          value={doel}
          onChangeText={setDoel}
          autoComplete="off"
          autoCorrect={false}
          zonderSpraak
          placeholder={t('proefplan.doel_placeholder')}
        />
        <Keuzes dagen={dagen} setDagen={setDagen} drukte={drukte} setDrukte={setDrukte} ervaring={ervaring} setErvaring={setErvaring} />
      </Card>

      {plan === null ? <Caption>{t('proefplan.leeg')}</Caption> : <Weken kop={t('proefplan.plan_kop', { doel: plan.doel })} weken={plan.weken} />}

      {ingelogd ? (
        <Card nested>
          <Body muted>{t('proefplan.eerlijk')}</Body>
          <Button variant="primair" block onPress={() => router.push('/doel/plan')}>
            {t('proefplan.knop_ingelogd')}
          </Button>
        </Card>
      ) : uitkomst.success ? (
        // ⚠️ De sleutel is de invoer: verandert het plan, dan begint de vraag opnieuw.
        <Meenemen key={JSON.stringify(uitkomst.data)} invoer={uitkomst.data} />
      ) : null}
      <Caption>{ingelogd ? t('proefplan.privacy_ingelogd') : t('proefplan.privacy')}</Caption>
    </View>
  );
}

interface KeuzeProps {
  readonly dagen: string;
  readonly setDagen: (v: string) => void;
  readonly drukte: Drukte;
  readonly setDrukte: (v: Drukte) => void;
  readonly ervaring: Ervaring;
  readonly setErvaring: (v: Ervaring) => void;
}

function Keuzes({ dagen, setDagen, drukte, setDrukte, ervaring, setErvaring }: KeuzeProps) {
  return (
    <>
      <Choice
        label={t('proefplan.dagen_label')}
        opties={dagopties((aantal) => t('proefplan.dagen_optie', { aantal }))}
        waarde={dagen}
        onKies={setDagen}
      />
      <Choice
        label={t('proefplan.drukte_label')}
        opties={DRUKTES.map((waarde) => ({ waarde, label: t(`proefplan.drukte_${waarde}`) }))}
        waarde={drukte}
        onKies={setDrukte}
      />
      <Choice
        label={t('proefplan.ervaring_label')}
        opties={ERVARINGEN.map((waarde) => ({ waarde, label: t(`proefplan.ervaring_${waarde}`) }))}
        waarde={ervaring}
        onKies={setErvaring}
      />
    </>
  );
}
