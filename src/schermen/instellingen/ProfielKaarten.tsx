import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { signOut, useProfiel, useSession } from '@/modules/auth';
import { fetchMijnOrganisaties, ORGANISATIE_AANMAKEN_ZICHTBAAR } from '@/modules/organisaties';
import { t } from '@/shared/i18n';
import {
  Accountregel,
  AsyncView,
  Button,
  Caption,
  Card,
  Pictogramknop,
  Sectie,
  knoppenrij,
  useAsync,
} from '@/shared/ui';

/**
 * De kaarten die tot QS8-1038 los op Profiel stonden, nu in hun paneel — besluit Quinten 23-12-2026 (indeling A).
 *
 * ⚠️ **Verhuisd, niet herschreven.** Uitloggen gaat naar Account, de reeks, statistieken en prestaties naar
 *    Je voortgang, en "zo ziet je groep je" en Organisaties naar Privacy en groepen. De beloftes die aan deze
 *    kaarten hingen (QS8-245 uitloggen toont zijn fout, QS8-657 een storing laat de organisatiekaart staan,
 *    QS8-708 het ingelogde account bij Uitloggen) verhuizen mee; de toetsen die het bestand noemden wijzen nu hierheen.
 */

/** De uitleg van de reeks — stond op Profiel (QS8-75); de reeks zelf staat per doel op Vandaag. */
export function ReeksKaart() {
  return (
    <Card>
      <Sectie symbool="reeks" kop={t('profiel.reeks_titel')} toelichting={t('profiel.reeks_uitleg')} />
    </Card>
  );
}


/**
 * Uitloggen — QS8-245.
 *
 * ⚠️ **Waarom dit een component is en geen drie regels in het scherm.** Hier
 *    stond `void signOut()`, en dat gooit de `Uitkomst` weg. `signOut()` bouwt
 *    netjes `auth.fout.uitloggen` op ("Uitloggen lukte niet. Probeer het
 *    opnieuw."), die melding staat in beide catalogi en is op inhoud getest —
 *    en geen enkel scherm liet hem ooit zien. Mislukte het uitloggen, dan
 *    gebeurde er zichtbaar niets en dacht je dat de knop stuk was.
 *
 *    Dat is onwrikbare regel 18 vraag 5: elk schakeltje af, de keten nergens
 *    verbonden. Er was niets kapot te maken, dus geen enkele test kon het zien.
 *    `tests/beloftes/uitkomst-niet-weggooien.test.ts` bewaakt voortaan de hele
 *    klasse in plaats van dit ene geval.
 */
export function Uitloggen() {
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  async function uitloggen() {
    setBezig(true);
    setFout(null);

    const uitkomst = await signOut();

    // ⚠️ Alleen bij een fout terug naar rust. Lukt het wél, dan haalt de
    //    routewacht dit scherm weg en hoort de knop bezig te blijven tot dat
    //    gebeurd is — anders flikkert hij nog even terug naar klikbaar.
    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      setBezig(false);
    }
  }

  return (
    <Card nested>
      <Sectie symbool="uitloggen" kop={t('profiel.uitloggen_kop')} toelichting={t('profiel.uitloggen_uitleg')}>
        <AccountVanProfiel />
        {fout === null ? null : <Caption danger>{fout}</Caption>}
        <Button busy={bezig} onPress={() => void uitloggen()}>
          {t('profiel.uitloggen_knop')}
        </Button>
      </Sectie>
    </Card>
  );
}


/**
 * Je organisaties, met de twee ingangen — QS8-657.
 *
 * ⚠️ Een storing laat de kaart staan met een foutzin en een knop, zoals
 *    `MeldingenIngang`: wegblijven zou "ik zit in geen organisatie" lijken.
 *    De twee knoppen om er een te maken of lid te worden staan er altijd.
 *
 * ⚠️ Bij het hernummeren (20-11-2026) overgezet naar de opbouw van `main`: het
 *    profiel is sinds QS8-754 een rij ingangen, en deze kaart staat daar als
 *    laatste, in dezelfde vorm als de andere.
 */
export function OrganisatieIngang() {
  const router = useRouter();
  // QS8-880: na het archiveren komt de beheerder hier, met één algemene zin. De parameter draagt geen naam.
  const { organisatie } = useLocalSearchParams<{ organisatie?: string }>();
  const { data, loading, error, herlaad } = useAsync(() => fetchMijnOrganisaties(), []);

  return (
    <Card>
      <Sectie symbool="organisaties" kop={t('organisatie.ingang_kop')} toelichting={t('organisatie.ingang_uitleg')}>
        {organisatie === 'gearchiveerd' ? <Caption>{t('organisatie.gearchiveerd_melding')}</Caption> : null}
        <AsyncView
          loading={loading}
          error={error}
          data={data}
          isEmpty={(rijen) => rijen.length === 0}
          onRetry={herlaad}
          empty={{ title: t('organisatie.ingang_kop'), body: t('organisatie.ingang_leeg') }}
        >
          {(rijen) => (
            <View style={styles.keuzes}>
              {rijen.map((organisatie) => (
                <Button
                  key={organisatie.id}
                  variant="secundair"
                  onPress={() => router.push(`/organisatie/${organisatie.id}`)}
                >
                  {organisatie.naam}
                </Button>
              ))}
            </View>
          )}
        </AsyncView>
        <View style={styles.keuzes}>
          {ORGANISATIE_AANMAKEN_ZICHTBAAR ? (
            <Button symbool="plus" variant="stil" onPress={() => router.push('/organisatie/nieuw')}>
              {t('organisatie.ingang_aanmaken')}
            </Button>
          ) : null}
          <Button variant="stil" onPress={() => router.push('/organisatie/deelnemen')}>
            {t('organisatie.ingang_deelnemen')}
          </Button>
        </View>
      </Sectie>
    </Card>
  );
}

/** De ingang naar "zo ziet je groep je" — QS8-750. Het profiel zelf staat bij de route. */
export function GroepsProfielIngang() {
  const router = useRouter();
  const { userId } = useSession();
  if (!userId) return null;
  return (
    <Card>
      <Sectie symbool="zoZietJeGroepJe" kop={t('profiel_ander.titel_zelf')} toelichting={t('profiel_ander.uitleg_zelf')} acties={<Button symbool="eye-outline" onPress={() => router.push(`/mensen/${userId}`)}>{t('profiel_ander.ingang_zelf')}</Button>} />
    </Card>
  );
}

/** De ingang naar je prestaties — QS8-735. Alleen voor jezelf; de inhoud staat bij de route. */
export function PrestatiesIngang() {
  const router = useRouter();
  return (
    <Card>
      <Sectie symbool="prestaties" kop={t('prestaties.ingang_titel')} hulp={t('prestaties.ingang_uitleg')} acties={<Pictogramknop glyph="trophy-outline" accessibilityLabel={t('prestaties.ingang_knop')} onPress={() => router.push('/prestaties')} />} />
    </Card>
  );
}

/** De ingang naar je statistieken — QS8-749. Alleen voor jezelf; de inhoud staat bij de route. */
export function StatistiekIngang() {
  const router = useRouter();
  return (
    <Card>
      <Sectie symbool="statistiek" kop={t('statistiek.ingang_titel')} toelichting={t('statistiek.ingang_uitleg')} acties={<Pictogramknop glyph="chart-line" accessibilityLabel={t('statistiek.ingang_knop')} onPress={() => router.push('/statistiek')} />} />
    </Card>
  );
}

/** Het ingelogde account, in het blok bij Uitloggen — QS8-708. Eigen component, zodat het scherm erboven niet groeit. */
function AccountVanProfiel() {
  const { session } = useSession();
  const { profiel } = useProfiel();
  return (
    <Accountregel
      ingelogd={session !== null}
      naam={profiel?.display_name ?? null}
      adres={session?.user.email ?? null}
    />
  );
}

const styles = StyleSheet.create({
  keuzes: knoppenrij,
});
