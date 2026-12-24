import { ZIN_TERUG_MAX } from '@/modules/completions';
import { t } from '@/shared/i18n';
import { telTekens } from '@/shared/tekst';
import { Field } from '@/shared/ui';

/**
 * Eén zin terug bij een goedkeuring — QS8-1065 (K07).
 *
 * ⚠️ **Geen `maxLength`.** Die telt UTF-16-eenheden, en dan past een emojigezin niet binnen een grens die de database in
 *    codepunten telt. De teller en de foutregel gebruiken `telTekens()`; `oordeelSchema` en de CHECK weigeren te lang.
 */
export function ZinTerug({ waarde, onWijzig }: { readonly waarde: string; readonly onWijzig: (zin: string) => void }) {
  const lengte = telTekens(waarde);
  return (
    <Field
      label={t('zin_terug.label')}
      value={waarde}
      onChangeText={onWijzig}
      multiline
      placeholder={t('zin_terug.voorbeeld')}
      onderschrift={t('zin_terug.teller', { aantal: lengte, max: ZIN_TERUG_MAX })}
      {...(lengte > ZIN_TERUG_MAX ? { error: t('zin_terug.te_lang', { max: ZIN_TERUG_MAX }) } : {})}
    />
  );
}
