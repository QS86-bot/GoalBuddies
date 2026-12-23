import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { ROUTE_AANMELDEN, useSession } from '@/modules/auth';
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

/**
 * De gratis proeftool — QS8-937. Alles leeft in React-state en verdwijnt met het
 * scherm.
 *
 * ⚠️ **Dit scherm roept niets aan en bewaart niets**: geen fetch, geen opslag,
 *    geen AI, geen query in een URL. De knop onderaan gaat naar de constante
 *    `ROUTE_AANMELDEN`, nooit naar een route met wat de bezoeker typte (de
 *    toegangslogs van de host bewaren pad en query). `tests/beloftes/
 *    proefplan-bewaart-niets.test.ts` houdt dat vast.
 *
 * ⚠️ **De CTA belooft niet dat het plan meegaat, want dat doet het niet.**
 *    Zonder opslag is er niets om mee te nemen; de tekst zegt dat eerlijk.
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

      {plan === null ? <Caption>{t('proefplan.leeg')}</Caption> : <Plan plan={plan} />}

      <Caption>{t('proefplan.privacy')}</Caption>
      <Card nested>
        <Body muted>{t('proefplan.eerlijk')}</Body>
        <Button variant="primair" block onPress={() => router.push(ingelogd ? '/doel/plan' : ROUTE_AANMELDEN)}>
          {ingelogd ? t('proefplan.knop_ingelogd') : t('proefplan.knop')}
        </Button>
      </Card>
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

function Plan({ plan }: { readonly plan: ReturnType<typeof maakProefplan> }) {
  const { afstand } = useTheme();
  return (
    <Sectie kop={t('proefplan.plan_kop', { doel: plan.doel })} toelichting={t('proefplan.vloer_uitleg')}>
      {plan.weken.map((w) => (
        <Card key={w.week}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: afstand.m }}>
            <Pictogram naam="doel" betekenis="doel" grootte={32} decoratief />
            <View style={{ flex: 1 }}>
              <Subheading>{t('proefplan.week', { nummer: w.week })}</Subheading>
              <Body>{w.plafondDagen === 1 ? t('proefplan.plafond_een') : t('proefplan.plafond', { aantal: w.plafondDagen })}</Body>
              <Body>{w.vloerDagen === 1 ? t('proefplan.vloer_een') : t('proefplan.vloer', { aantal: w.vloerDagen })}</Body>
            </View>
          </View>
        </Card>
      ))}
    </Sectie>
  );
}
