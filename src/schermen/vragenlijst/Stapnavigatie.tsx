import { View } from 'react-native';

import { t } from '@/shared/i18n';
import { Button, Knoppenrij, Toelichting } from '@/shared/ui';

import { FOCUS, isVraag, SAMENVATTING, type Stap } from './stappen';
import { stijlen } from './stijlen';

interface Props {
  readonly stap: Stap;
  readonly bezig: boolean;
  /** De huidige stap is niet geldig (bijvoorbeeld een te lange tekst). */
  readonly geblokkeerd: boolean;
  readonly onVolgende: () => void;
  readonly onVorige: () => void;
  readonly onOverslaan: () => void;
  readonly onBewaar: () => void;
}

/** Vorige, volgende en overslaan; op de samenvatting "Bewaren en verder". */
export function Stapnavigatie({ stap, bezig, geblokkeerd, onVolgende, onVorige, onOverslaan, onBewaar }: Props) {
  const laatste = stap === SAMENVATTING;

  return (
    <View style={stijlen.knoppen}>
      <Knoppenrij>
        {/* ⚠️ Op de eerste vraag uit en niet weg (QS8-1024, MC 2a): dan staat volgende op elke stap op dezelfde plek. */}
        <Button symbool="arrow-left" variant="stil" disabled={stap === FOCUS} onPress={onVorige}>
          {t('vragenlijst.vorige')}
        </Button>
        {laatste ? (
          <Button symbool="content-save-outline" variant="primair" busy={bezig} onPress={onBewaar}>
            {t('vragenlijst.samenvatting.bewaren')}
          </Button>
        ) : (
          <Button symbool="arrow-right" variant="primair" disabled={geblokkeerd} busy={bezig} onPress={onVolgende}>
            {t('vragenlijst.volgende')}
          </Button>
        )}

        {/* ⚠️ Overslaan staat op elke vraag: wie bij vraag drie besluit dat het genoeg is,
            hoeft niet nog zes schermen door. */}
        {isVraag(stap) ? (
          <Button symbool="view-dashboard-outline" variant="stil" onPress={onOverslaan}>
            {t('vragenlijst.overslaan')}
          </Button>
        ) : null}
      </Knoppenrij>

      {isVraag(stap) ? (
        <Toelichting onderwerp={t('vragenlijst.overslaan')} tekst={t('vragenlijst.alles_overslaan')} />
      ) : null}
    </View>
  );
}
