import { useState } from 'react';
import { View } from 'react-native';

import { fetchGroepstoestemmingen } from '@/modules/buddies';
import {
  dagzetkeuze,
  fetchDagzetVoorkeur,
  fetchGedeeldeDagzetten,
  metGedeelde,
  zetDagzet,
  zetDagzetVoorkeur,
  type Dagzetkeuze,
  type DagZet,
} from '@/modules/completions';
import { TerugtrekKnop } from '@/schermen/dagzet';
import { opmaaktaal, t } from '@/shared/i18n';
import { toonDatum, type IsoDate } from '@/shared/time';
import { Body, Button, Caption, Card, Choice, Field, Pictogramknop, Sectie, useAsync } from '@/shared/ui';

import { styles } from './stijlen';

/** De waarde van "alleen ik" in de keuze. Geen groeps-id, dus nooit te verwarren met een groep. */
const ALLEEN_IK = 'alleen-ik';

/**
 * ⚠️ Meerregelig sinds QS8-1064 (besluit Quinten 24-12-2026): bij tekst 17 paste het voorbeeld niet meer op één regel en
 *    werd het afgekapt. Een `textarea` laat het voorbeeld doorlopen op de volgende regel, op elke breedte. De database
 *    neemt een regeleinde aan (`daily_moves_body_len`, 1 tot 2000 tekens).
 */
function Dagzetveld({ tekst, onTekst }: { readonly tekst: string; readonly onTekst: (t: string) => void }) {
  return <Field label={t('dagzet.vandaag')} value={tekst} onChangeText={onTekst} placeholder={t('dagzet.voorbeeld')} multiline />;
}

/**
 * De Dagzet — QS8-50, met één gekozen groep als lezer sinds QS8-956.
 *
 * ⚠️ Domeinregel 9: nooit punten, nooit goedkeuring. Een dag overslaan heeft geen enkel gevolg — er staat dus ook geen
 *    teller, geen reeks en geen inhaalprikkel.
 *
 * ⚠️ Zonder keuze is een Dagzet privé, ook als de groepen niet geladen konden worden.
 */
export function DagzetBlok({
  userId,
  localDate,
  zetten,
  onKlaar,
}: {
  readonly userId: string;
  readonly localDate: IsoDate | null;
  readonly zetten: readonly DagZet[];
  readonly onKlaar: () => void;
}) {
  const [tekst, setTekst] = useState('');
  const groepen = useDagzetkeuze(userId, localDate);
  const { bezig, fout, bewaar } = useBewaarDagzet({
    userId,
    localDate,
    tekst,
    groepen,
    wis: () => setTekst(''),
    onKlaar,
  });

  return (
    <Card nested>
      <Sectie symbool="dagzet" kop={t('dagzet.titel')} toelichting={t('dagzet.uitleg')}>
        <Dagzetveld tekst={tekst} onTekst={setTekst} />

        <WieLeest groepen={groepen} bezig={bezig} />

        {fout === null ? null : <Caption danger>{fout}</Caption>}

        <Button
          symbool="content-save-outline"
          disabled={tekst.trim() === '' || groepen.laden}
          busy={bezig}
          onPress={() => void bewaar()}
        >
          {t('dagzet.vastleggen')}
        </Button>

        <Zetten
          zetten={metGedeelde(zetten, groepen.gedeeld)}
          keuze={groepen.keuze}
          onKlaar={() => {
            groepen.herlaad();
            onKlaar();
          }}
        />
      </Sectie>
    </Card>
  );
}

/**
 * Wat er te kiezen valt en wat er gekozen is.
 *
 * ⚠️ `gekozen` is wat er op het scherm aan staat, en `null` als er niets aan staat. `lezer` is wat er opgeslagen wordt:
 *    zonder keuze is dat niemand.
 */
function useDagzetkeuze(userId: string, vandaag: IsoDate | null) {
  const [getikt, setGetikt] = useState<string | null>(null);
  const [opnieuwKiezen, setOpnieuwKiezen] = useState(false);
  const { data, loading, error, herlaad } = useAsync(
    userId === '' || vandaag === null
      ? null
      : async () => {
          const [voorkeur, antwoorden, gedeeld] = await Promise.all([
            fetchDagzetVoorkeur(userId),
            fetchGroepstoestemmingen(),
            fetchGedeeldeDagzetten(userId, vandaag),
          ]);
          return { keuze: dagzetkeuze(voorkeur, antwoorden), gedeeld };
        },
    [userId, vandaag],
  );
  const keuze: Dagzetkeuze | null = error === null ? (data?.keuze ?? null) : null;
  const standaard = keuze?.stand === 'gekozen' ? (keuze.groep?.groupId ?? ALLEEN_IK) : null;
  const gekozen = getikt ?? standaard;
  const vraagt = keuze?.stand === 'kiezen' || opnieuwKiezen;

  return {
    keuze,
    /** Van de laatste zeven dagen, ook van vorige week: zo blijft elke gedeelde Dagzet terug te trekken (M8). */
    gedeeld: error === null ? (data?.gedeeld ?? []) : [],
    laden: loading,
    mislukt: error !== null,
    herlaad,
    gekozen,
    lezer: keuze === null || gekozen === null || gekozen === ALLEEN_IK ? null : gekozen,
    kies: setGetikt,
    vraagt,
    vraagOpnieuw: () => setOpnieuwKiezen(true),
    /** Een tik in de vraag is ook de standaard voor de volgende keer; een tik ernaast geldt één keer. */
    nieuweStandaard: vraagt && getikt !== null && getikt !== standaard,
    klaar: () => {
      setGetikt(null);
      setOpnieuwKiezen(false);
      herlaad();
    },
  };
}

type Groepskeuze = ReturnType<typeof useDagzetkeuze>;

function WieLeest({ groepen, bezig }: { readonly groepen: Groepskeuze; readonly bezig: boolean }) {
  const { keuze } = groepen;
  if (groepen.mislukt) {
    return (
      <>
        <Caption danger>{t('dagzet.keuze_laden')}</Caption>
        <Pictogramknop glyph="refresh" accessibilityLabel={t('dagzet.keuze_opnieuw')} onPress={groepen.herlaad} />
      </>
    );
  }
  if (keuze === null) return null;
  if (keuze.stand === 'geen-groep') {
    return <Caption>{t(keuze.kanAan ? 'dagzet.geen_groep_kan_aan' : 'dagzet.geen_groep')}</Caption>;
  }

  const teKiezen = groepen.vraagt ? keuze.groepen : keuze.stand === 'gekozen' && keuze.groep !== null ? [keuze.groep] : [];
  if (teKiezen.length === 0) {
    return (
      <>
        <Caption>{t('dagzet.geen_groep')}</Caption>
        <Button variant="stil" disabled={bezig} onPress={groepen.vraagOpnieuw}>
          {t('dagzet.toch_groep')}
        </Button>
      </>
    );
  }

  return (
    <>
      {groepen.vraagt ? <Body>{t('dagzet.uitleg_groep')}</Body> : null}
      <Choice
        label={t('dagzet.wie_leest')}
        hint={groepen.gekozen === null ? t('dagzet.nog_geen_keuze') : groepen.vraagt ? t('dagzet.keuze_blijft') : undefined}
        opties={[
          ...teKiezen.map((g) => ({ waarde: g.groupId, label: g.naam })),
          { waarde: ALLEEN_IK, label: t('dagzet.alleen_ik') },
        ]}
        waarde={groepen.gekozen ?? ''}
        onKies={groepen.kies}
        disabled={bezig}
      />
      {groepen.vraagt || keuze.groepen.length < 2 ? null : (
        <Button variant="stil" disabled={bezig} onPress={groepen.vraagOpnieuw}>
          {t('dagzet.andere_groep')}
        </Button>
      )}
    </>
  );
}

function Zetten({
  zetten,
  keuze,
  onKlaar,
}: {
  readonly zetten: readonly DagZet[];
  readonly keuze: Dagzetkeuze | null;
  readonly onKlaar: () => void;
}) {
  if (zetten.length === 0) return null;
  const groepen = keuze === null || keuze.stand === 'geen-groep' ? [] : keuze.groepen;

  return (
    <View style={styles.zetten}>
      {zetten.map((zet) => {
        const groupId = zet.group_id ?? null;
        const groep = groepen.find((g) => g.groupId === groupId);
        return (
          <View key={zet.id} style={styles.zet}>
            <Caption>{toonDatum(zet.local_date, opmaaktaal())}</Caption>
            <Body>{zet.body}</Body>
            {/* Zolang de keuze niet geladen is, is niet te zeggen of de groep hem nu ziet; dan staat er niets. */}
            {groupId === null || keuze === null ? null : (
              <Caption>{groep === undefined ? t('dagzet.gedeeld_rust') : t('dagzet.gedeeld_met', { groep: groep.naam })}</Caption>
            )}
            {groupId === null ? null : <TerugtrekKnop dagzetId={zet.id} onKlaar={onKlaar} />}
          </View>
        );
      })}
    </View>
  );
}

function useBewaarDagzet(a: {
  readonly userId: string;
  readonly localDate: IsoDate | null;
  readonly tekst: string;
  readonly groepen: Groepskeuze;
  readonly wis: () => void;
  readonly onKlaar: () => void;
}) {
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  async function bewaar() {
    if (!a.localDate) return;
    setBezig(true);
    setFout(null);
    const { lezer, nieuweStandaard } = a.groepen;

    const uitkomst = await zetDagzet(a.userId, { body: a.tekst, weekly_goal_id: null, group_id: lezer }, a.localDate);
    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      setBezig(false);
      return;
    }

    // ⚠️ Pas ná de Dagzet: een voorkeur zonder Dagzet zou een keuze bewaren die de gebruiker niet zag slagen.
    const bewaard = nieuweStandaard ? await zetDagzetVoorkeur(lezer) : null;
    if (bewaard !== null && !bewaard.ok) setFout(t('dagzet.keuze_mislukt'));
    a.wis();
    a.groepen.klaar();
    a.onKlaar();
    setBezig(false);
  }

  return { bezig, fout, bewaar };
}
