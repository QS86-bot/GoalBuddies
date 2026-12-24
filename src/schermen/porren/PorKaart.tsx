import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useSession } from '@/modules/auth';
import { beantwoordPor, fetchMijnPorren, PORANTWOORDEN, zetPorrenGezien, type MijnPor, type Porantwoord } from '@/modules/buddies';
import { t } from '@/shared/i18n';
import { toonNaam } from '@/shared/naam';
import { space } from '@/shared/theme';
import { Avatar, Blokfout, Body, Button, Caption, Card, Knoppenrij, useAsync } from '@/shared/ui';

import { PorAntwoorden } from './PorAntwoorden';

/**
 * De porren die jij kreeg — QS8-928. Alleen de ontvanger ziet dit.
 *
 * ⚠️ Geen porren is geen kaart: een permanente lege kaart op Vandaag leert je eroverheen kijken. Een mislukte lading is
 *    iets anders en krijgt een foutregel met een herstelknop.
 *
 * ⚠️ **Zonder sessie geen aanroep** (QS8-1070). Vandaag wordt heel even getekend vóórdat de routewacht een uitgelogde
 *    bezoeker naar `/aanmelden` stuurt. 📏 Gemeten in de web-export: `rpc/mijn_porren` ging dan uit met alleen de
 *    anon-sleutel en kreeg een 401, bij élk uitgelogd bezoek aan `/`. De andere zoekvragen van Vandaag wachtten al op
 *    `userId`; deze niet.
 */
export function PorKaart() {
  return (
    <>
      <OntvangenPorren />
      <PorAntwoorden />
    </>
  );
}

function OntvangenPorren() {
  const { userId } = useSession();
  const { data, error, herlaad } = useAsync(
    () => (userId === null ? Promise.resolve<readonly MijnPor[]>([]) : fetchMijnPorren()),
    [userId],
  );
  const [weg, setWeg] = useState(false);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  async function gezien() {
    setBezig(true);
    setFout(null);
    try {
      await zetPorrenGezien((data ?? []).map((p) => p.id));
      setWeg(true);
    } catch (e) {
      setFout(e instanceof Error ? e.message : t('porren.mislukt'));
    } finally {
      setBezig(false);
    }
  }

  // K28: binnen de foutbundel van Vandaag zegt de bundel het, met één knop die alles opnieuw laadt.
  if (error !== null && error !== undefined) return <Blokfout inKaart kop={t('porren.laden_mislukt')} onOpnieuw={herlaad} />;
  if (weg || data === undefined || data.length === 0) return null;

  return (
    <Card>
      {data.map((por) => (
        <Regel key={por.id} por={por} />
      ))}
      <Button variant="stil" block disabled={bezig} onPress={() => void gezien()}>
        {t('porren.gezien_knop')}
      </Button>
      {fout === null ? null : <Caption danger>{fout}</Caption>}
    </Card>
  );
}

/**
 * Eén por, met de twee antwoorden van K40 (QS8-1066, besluit Quinten 24-12-2026). Beide zijn positief en vast; er is geen
 * vrije tekst, dus een antwoord kan geen tegenslag vertellen. Alleen de gever ziet het.
 */
function Regel({ por }: { readonly por: MijnPor }) {
  const naam = toonNaam(por.display_name);
  const [verstuurd, setVerstuurd] = useState(false);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  async function antwoord(a: Porantwoord) {
    setBezig(true);
    setFout(null);
    const uitkomst = await beantwoordPor(por.id, a);
    setBezig(false);
    if (uitkomst.ok) setVerstuurd(true);
    else setFout(uitkomst.melding);
  }

  return (
    <View style={styles.blok}>
      <View style={styles.regel}>
        <Avatar name={naam} url={por.avatar_url} size={32} />
        <View style={styles.tekst}>
          <Body>{t('porren.ontvangen', { naam })}</Body>
        </View>
      </View>
      {verstuurd ? (
        <Caption>{t('porren.antwoord_verstuurd')}</Caption>
      ) : (
        <>
          <Knoppenrij>
            {PORANTWOORDEN.map((a) => (
              <Button
                key={a}
                variant="secundair"
                disabled={bezig}
                accessibilityLabel={t('porren.antwoord_label', { naam, antwoord: t(`porren.antwoord.${a}`) })}
                onPress={() => void antwoord(a)}
              >
                {t(`porren.antwoord.${a}`)}
              </Button>
            ))}
          </Knoppenrij>
          <Caption>{t('porren.antwoord_uitleg', { naam })}</Caption>
        </>
      )}
      {fout === null ? null : <Caption danger>{fout}</Caption>}
    </View>
  );
}

const styles = StyleSheet.create({
  blok: { gap: space.blokGap / 2 },
  regel: { flexDirection: 'row', alignItems: 'center', gap: space.blokGap },
  tekst: { flex: 1 },
});
