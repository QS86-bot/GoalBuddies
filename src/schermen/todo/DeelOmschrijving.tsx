
import type { Lijstgroep } from '@/modules/buddies';
import { deelOmschrijving, type Taak } from '@/modules/todos';
import { t } from '@/shared/i18n';
import { Caption, Schakelregel } from '@/shared/ui';

type Uitkomst = { readonly ok: boolean; readonly melding?: string };

/**
 * De schakelaar "de groep leest ook je omschrijving" — besluit V2, QS8-908.
 *
 * ⚠️ **Standaard uit en nooit voorgeselecteerd** (domeinregel 5 en 7). De stand
 *    komt uit de database (`omschrijving_gedeeld_met`); alleen een eigen tik zet
 *    hem aan, en het scherm noemt de groep voordat die tik gebeurt.
 *
 * ⚠️ De groep gaat als id mee en niet als `true`: is de taak intussen op een
 *    ander toestel anders gedeeld, dan weigert de database.
 *
 * ⚠️ In een teamgroep, een automatisch gevormde groep en een groep die vindbaar
 *    is of was, kan het niet (besluiten 23-12-2026). De database weigert het en
 *    verbergt een oude deling; het scherm belooft daar dus nooit dat de groep
 *    leest. Uitzetten kan altijd.
 *
 * ⚠️ `gesloten` is `null` zolang dat niet te zeggen is: dan biedt het niets aan.
 *
 * ⚠️ QS8-1062: de schakelaar staat in het menu van de rij (`open`). Een dichte rij zegt alleen in tekst wat de groep
 *    leest, zodat een deling nooit onzichtbaar wordt (domeinregel 7).
 */
/** De groep die de omschrijving nu leest, of `null`. Een deling in een gesloten groep leest niemand. */
export function lezendeGroep(
  taak: Taak,
  groepen: readonly Lijstgroep[],
  gesloten: readonly string[] | null,
): string | null {
  const id = taak.omschrijving_gedeeld_met;
  if (id === null || id !== taak.shared_group_id || gesloten?.includes(id) === true) return null;
  return groepen.find((g) => g.id === id)?.name ?? t('lijst.deel_aan_onbekend');
}

export function DeelOmschrijving({
  taak,
  groepen,
  gesloten,
  bezig,
  voer,
  open,
}: {
  readonly taak: Taak;
  readonly groepen: readonly Lijstgroep[];
  readonly gesloten: readonly string[] | null;
  readonly bezig: boolean;
  readonly voer: (handeling: () => Promise<Uitkomst>) => void;
  /** Staat het menu van de rij open? */
  readonly open: boolean;
}) {
  const groepId = taak.shared_group_id;
  if (groepId === null || taak.omschrijving === null) return null;

  const groep = groepen.find((g) => g.id === groepId);
  const aan = taak.omschrijving_gedeeld_met === groepId;
  const dicht = gesloten?.includes(groepId) === true;
  if ((groep === undefined || gesloten === null) && !aan) return null;
  if (dicht && !aan) return <Caption>{t('lijst.omschrijving_prive')}</Caption>;

  const naam = groep?.name ?? t('lijst.deel_aan_onbekend');
  const stand = <Caption>{dicht ? t('lijst.omschrijving_prive') : t('lijst.omschrijving_zichtbaar', { groep: naam })}</Caption>;
  if (!open) return aan || dicht ? stand : null;

  return (
    <Schakelregel
      aan={aan}
      disabled={bezig}
      label={t('lijst.omschrijving_delen', { groep: naam })}
      onPress={() => voer(() => deelOmschrijving(taak.id, aan ? null : groepId))}
      eersteRegel="caption"
    >
      {stand}
    </Schakelregel>
  );
}

