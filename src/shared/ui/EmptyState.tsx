import { StyleSheet, View } from 'react-native';

import { space } from '../theme';

import { Button } from './Button';
import { type Glyph, Rondje } from './prototype995';
import { Body, Caption, Subheading } from './Text';

/**
 * De lege staat.
 *
 * ⚠️ Dit is geen randgeval maar het eerste scherm dat iedere gebruiker ziet: de
 *    app is op dag één helemaal leeg. Een lege staat die alleen "geen resultaten"
 *    zegt, is een gemiste eerste indruk.
 *
 * Daarom is `action` geen extraatje: elke lege staat hoort te vertellen wat de
 * volgende stap is. Is er geen volgende stap, dan hoort de sectie er waarschijnlijk
 * helemaal niet te staan.
 *
 * De vorm is die van de Status Tracker (QS8-897, `index.css:2703-2723`): **één gedempte regel van 13px met de
 * actie ernaast**, in plaats van een groot vlak met een gevulde knop. De regel is de titel met de uitleg erachter
 * (`zin()`). ⚠️ **De uitleg blijft in beeld**: bij een lege staat zonder actie is hij de enige aanwijzing
 *    ("Log uit en opnieuw in"), en `tests/render/instellingenpanelen.test.ts` toetst dat.
 *
 * De actie is een `link`-knop met het label van het scherm zelf. ⚠️ **Geen vaste "+ Toevoegen"**: niet elke lege
 *    staat voegt iets toe ("Naar het begin"), en het label van het scherm zegt welke stap het is. Zie het
 *    beslisdocument `docs/decisions/2026-12-14-de-vormtaal-van-de-status-tracker.md`.
 */

interface Props {
  readonly title: string;
  readonly body: string;
  readonly action?:
    | {
        readonly label: string;
        readonly onPress: () => void;
      }
    | undefined;
}

export function EmptyState({ title, body, action, groot = false }: Props & { readonly groot?: boolean }) {
  if (groot) {
    const glyph: Glyph = /doel/i.test(title) ? 'bullseye-arrow' : 'format-list-checks';
    return (
      <View style={{ alignItems: 'center', gap: 8, paddingVertical: 28 }}>
        <Rondje glyph={glyph} toon={glyph === 'bullseye-arrow' ? 'groen' : 'blauw'} maat={44} />
        <Subheading>{title}</Subheading>
        <Body muted>{body}</Body>
        {action ? <Button onPress={action.onPress}>{action.label}</Button> : null}
      </View>
    );
  }
  return (
    <View style={styles.regel}>
      <Caption>{zin(title, body)}</Caption>
      {action ? (
        <Button variant="link" onPress={action.onPress}>
          {action.label}
        </Button>
      ) : null}
    </View>
  );
}

/** Titel en uitleg als één regel. Eindigt de titel niet op een leesteken, dan komt er een punt tussen. */
function zin(title: string, body: string): string {
  return /[.!?…:]$/.test(title.trim()) ? `${title.trim()} ${body}` : `${title.trim()}. ${body}`;
}

const styles = StyleSheet.create({
  regel: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 10,
    rowGap: 4,
    paddingVertical: space.rij.paddingVertical,
  },
});
