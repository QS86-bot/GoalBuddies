import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { t } from '../i18n';
import { space } from '../theme';

import { Button } from './Button';
import { Card } from './Card';
import { Body, Subheading } from './Text';

/**
 * Eén vorm voor een fout — K28 (QS8-1068, besluit Quinten 24-12-2026).
 *
 * 📏 Er waren vijf vormen voor "kon niet laden". Een rij rode kaarten op één scherm voelt als een kapotte app. Dit is
 *    de ene vorm: één zin die zegt wat er nu waar is, en een knop met het woord "Opnieuw proberen".
 *
 * ⚠️ **Nooit de rauwe foutmelding.** Die kan de waarde bevatten die een constraint brak; de zin komt altijd uit de
 *    catalogus.
 */
export function Foutmelding({
  kop,
  uitleg,
  onOpnieuw,
}: {
  readonly kop: string;
  readonly uitleg?: string | undefined;
  readonly onOpnieuw?: (() => void) | undefined;
}) {
  return (
    <View style={styles.blok} accessibilityRole="alert">
      <Subheading>{kop}</Subheading>
      {uitleg === undefined ? null : <Body muted>{uitleg}</Body>}
      {onOpnieuw ? (
        <View>
          <Button variant="secundair" onPress={onOpnieuw} accessibilityLabel={t('laden.opnieuw')}>
            {t('laden.opnieuw')}
          </Button>
        </View>
      ) : null}
    </View>
  );
}

/**
 * De foutstaat van een blok — QS8-1072: dezelfde vorm als `Foutmelding`, en binnen een `Foutbundel` niets.
 *
 * ⚠️ Teken hem alleen bij een fout (`{fout ? <Blokfout …/> : null}`): monteren meldt de fout aan de bundel, demonteren
 *    trekt hem in.
 * ⚠️ `inKaart` en geen `<Card>` eromheen: binnen een bundel blijft er anders een lege kaart staan.
 * ⚠️ Een paneel dat de gebruiker zelf opende, gebruikt `Foutmelding`: zijn fout hoort in het paneel en niet bovenaan.
 */
export function Blokfout({
  kop,
  uitleg,
  onOpnieuw,
  inKaart = false,
}: {
  readonly kop: string;
  readonly uitleg?: string | undefined;
  readonly onOpnieuw?: (() => void) | undefined;
  readonly inKaart?: boolean | undefined;
}) {
  if (useFoutMelden(true, onOpnieuw)) return null;
  const melding = <Foutmelding kop={kop} uitleg={uitleg} onOpnieuw={onOpnieuw} />;
  return inKaart ? <Card>{melding}</Card> : melding;
}

interface Bundel {
  readonly meld: (id: string, opnieuw: (() => void) | undefined) => void;
  readonly vergeet: (id: string) => void;
}

const BundelContext = createContext<Bundel | null>(null);

/**
 * Bundelt de fouten van de blokken op één scherm tot één melding bovenaan — K28.
 *
 * ⚠️ **Regel 16 blijft gelden.** Elk blok heeft nog zijn eigen foutstaat; binnen een bundel meldt hij die hier en tekent
 *    hij niets, zodat er één melding staat in plaats van een rij. "Opnieuw proberen" laadt elk blok opnieuw dat een
 *    fout meldde. De rest van het scherm blijft bruikbaar.
 *
 * ⚠️ `zin` zegt wat er waar is ("Een deel van je dag kon niet geladen worden."), en noemt nooit welk blok: dat staat
 *    er gewoon niet, en de rest wel.
 */
export function Foutbundel({
  zin,
  children,
  losseMelding = false,
}: {
  readonly zin: string;
  readonly children: ReactNode;
  /**
   * De melding staat niet bovenaan de children maar waar `Foutbundelmelding` staat. Voor een scherm met een zijkolom
   * (Vandaag sinds T1): de bundel omvat dan ook de zijkolom, en de melding staat toch bovenaan de hoofdkolom.
   */
  readonly losseMelding?: boolean;
}) {
  const [fouten, setFouten] = useState<ReadonlyMap<string, (() => void) | undefined>>(new Map());

  const meld = useCallback((id: string, opnieuw: (() => void) | undefined) => {
    setFouten((nu) => (nu.has(id) && nu.get(id) === opnieuw ? nu : new Map(nu).set(id, opnieuw)));
  }, []);
  const vergeet = useCallback((id: string) => {
    setFouten((nu) => {
      if (!nu.has(id)) return nu;
      const rest = new Map(nu);
      rest.delete(id);
      return rest;
    });
  }, []);
  const bundel = useMemo(() => ({ meld, vergeet }), [meld, vergeet]);

  const herstel = [...fouten.values()].filter((f): f is () => void => f !== undefined);

  const melding =
    fouten.size === 0 ? null : (
      <Card>
        <Foutmelding kop={zin} onOpnieuw={herstel.length === 0 ? undefined : () => herstel.forEach((f) => f())} />
      </Card>
    );

  return (
    <BundelContext.Provider value={bundel}>
      <MeldingContext.Provider value={melding}>
        {losseMelding ? null : melding}
        {children}
      </MeldingContext.Provider>
    </BundelContext.Provider>
  );
}

const MeldingContext = createContext<ReactNode>(null);

/** De melding van een `Foutbundel` met `losseMelding`, op de plek waar dit staat. Buiten een bundel: niets. */
export function Foutbundelmelding() {
  return <>{useContext(MeldingContext)}</>;
}

/**
 * Meldt een fout aan de bundel van dit scherm. Geeft `true` als er een bundel is: dan tekent het blok zelf niets.
 *
 * ⚠️ De laatste `opnieuw` staat in een ref, zodat een nieuwe functie bij elke render geen nieuwe melding is.
 */
export function useFoutMelden(fout: boolean, opnieuw: (() => void) | undefined): boolean {
  const bundel = useContext(BundelContext);
  const id = useId();
  const laatste = useRef(opnieuw);
  useEffect(() => {
    laatste.current = opnieuw;
  });
  const heeftOpnieuw = opnieuw !== undefined;

  useEffect(() => {
    if (bundel === null) return undefined;
    if (!fout) {
      bundel.vergeet(id);
      return undefined;
    }
    bundel.meld(id, heeftOpnieuw ? () => laatste.current?.() : undefined);
    return () => bundel.vergeet(id);
  }, [bundel, fout, heeftOpnieuw, id]);

  return bundel !== null;
}

const styles = StyleSheet.create({
  blok: {
    gap: space.blokGap - 3,
    paddingVertical: space.sectie.paddingVertical + 8,
    alignItems: 'flex-start',
  },
});
