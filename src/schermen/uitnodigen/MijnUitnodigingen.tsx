import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { beantwoordGroepsuitnodiging, fetchMijnGroepsuitnodigingen, type Groepsuitnodiging } from '@/modules/buddies';
import { t } from '@/shared/i18n';
import { useVolgTaal } from '@/shared/i18n/react';
import { AsyncView, Button, Caption, Card, Kaartkop, Knoppenrij, Regel, Regellijst, useAsync } from '@/shared/ui';

import { antwoordMelding } from './redenen';

/**
 * De uitnodigingen aan jou — QS8-1065 (K39), migratie 0442. Staat bovenaan de Groepentab.
 *
 * ⚠️ Er is geen push en geen mail: dit is de enige plek waar de ontvanger ze ziet.
 * ⚠️ Per uitnodiging de groepsnaam en de voornaam, en verder niets.
 * ⚠️ Zonder uitnodiging en zonder melding staat er niets: een lege kaart boven ieders groepen zegt niets.
 */
export function MijnUitnodigingen({ onAangenomen }: { readonly onAangenomen: () => void }) {
  useVolgTaal();
  const { data, loading, error, herlaad } = useAsync(() => fetchMijnGroepsuitnodigingen(), []);
  useHerlaadBijFocus(herlaad);
  const antwoorden = useAntwoorden(herlaad, onAangenomen);

  const niets = data !== undefined && data.length === 0 && !error && antwoorden.fout === null;
  if (niets) return null;

  return (
    <Card>
      <Kaartkop symbool="groep">{t('groepsuitnodiging.inbox_titel')}</Kaartkop>
      {antwoorden.fout === null ? null : <Caption danger>{antwoorden.fout}</Caption>}
      <AsyncView
        loading={loading}
        error={error}
        data={data}
        isEmpty={(rijen) => rijen.length === 0}
        onRetry={herlaad}
        empty={{ title: t('groepsuitnodiging.inbox_leeg_titel'), body: t('groepsuitnodiging.inbox_leeg_tekst') }}
      >
        {(rijen) => <Uitnodigingen rijen={rijen} antwoorden={antwoorden} />}
      </AsyncView>
    </Card>
  );
}

/** De tab blijft staan; bij terugkeer opnieuw lezen. De eerste focus is de mount en die laadt al. */
function useHerlaadBijFocus(herlaad: () => void) {
  const eerste = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (eerste.current) eerste.current = false;
      else herlaad();
    }, [herlaad]),
  );
}

function useAntwoorden(herlaad: () => void, onAangenomen: () => void) {
  const router = useRouter();
  const [bezig, setBezig] = useState<string | null>(null);
  const [fout, setFout] = useState<string | null>(null);

  async function antwoord(id: string, ja: boolean) {
    setBezig(id);
    setFout(null);
    const uitkomst = await beantwoordGroepsuitnodiging(id, ja);
    setBezig(null);
    herlaad();
    if (!uitkomst.ok) {
      setFout(antwoordMelding(uitkomst.reden));
      return;
    }
    if (!ja) return;
    onAangenomen();
    if (uitkomst.groupId !== null) router.push(`/groep/${uitkomst.groupId}`);
  }

  return { bezig, fout, antwoord };
}

function Uitnodigingen({
  rijen,
  antwoorden,
}: {
  readonly rijen: readonly Groepsuitnodiging[];
  readonly antwoorden: ReturnType<typeof useAntwoorden>;
}) {
  return (
    <Regellijst>
      {rijen.map((rij) => (
        <Regel
          key={rij.id}
          markering={{ soort: 'leeg' }}
          titel={rij.groepsnaam}
          omschrijving={t('groepsuitnodiging.van', { naam: rij.uitnodigerVoornaam })}
          acties={
            <Knoppenrij>
              <Button
                busy={antwoorden.bezig === rij.id}
                disabled={antwoorden.bezig !== null}
                accessibilityLabel={t('groepsuitnodiging.ja_voor', { groep: rij.groepsnaam })}
                onPress={() => void antwoorden.antwoord(rij.id, true)}
              >
                {t('groepsuitnodiging.ja')}
              </Button>
              <Button
                variant="stil"
                disabled={antwoorden.bezig !== null}
                accessibilityLabel={t('groepsuitnodiging.nee_voor', { groep: rij.groepsnaam })}
                onPress={() => void antwoorden.antwoord(rij.id, false)}
              >
                {t('groepsuitnodiging.nee')}
              </Button>
            </Knoppenrij>
          }
        />
      ))}
    </Regellijst>
  );
}
