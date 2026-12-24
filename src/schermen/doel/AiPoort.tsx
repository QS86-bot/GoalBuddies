import { useState } from 'react';
import { View } from 'react-native';

import type { DoelToestemming } from '@/modules/ai';
import { fetchGevoeligheid, type GevoeligAntwoord } from '@/modules/goals';
import { MET_TOESTEMMING } from '@/shared/aitoestemming';
import { t } from '@/shared/i18n';
import { useTheme } from '@/shared/theme';
import { AsyncView, Body, Button, Caption, Card, useAsync } from '@/shared/ui';

import { AiToestemming } from './AiToestemming';
import { Antwoordformulier } from './GevoeligheidsVraag';

/**
 * De enige weg van een bestaand doel naar de AI — QS8-974, besluiten van Quinten van 22-12-2026.
 *
 * Geen antwoord: eerst de vraag. "Nee" en "zeg ik liever niet": de gewone knop. "Ja": alleen de knop met de toestemming.
 *
 * ⚠️ **Elke aanvraag begint hier, ook "Opnieuw".** De toestemming geldt voor één aanvraag, en het antwoord wordt dan vers gelezen.
 *
 * ⚠️ **Titel en antwoord staan vóór de knop.** Wie zijn doel na een "nee" hernoemt, houdt dat "nee" (QS8-980); zo is het te zien.
 *
 * ⚠️ `doelcoach` toetst hetzelfde nog een keer, tegen de database. Dit scherm is de uitleg, dat is de grendel.
 */
export function AiPoort({
  doel,
  knop,
  uitleg,
  onStart,
  onZelf,
}: {
  readonly doel: { readonly id: string; readonly title: string };
  /** De tekst op de gewone knop. */
  readonly knop: string;
  /** Wat er verstuurd wordt, voor bij de toestemming. */
  readonly uitleg: string;
  readonly onStart: (toestemming: DoelToestemming) => void;
  readonly onZelf: () => void;
}) {
  const { data, loading, error, herlaad } = useAsync(async () => ({ antwoord: await fetchGevoeligheid(doel.id) }), [doel.id]);
  const [wijzigen, setWijzigen] = useState(false);
  // Wat hier net bewaard is, gaat vóór wat bij het openen gelezen is: anders staat na een nieuw "ja" de gewone knop er nog even.
  const [bewaard, setBewaard] = useState<GevoeligAntwoord | null>(null);

  return (
    <AsyncView
      loading={loading}
      error={error}
      data={data}
      // Geen antwoord is hier geen lege staat maar de vraag zelf.
      isEmpty={() => false}
      empty={{ title: t('gevoelig.vraag'), body: t('gevoelig.kies_eerst') }}
      onRetry={herlaad}
    >
      {({ antwoord: gelezen }) => {
        const antwoord = bewaard ?? gelezen;
        return antwoord === null || wijzigen ? (
          <Antwoordformulier
            goalId={doel.id}
            onBewaard={(nieuw) => {
              setBewaard(nieuw);
              setWijzigen(false);
            }}
          />
        ) : (
          <Beantwoord
            titel={doel.title}
            antwoord={antwoord}
            knop={knop}
            uitleg={uitleg}
            onStart={onStart}
            onZelf={onZelf}
            onWijzig={() => setWijzigen(true)}
          />
        );
      }}
    </AsyncView>
  );
}

function Beantwoord({
  titel,
  antwoord,
  knop,
  uitleg,
  onStart,
  onZelf,
  onWijzig,
}: {
  readonly titel: string;
  readonly antwoord: GevoeligAntwoord;
  readonly knop: string;
  readonly uitleg: string;
  readonly onStart: (toestemming: DoelToestemming) => void;
  readonly onZelf: () => void;
  readonly onWijzig: () => void;
}) {
  const { afstand } = useTheme();
  return (
    <View style={{ gap: afstand.s }}>
      <Card>
        <Body>{titel}</Body>
        <Caption>{t(`gevoelig.gegeven_${antwoord}`)}</Caption>
        <Button variant="stil" block onPress={onWijzig}>
          {t('gevoelig.wijzigen')}
        </Button>
      </Card>
      {antwoord === 'ja' ? (
        <AiToestemming
          teksten={{
            kop: t('aipoort.kop'),
            uitleg: [uitleg, t('aipoort.waarom'), t('aipoort.bewaren')],
            ja: t('aipoort.ja'),
            nee: t('aipoort.nee'),
          }}
          magVragen
          bezig={false}
          onToestemming={() => onStart(MET_TOESTEMMING)}
          onZelf={onZelf}
        />
      ) : (
        <Button symbool="format-list-checks" variant="primair" block onPress={() => onStart(null)}>
          {knop}
        </Button>
      )}
    </View>
  );
}
