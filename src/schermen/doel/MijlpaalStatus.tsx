import { isTeamgroep, type DoelGroep } from '@/modules/buddies';
import { terugzetstand, type MijlpaalOpDoel } from '@/modules/goals';
import { t, type Sleutel } from '@/shared/i18n';
import { Button, Caption } from '@/shared/ui';

/**
 * Een mijlpaal op gehaald zetten en een mis-tik herstellen — QS8-919, migratie 0367.
 *
 * ⚠️ De knop en de uitleg lezen dezelfde `terugzetstand()`. Zo kan er geen knop
 *    staan naast een zin die zegt dat het niet meer kan.
 *
 * ⚠️ **Eén tik, zonder bevestiging** (besluit Quinten, 22-12-2026): terugzetten is
 *    zelf al het herstel, en opnieuw afvinken kan.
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
    return <Button onPress={() => onZet('done')}>{t('mijlpalenblok.zet_gehaald')}</Button>;
  }
  if (terugzetstand(mijlpaal, doelstatus) !== 'kan') return null;
  return (
    <Button variant="stil" onPress={() => onZet('todo')}>
      {t('mijlpalenblok.toch_niet')}
    </Button>
  );
}

/**
 * ⚠️ "Is het doel gekoppeld" is hier niet genoeg: over een teamaandeel plaatst de
 *    database geen bericht (0321), en een aandeel hangt alleen aan een teamgroep.
 */
export function MijlpaalTerugUitleg({
  mijlpaal,
  doelstatus,
  groepen,
}: Eigenschappen & { readonly groepen: readonly DoelGroep[] }) {
  if (mijlpaal.status !== 'done') return null;
  const meldtInGroep = groepen.some((g) => !isTeamgroep(g));
  const zin: Record<ReturnType<typeof terugzetstand>, Sleutel> = {
    kan: meldtInGroep ? 'mijlpaal.terug_kan_groep' : 'mijlpaal.terug_kan',
    verlopen: 'mijlpaal.terug_verlopen',
    doel_afgerond: 'mijlpaal.terug_doel_afgerond',
  };
  return <Caption>{t(zin[terugzetstand(mijlpaal, doelstatus)])}</Caption>;
}
