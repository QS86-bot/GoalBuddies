import { t } from '../../shared/i18n';

/**
 * De melding bij een dag of week die nog moet beginnen, of `null` — QS8-944.
 *
 * ⚠️ `23514` heeft op `day_checkins` en `completions` meer dan één oorzaak; alleen de
 *    tekst uit migratie 0418 houdt ze uit elkaar. `tests/rls/niet-vooruit.test.ts`
 *    voert de échte databasefout door deze functie, zodat een andere zin in de trigger
 *    rood wordt.
 *
 * Een eigen bestand, omdat `afvinken.ts` en `api.ts` de Supabase-client meenemen en
 * die in een databasetest niet te laden is.
 */
export function meldingNogNietBegonnen(
  fout: { readonly code?: string; readonly message?: string } | null,
): string | null {
  if (fout?.code !== '23514') return null;

  if (/dag is nog niet begonnen/.test(fout.message ?? '')) return t('ritme.dag_niet_begonnen');
  if (/week is nog niet begonnen/.test(fout.message ?? '')) {
    return t('voltooiing.week_niet_begonnen');
  }
  return null;
}
