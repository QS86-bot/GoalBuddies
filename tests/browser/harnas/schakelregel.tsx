/**
 * Het harnas van `tests/browser/schakelregel.test.ts` (QS8-1030): de echte `Schakelregel` met elke letterstijl als
 * eerste regel, met korte en met lange tekst, in een smal blok van 320.
 */
import { createRoot } from 'react-dom/client';
import { View } from 'react-native';

import { Schakelregel } from '@/shared/ui/Schakelregel';
import { Body, Caption, Sectiekop } from '@/shared/ui/Text';

const LANG =
  'Zet dit aan als je geen porren wilt krijgen. Het geldt voor iedereen, in al je groepen. Niemand krijgt hier bericht van.';
const niets = () => undefined;

function Harnas() {
  return (
    <View style={{ width: 320, padding: 16, gap: 24 }}>
      <View testID="geval-sectiekop">
        <Schakelregel aan={false} label="sectiekop" onPress={niets} eersteRegel="sectiekop">
          <Sectiekop testID="eerste">Niet porren</Sectiekop>
          <Body>{LANG}</Body>
        </Schakelregel>
      </View>
      <View testID="geval-body">
        <Schakelregel aan label="body" onPress={niets} eersteRegel="body">
          <Body testID="eerste">Een groepsnaam die zo lang is dat hij over twee regels afbreekt</Body>
          <Caption>Deze groep ziet meer van je</Caption>
        </Schakelregel>
      </View>
      <View testID="geval-caption">
        <Schakelregel aan label="caption" onPress={niets} eersteRegel="caption">
          <Caption testID="eerste">{LANG}</Caption>
        </Schakelregel>
      </View>
    </View>
  );
}

createRoot(document.getElementById('root')!).render(<Harnas />);
