/** Het harnas van `tests/browser/keuzelijst.test.ts` (QS8-1018): de echte `Choice` met zeven dagen en met 24 uren. */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { View } from 'react-native';

import { Choice } from '@/shared/ui/Choice';

const reeks = (aantal: number) => Array.from({ length: aantal }, (_, n) => ({ waarde: n, label: `Optie ${n}` }));

function Harnas() {
  const [dag, setDag] = useState(2);
  const [uur, setUur] = useState(22);
  return (
    <View style={{ padding: 16, gap: 16 }}>
      <Choice label="Dagen" opties={reeks(7)} waarde={dag} onKies={setDag} />
      <Choice label="Uren" opties={reeks(24)} waarde={uur} onKies={setUur} />
      <View style={{ height: 4000 }} />
    </View>
  );
}

createRoot(document.getElementById('root')!).render(<Harnas />);
