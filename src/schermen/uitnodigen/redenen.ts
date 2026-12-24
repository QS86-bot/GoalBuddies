import type { AntwoordReden, UitnodigReden } from '@/modules/buddies';
import { t } from '@/shared/i18n';

/**
 * De weigeringen van een profieluitnodiging in gewone taal — QS8-1065 (K39), migratie 0442.
 *
 * ⚠️ Functies en geen constanten: een `t()` bij het importeren legt de taal vast vóór het profiel geladen is.
 *    Een `Record` op de redenen, zodat een nieuwe reden zonder tekst niet typecheckt.
 */
export function uitnodigMelding(reden: UitnodigReden): string {
  const teksten: Readonly<Record<UitnodigReden, string>> = {
    self: t('groepsuitnodiging.jezelf'),
    group_not_eligible: t('groepsuitnodiging.groep_kan_niet'),
    not_available: t('groepsuitnodiging.niet_beschikbaar'),
    already_member: t('groepsuitnodiging.al_lid'),
    removed: t('groepsuitnodiging.verwijderd_lid'),
    group_full: t('groep.vol'),
    needs_confirmation: t('groepsuitnodiging.eerst_bevestigen'),
    goedkeuring_uit: t('groepsuitnodiging.goedkeuring_uit'),
    rate_limited: t('groepsuitnodiging.daglimiet'),
    mislukt: t('groepsuitnodiging.versturen_mislukt'),
  };
  return teksten[reden];
}

/** Wat de ontvanger leest. Na een ja komen de redenen van `join_group_with_code()`. */
export function antwoordMelding(reden: AntwoordReden): string {
  const teksten: Readonly<Record<AntwoordReden, string>> = {
    not_found: t('groepsuitnodiging.niet_meer_geldig'),
    rate_limited: t('groepsuitnodiging.te_vaak_geprobeerd'),
    invalid: t('groepsuitnodiging.kan_niet_meedoen'),
    archived: t('groep.link_gearchiveerd'),
    removed: t('groepsuitnodiging.zelf_verwijderd'),
    group_full: t('groep.vol'),
    too_many_groups: t('groep.te_veel_groepen'),
    unknown_decision: t('groepsuitnodiging.antwoord_mislukt'),
    naam_ontbreekt: t('naam.eerst_kiezen'),
    mislukt: t('groepsuitnodiging.antwoord_mislukt'),
  };
  return teksten[reden];
}
