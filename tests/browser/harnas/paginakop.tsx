/**
 * Het harnas van `tests/browser/paginakop.test.ts` (QS8-1087): de echte `Paginakop`, `Button`, `Pictogramknop` en
 * `Knoppenrij`, op een paar breedtes; 362 is de inhoud van een scherm van 390 (390 min tweemaal 14 marge).
 */
import { createRoot } from 'react-dom/client';
import { View } from 'react-native';

import { t } from '@/shared/i18n';
import { ThemeProvider, useTheme } from '@/shared/theme';
import { Button } from '@/shared/ui/Button';
import { Knoppenrij } from '@/shared/ui/Knoppenrij';
import { Paginakop } from '@/shared/ui/Paginakop';
import { Pictogramknop } from '@/shared/ui/Pictogramknop';

const zoek = <Pictogramknop glyph="magnify" accessibilityLabel={t('groepen.mensen_zoeken')} onPress={() => undefined} />;

/** Zoals `Kopacties` op Groep: klassementen, zoeken en de gevulde hoofdknop met tekst. */
const groepsacties = (
  <Knoppenrij>
    <Button symbool="trophy-outline" variant="stil" onPress={() => undefined}>
      {t('klassementen.titel')}
    </Button>
    {zoek}
    <Button variant="primair" symbool="plus" onPress={() => undefined}>
      {t('groepen.nieuw')}
    </Button>
  </Knoppenrij>
);

/** De breedtes waarop Groep getoetst wordt: van "past ruim niet" tot "past", in het harnaslettertype. */
export const BREEDTES = [280, 300, 330, 362] as const;

function Geval({ id, titel, acties, breed = 362 }: {
  readonly id: string;
  readonly titel: string;
  readonly acties: React.ReactNode;
  readonly breed?: number;
}) {
  return (
    <View testID={`geval-${id}`} style={{ width: breed }}>
      <Paginakop titel={titel} acties={acties} />
    </View>
  );
}

function Vlak() {
  const theme = useTheme();
  return (
    <View testID="vlak" style={{ gap: 40, alignItems: 'flex-start', backgroundColor: theme.colors.bg }}>
      {BREEDTES.map((b) => (
        <Geval key={b} id={`groep-${b}`} titel={t('groepen.titel')} acties={groepsacties} breed={b} />
      ))}
      <Geval id="kort" titel={t('groepen.titel')} acties={zoek} />
      <Geval id="lang" titel={'Een titel die op zichzelf al niet op één regel van dit scherm past'} acties={zoek} />
    </View>
  );
}

createRoot(document.getElementById('root')!).render(
  <ThemeProvider>
    <Vlak />
  </ThemeProvider>,
);
