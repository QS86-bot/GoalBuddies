import { terugzetstand, type MijlpaalOpDoel } from '@/modules/goals';
import { isAandeel } from '@/modules/organisaties';
import { t, type Sleutel } from '@/shared/i18n';
import { Button, Caption, useAsyncMetTerugval } from '@/shared/ui';

/**
 * Een mijlpaal op gehaald zetten en een mis-tik herstellen — QS8-919, migratie 0388.
 *
 * ⚠️ De knop en de uitleg lezen dezelfde `terugzetstand()`. Zo kan er geen knop
 *    staan naast een zin die zegt dat het niet meer kan.
 *
 * ⚠️ **Eén tik, zonder bevestiging** (besluit Quinten, 22-12-2026): terugzetten is
 *    zelf al het herstel, en opnieuw afvinken kan.
 *
 * ⚠️ **Twee `key`s, en die zijn de reparatie van QS8-1047 en geen opmaak.** Zonder
 *    key staan "Gehaald" en "Toch niet gehaald" als hetzelfde `<Button>` op dezelfde
 *    plek, dus React hergebruikt de Pressable. react-native-web leest `onPress` uit
 *    `PressResponder._config`, en die wordt pas in een passieve `useEffect`
 *    bijgewerkt. Een tik tussen commit en effect voert dan de oude handler uit:
 *    "Toch niet gehaald" zet de mijlpaal opnieuw op gehaald. 📏 Gezien onder
 *    belasting in `tests/render/gehaalde-mijlpaal-blijft.test.ts`. Een eigen key
 *    maakt een nieuwe knop, met de juiste handler vanaf de eerste render.
 */
interface Eigenschappen {
  readonly mijlpaal: MijlpaalOpDoel;
  readonly doelstatus: string;
}

export function MijlpaalStatusknop({
  mijlpaal,
  doelstatus,
  onZet,
}: Eigenschappen & { readonly onZet: (status: 'todo' | 'done') => void }) {
  if (mijlpaal.status !== 'done') {
    return <Button key="gehaald" symbool="check" onPress={() => onZet('done')}>{t('mijlpalenblok.zet_gehaald')}</Button>;
  }
  if (terugzetstand(mijlpaal, doelstatus) !== 'kan') return null;
  return (
    <Button key="terug" symbool="undo" variant="stil" onPress={() => onZet('todo')}>
      {t('mijlpalenblok.toch_niet')}
    </Button>
  );
}

/**
 * Staat er na het afvinken een bericht in een groep? Gekoppeld, en geen aandeel in
 * een teamdoel: dezelfde vraag als `plaats_systeembericht_in_doelgroepen()` (0321).
 *
 * ⚠️ Tot het antwoord er is geldt een gekoppeld doel als gemeld. Zo verzwijgt het
 *    scherm nooit een bericht dat er wel staat.
 */
export function useMeldtInGroep(goalId: string, gekoppeld: boolean): boolean {
  const aandeel = useAsyncMetTerugval(gekoppeld ? () => isAandeel(goalId) : null, false, [goalId, gekoppeld]);
  return gekoppeld && !aandeel;
}

export function MijlpaalTerugUitleg({
  mijlpaal,
  doelstatus,
  meldtInGroep,
}: Eigenschappen & { readonly meldtInGroep: boolean }) {
  if (mijlpaal.status !== 'done') return null;
  const zin: Record<ReturnType<typeof terugzetstand>, Sleutel> = {
    kan: meldtInGroep ? 'mijlpaal.terug_kan_groep' : 'mijlpaal.terug_kan',
    verlopen: 'mijlpaal.terug_verlopen',
    doel_afgerond: 'mijlpaal.terug_doel_afgerond',
  };
  return <Caption>{t(zin[terugzetstand(mijlpaal, doelstatus)])}</Caption>;
}
