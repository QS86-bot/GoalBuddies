import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { fetchUitnodigbareGroepen, nodigUitVoorGroep, type UitnodigbareGroep } from '@/modules/buddies';
import { t } from '@/shared/i18n';
import { useVolgTaal } from '@/shared/i18n/react';
import { space } from '@/shared/theme';
import {
  AsyncView,
  Bevestiging,
  bevestigingen,
  Body,
  Button,
  Caption,
  Card,
  Knoppenrij,
  Regel,
  Regellijst,
  Subheading,
  useAsync,
} from '@/shared/ui';

import { uitnodigMelding } from './redenen';

/**
 * Iemand vanaf zijn profiel uitnodigen voor een groep — QS8-1065 (K39), migratie 0442.
 *
 * ⚠️ De groepen komen uit de database (alleen waar je beheerder bent); dit scherm filtert niets. Ophalen gebeurt pas na de tik.
 * ⚠️ Er is geen status per groep: "verstuurd" is het enige antwoord, ook bij een herhaling. Een nee is niet af te lezen.
 */
export function NodigUit({ ontvanger }: { readonly ontvanger: string }) {
  useVolgTaal();
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <Knoppenrij>
        <Button onPress={() => setOpen(true)}>{t('groepsuitnodiging.knop')}</Button>
      </Knoppenrij>
    );
  }
  return <Keuze ontvanger={ontvanger} onSluit={() => setOpen(false)} />;
}

function useVerzenden(ontvanger: string, naVerzenden: () => void) {
  const [vraag, setVraag] = useState<UitnodigbareGroep | null>(null);
  const [bezig, setBezig] = useState<string | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [verstuurd, setVerstuurd] = useState(false);

  async function verstuur(groep: UitnodigbareGroep, bevestigd: boolean) {
    setBezig(groep.groupId);
    setFout(null);
    setVerstuurd(false);
    const uitkomst = await nodigUitVoorGroep(ontvanger, groep.groupId, bevestigd);
    setBezig(null);
    // De lijst was verouderd: de groep ligt nog niet vast, dus eerst de vraag.
    if (!uitkomst.ok && uitkomst.reden === 'needs_confirmation' && !bevestigd) {
      setVraag(groep);
      return;
    }
    setVraag(null);
    if (!uitkomst.ok) {
      setFout(uitnodigMelding(uitkomst.reden));
      return;
    }
    setVerstuurd(true);
    naVerzenden();
  }

  function kies(groep: UitnodigbareGroep) {
    setFout(null);
    setVerstuurd(false);
    if (groep.legtVast) setVraag(groep);
    else void verstuur(groep, false);
  }

  return { vraag, bezig, fout, verstuurd, kies, verstuur, annuleer: () => setVraag(null) };
}

type Verzenden = ReturnType<typeof useVerzenden>;

function Keuze({ ontvanger, onSluit }: { readonly ontvanger: string; readonly onSluit: () => void }) {
  const { data, loading, error, herlaad } = useAsync(() => fetchUitnodigbareGroepen(ontvanger), [ontvanger]);
  const verzenden = useVerzenden(ontvanger, herlaad);

  return (
    <Card>
      <Subheading>{t('groepsuitnodiging.knop')}</Subheading>
      {verzenden.verstuurd ? <Body>{t('groepsuitnodiging.verstuurd')}</Body> : null}
      {verzenden.fout === null ? null : <Caption danger>{verzenden.fout}</Caption>}
      {verzenden.vraag === null ? (
        <AsyncView
          loading={loading}
          error={error}
          data={data}
          isEmpty={(groepen) => groepen.length === 0}
          onRetry={herlaad}
          empty={{ title: t('groepsuitnodiging.leeg_titel'), body: t('groepsuitnodiging.leeg_tekst') }}
        >
          {(groepen) => <Groepen groepen={groepen} verzenden={verzenden} />}
        </AsyncView>
      ) : (
        <Vastleggen groep={verzenden.vraag} verzenden={verzenden} />
      )}
      <Knoppenrij>
        <Button variant="stil" onPress={onSluit}>{t('groepsuitnodiging.sluiten')}</Button>
      </Knoppenrij>
    </Card>
  );
}

function Vastleggen({ groep, verzenden }: { readonly groep: UitnodigbareGroep; readonly verzenden: Verzenden }) {
  return (
    <View style={styles.blok}>
      <Body>{groep.naam}</Body>
      <Bevestiging
        tekst={bevestigingen().uitnodigenLegtVast}
        bezig={verzenden.bezig !== null}
        onBevestig={() => void verzenden.verstuur(groep, true)}
        onAnnuleer={verzenden.annuleer}
      />
    </View>
  );
}

function Groepen({ groepen, verzenden }: { readonly groepen: readonly UitnodigbareGroep[]; readonly verzenden: Verzenden }) {
  return (
    <Regellijst>
      {groepen.map((groep) => (
        <Regel
          key={groep.groupId}
          markering={{ soort: 'leeg' }}
          titel={groep.naam}
          acties={
            <Button
              busy={verzenden.bezig === groep.groupId}
              disabled={verzenden.bezig !== null}
              accessibilityLabel={t('groepsuitnodiging.verstuur_voor', { groep: groep.naam })}
              onPress={() => verzenden.kies(groep)}
            >
              {t('groepsuitnodiging.verstuur')}
            </Button>
          }
        />
      ))}
    </Regellijst>
  );
}

const styles = StyleSheet.create({
  blok: { gap: space.blokGap },
});
