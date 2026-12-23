import { StyleSheet, View } from 'react-native';

import { space } from '../theme';

import { Button } from './Button';
import { LEEGSYMBOLEN, type Leegsymbool } from './kaartsymbolen';
import { Symboolrondje } from './Symboolrondje';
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
 *
 * ⚠️ **Met `symbool` is het de grote vorm (QS8-998, besluit Quinten 22-12-2026):** een rondje van 44, de titel, de uitleg en
 *    een knop, midden onder elkaar. Alleen voor een leeg scherm of een lege lijst. Binnen een kaart blijft het die ene regel.
 */

interface Props {
  readonly symbool?: Leegsymbool | undefined;
  readonly title: string;
  readonly body: string;
  readonly action?:
    | {
        readonly label: string;
        readonly onPress: () => void;
      }
    | undefined;
}

export function EmptyState({ symbool, title, body, action }: Props) {
  if (symbool !== undefined) return <GroteLegeStaat symbool={symbool} title={title} body={body} action={action} />;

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

function GroteLegeStaat({ symbool, title, body, action }: Props & { readonly symbool: Leegsymbool }) {
  return (
    <View style={styles.groot}>
      <Symboolrondje {...LEEGSYMBOLEN[symbool]} groot />
      <Subheading gecentreerd>{title}</Subheading>
      <Body muted gecentreerd>
        {body}
      </Body>
      {/* Een knop zet zichzelf links; in een eigen vak dat zo breed is als hijzelf staat hij in het midden. */}
      {action ? (
        <View>
          <Button onPress={action.onPress}>{action.label}</Button>
        </View>
      ) : null}
    </View>
  );
}

/** Titel en uitleg als één regel. Eindigt de titel niet op een leesteken, dan komt er een punt tussen. */
function zin(title: string, body: string): string {
  return /[.!?…:]$/.test(title.trim()) ? `${title.trim()} ${body}` : `${title.trim()}. ${body}`;
}

const styles = StyleSheet.create({
  groot: { alignItems: 'center', gap: space.blokGap, paddingVertical: space.sectie.paddingVertical + 16 },
  regel: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 10,
    rowGap: 4,
    paddingVertical: space.rij.paddingVertical,
  },
});
