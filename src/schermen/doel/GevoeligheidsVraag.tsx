import { t } from '@/shared/i18n';
import { Choice } from '@/shared/ui';

/** Het antwoord op de vraag. `null` is: nog niet beantwoord. */
export type Gevoeligheid = 'ja' | 'nee' | null;

/**
 * Gaat dit doel over gezondheid of een verslaving? — QS8-965.
 *
 * ⚠️ **Nooit een voorselectie.** Zonder antwoord is het antwoord `null`, en de aanroeper hoort dat als "nog niet
 *    gevraagd" te lezen en nooit als nee.
 *
 * ⚠️ Los van `/doel/plan` gebouwd zodat QS8-955 dezelfde vraag op de andere schermen kan stellen en het antwoord kan
 *    bewaren. Hier wordt niets bewaard.
 */
export function GevoeligheidsVraag({
  waarde,
  onKies,
  disabled = false,
  vraag = t('gevoelig.vraag'),
  uitleg = t('gevoelig.uitleg'),
}: {
  readonly waarde: Gevoeligheid;
  readonly onKies: (antwoord: 'ja' | 'nee') => void;
  readonly disabled?: boolean;
  /** Voor een tekst die geen doel is, zoals een to-do (QS8-902). */
  readonly vraag?: string;
  readonly uitleg?: string;
}) {
  return (
    <Choice<'ja' | 'nee' | ''>
      label={vraag}
      hint={uitleg}
      opties={[
        { waarde: 'ja', label: t('gevoelig.ja') },
        { waarde: 'nee', label: t('gevoelig.nee') },
      ]}
      waarde={waarde ?? ''}
      onKies={(antwoord) => {
        if (antwoord !== '') onKies(antwoord);
      }}
      disabled={disabled}
    />
  );
}
