import { useState } from 'react';
import { View } from 'react-native';

import { fetchGroepsdagzetten, type Groepsdagzet, type Groepsdagzetten } from '@/modules/completions';
import { TerugtrekKnop } from '@/schermen/dagzet';
import { opmaaktaal, t } from '@/shared/i18n';
import { useVolgTaal } from '@/shared/i18n/react';
import { space } from '@/shared/theme';
import { toonDatum } from '@/shared/time';
import { Body, Button, Caption, Card, Pictogramknop, Sectie } from '@/shared/ui';

export type DagzettenUitkomst =
  | { readonly staat: 'ok'; readonly pagina: Groepsdagzetten }
  | { readonly staat: 'fout' };

/**
 * De Dagzetten die met deze groep gedeeld zijn, laatste zeven dagen — QS8-956 (V4).
 *
 * ⚠️ **Geen Dagzetten is geen kaart, en nergens staat wie er geen schreef.** Domeinregel 9: een dag overslaan heeft geen
 *    gevolg, dus de groep krijgt er ook geen lege plek van te zien. Daarom geen teller en geen lijst van leden hier.
 */
export function GroepsDagzetten({
  groupId,
  uitkomst,
  onHerlaad,
}: {
  readonly groupId: string;
  readonly uitkomst: DagzettenUitkomst;
  readonly onHerlaad: () => void;
}) {
  useVolgTaal();
  if (uitkomst.staat === 'fout') {
    return (
      <Card nested>
        <Body muted>{t('dagzet.groep_laden')}</Body>
        <Pictogramknop glyph="refresh" accessibilityLabel={t('dagzet.groep_opnieuw')} onPress={onHerlaad} />
      </Card>
    );
  }
  if (uitkomst.pagina.rijen.length === 0) return null;
  // De sleutel laat een ververste eerste pagina de bijgeladen pagina's vervangen; anders stonden er oude rijen onder.
  return <Lijst key={uitkomst.pagina.rijen.map((r) => r.id).join()} groupId={groupId} eerste={uitkomst.pagina} onHerlaad={onHerlaad} />;
}

function Lijst({
  groupId,
  eerste,
  onHerlaad,
}: {
  readonly groupId: string;
  readonly eerste: Groepsdagzetten;
  readonly onHerlaad: () => void;
}) {
  const { pagina, bezig, fout, laadMeer } = useMeer(groupId, eerste);

  return (
    <Card>
      <Sectie symbool="dagzet" kop={t('dagzet.groep_kop')} hulp={t('dagzet.groep_uitleg')}>
        <View style={{ gap: space.blokGap }}>
          {pagina.rijen.map((rij) => (
            <Regel key={rij.id} rij={rij} onHerlaad={onHerlaad} />
          ))}
        </View>
        {fout ? <Caption danger>{t('dagzet.groep_laden')}</Caption> : null}
        {pagina.meer ? (
          <Button variant="stil" busy={bezig} onPress={() => void laadMeer()}>
            {t('dagzet.groep_meer')}
          </Button>
        ) : null}
      </Sectie>
    </Card>
  );
}

function Regel({ rij, onHerlaad }: { readonly rij: Groepsdagzet; readonly onHerlaad: () => void }) {
  return (
    <View style={{ gap: 2 }}>
      <Caption>{t('dagzet.groep_regel', { naam: rij.naam, dag: toonDatum(rij.localDate, opmaaktaal()) })}</Caption>
      <Body>{rij.body}</Body>
      {rij.vanMij ? <TerugtrekKnop dagzetId={rij.id} onKlaar={onHerlaad} /> : null}
    </View>
  );
}

function useMeer(groupId: string, eerste: Groepsdagzetten) {
  const [pagina, setPagina] = useState(eerste);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState(false);

  async function laadMeer() {
    setBezig(true);
    setFout(false);
    try {
      const volgende = await fetchGroepsdagzetten(groupId, pagina.rijen.at(-1)?.id);
      setPagina((nu) => ({ rijen: [...nu.rijen, ...volgende.rijen], meer: volgende.meer }));
    } catch {
      // De datalaag heeft de fout al gemeld; hier hoort alleen de zin op het scherm.
      setFout(true);
    }
    setBezig(false);
  }

  return { pagina, bezig, fout, laadMeer };
}
