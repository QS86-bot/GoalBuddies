import { useRouter } from 'expo-router';
import { useState } from 'react';

import { useSession } from '@/modules/auth';
import { verwijderTodofoto, type Todofoto } from '@/modules/todos';
import { t } from '@/shared/i18n';
import { useVolgTaal } from '@/shared/i18n/react';
import { AsyncView, Bevestiging, Body, Button, Caption, Pictogramknop, Screen, bevestigingen } from '@/shared/ui';

import { Prikkaart } from './Prikkaart';
import { Speldenlijst } from './Speldenlijst';
import { Speldfoto } from './Speldfoto';
import { useFotoblad, type Blad } from './useFotoblad';

/**
 * Eén foto met zijn actiepunten als spelden — QS8-901.
 *
 * ⚠️ De zin over wie de foto ziet is een belofte; de grendel is de database (0368), getoetst in
 *    `tests/rls/todofoto.test.ts`.
 */
export function Todofotoscherm({ fotoId }: { readonly fotoId: string }) {
  useVolgTaal();
  const { userId } = useSession();
  const scherm = useFotoblad(userId, fotoId);

  return (
    <Screen title={t('todofoto.titel')} terug={{ naar: '/lijst', label: t('lijst.titel') }}>
      <AsyncView
        loading={scherm.loading && scherm.data === undefined}
        error={scherm.error}
        data={scherm.data}
        isEmpty={(blad) => blad === null}
        onRetry={scherm.herlaad}
        empty={{ symbool: 'onbekend', title: t('todofoto.weg_titel'), body: t('todofoto.weg_tekst') }}
      >
        {(blad) => (blad === null || userId === null ? null : <Fotoblad blad={blad} userId={userId} scherm={scherm} />)}
      </AsyncView>
    </Screen>
  );
}

function Fotoblad({ blad, userId, scherm }: { readonly blad: Blad; readonly userId: string; readonly scherm: ReturnType<typeof useFotoblad> }) {
  const { stand, bezig } = scherm;
  const gekozen = stand.soort === 'open' || stand.soort === 'verplaats' ? stand.taakId : null;
  const nummer = blad.spelden.findIndex((s) => s.taakId === gekozen) + 1;

  return (
    <>
      <Caption>{t('todofoto.prive')}</Caption>
      <Body>{stand.soort === 'verplaats' ? t('todofoto.verplaats_uitleg', { n: nummer }) : t('todofoto.tik_uitleg')}</Body>
      {blad.foto.url === null ? (
        <Caption>{t('todofoto.niet_beschikbaar')}</Caption>
      ) : (
        <Speldfoto
          url={blad.foto.url}
          spelden={blad.spelden}
          nieuw={stand.soort === 'nieuw' ? stand.plek : null}
          gekozen={gekozen}
          uit={bezig}
          onTik={scherm.tik}
          onSpeld={scherm.kies}
        />
      )}
      {stand.soort === 'verplaats' ? (
        <Button symbool="close" variant="stil" onPress={scherm.rust}>
          {t('todofoto.annuleren')}
        </Button>
      ) : null}
      {scherm.melding === null ? null : <Caption danger>{scherm.melding}</Caption>}
      {stand.soort === 'nieuw' ? (
        <Prikkaart userId={userId} bezig={bezig} onNieuw={scherm.nieuw} onBestaand={scherm.bestaand} onStop={scherm.rust} />
      ) : null}
      <Speldenlijst
        spelden={blad.spelden}
        gekozen={gekozen}
        bezig={bezig}
        onWissel={scherm.wissel}
        onVerplaats={scherm.verplaats}
        onLosmaken={scherm.losmaken}
      />
      <Verwijderen foto={blad.foto} />
    </>
  );
}

function Verwijderen({ foto }: { readonly foto: Todofoto }) {
  const router = useRouter();
  const [vraagt, setVraagt] = useState(false);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  const weg = async () => {
    setBezig(true);
    const uit = await verwijderTodofoto(foto);
    setBezig(false);
    if (uit.ok) router.replace('/lijst');
    else setFout(uit.melding);
  };

  if (vraagt) {
    return (
      <Bevestiging
        tekst={bevestigingen().todofotoVerwijderen}
        bezig={bezig}
        fout={fout}
        onBevestig={() => void weg()}
        onAnnuleer={() => setVraagt(false)}
      />
    );
  }
  return (
    <Pictogramknop
      glyph="trash-can-outline"
      variant="gevaar"
      tekst={t('todofoto.verwijderen')}
      accessibilityLabel={t('todofoto.verwijderen')}
      onPress={() => setVraagt(true)}
    />
  );
}
