import { useState } from 'react';
import { Pressable } from 'react-native';

import { t } from '@/shared/i18n';
import { Caption } from '@/shared/ui';

/**
 * De omschrijving onder een to-do: ingeklapt op een regel, een tik opent hem.
 *
 * ⚠️ Afkappen gebeurt door `numberOfLines` en niet door de tekst te knippen: een
 *    knip op een UTF-16-grens maakt van een emoji een vervangingsteken.
 */
export function Omschrijving({ titel, tekst }: { readonly titel: string; readonly tekst: string }) {
  const [open, setOpen] = useState(false);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityLabel={t(open ? 'lijst.omschrijving_inklappen' : 'lijst.omschrijving_tonen', { titel })}
      onPress={() => setOpen((o) => !o)}
    >
      <Caption {...(open ? {} : { numberOfLines: 1 })}>{tekst}</Caption>
    </Pressable>
  );
}
