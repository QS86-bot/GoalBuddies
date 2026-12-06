# Het plafond van de definer-ratel staat op 107, en de vergelijking is deze keer per naam

**Datum:** 06-12-2026
**Issue:** QS8-181 (vervolg op PR #794, opdracht van Orchestrator B)
**Status:** gebouwd; plafond 107 besloten door Quinten op 06-12-2026 (reactie op QS8-181, via Orchestrator B). `adviseur:controle` zelf is niet gedraaid (vraagt een token)
**Raakt:** `scripts/adviseur-controle.mjs`, `tests/scripts/adviseur-controle.test.ts`
**Vorige stand:** `docs/decisions/2026-11-22-het-plafond-van-de-definer-ratel-staat-op-105.md`

## 1. De meting

📏 `get_advisors` (security) op productie `wehgocadxehottiiyvsc`, alleen lezen,
06-12-2026 17:31 UTC (`observed_at` van de lints). Productie staat op **0343**
(`supabase_migrations.schema_migrations`, 346 rijen), `origin/main` op `a607bd4a`.

| regel | aantal | allowlist |
| --- | --- | --- |
| `authenticated_security_definer_function_executable` | **107** | `hoogstens` was 105 |
| `anon_security_definer_function_executable` | 1 (`invite_preview`) | `hoogstens: 1`, ongewijzigd |
| `security_definer_view` | 3 | drie sleutels, ongewijzigd |
| `rls_enabled_no_policy` | 3 | drie sleutels, ongewijzigd |

`beoordeel()` op deze meting (114 bevindingen, afgeplat uit de gegroepeerde vorm
van de MCP-tool): met plafond 107 niets onverwacht en niets verouderd; met 106
één ratelmelding (*komt 107 keer voor*); met 108 *te ruim*.

## 2. Welke twee erbij kwamen — per naam vergeleken

Anders dan op 22-11 is dit **geen afleiding uit het getal**. De 107 namen van
vandaag zijn naast de 105 in §6 van het vorige beslisdocument gelegd: er zijn er
**precies twee bij en nul weg**.

| functie | migratie | grant |
| --- | --- | --- |
| `mijn_klassementen(p_limit integer, p_offset integer)` | 0338 | regel 110–111: `revoke all … from public, anon, authenticated`, daarna `grant execute … to authenticated` |
| `straf_groepsband_klopt_voor_mij(p_goal_id uuid, p_group_id uuid)` | 0343 | regel 134–135: idem |

## 3. Per functie

📏 Met `pg_get_functiondef()`, `pg_proc` en `has_function_privilege()` op
productie, 06-12-2026.

| | `mijn_klassementen` | `straf_groepsband_klopt_voor_mij` |
| --- | --- | --- |
| definer | ja | ja |
| `search_path` | `public, pg_temp` | `public, pg_temp` |
| `anon` mag uitvoeren | nee | nee |
| toets op `auth.uid()` | `m.user_id = auth.uid()` en `lid_van_levende_groep(g.id)`: actief lid van een niet-gearchiveerde groep | `exists` op `group_members` met `user_id = auth.uid()` en `status <> 'inactive'` voor `p_group_id`, anders `false` |
| verdere poort | `g.klassement_aan`, `organization_id is null`, `not automatisch`: dezelfde als `groep_klassement()` (0333) plus een expliciete toets op `automatisch` | roept de niet-gegrante `straf_groepsband_klopt()` pas aan als de vrager lid is |
| geeft terug | per groep met klassement de bovenste vijf plus je eigen rij: `group_id`, `group_name`, `user_id`, `display_name`, `punten` (op 0 gevloerd), `positie`, `total_members`, `total_groups`. Geen delta, geen datum. Hoogstens 20 groepen per aanroep | één boolean: is de eigenaar van dat doel actief lid van die groep |
| waarom de grant | de RPC voor het scherm "Alle klassementen" (A57b); het scherm (3c-ui) bestaat nog niet, `dode-keten-controle.mjs` registreert dat | 📏 de policy `commitments.commitments_select` roept hem aan onder de rol van de aanroeper; zonder `execute` breekt die policy. Geen andere functie of policy op productie gebruikt hem |
| tegenslag van een ander | nee: dezelfde uitvoer als `groep_klassement()`, waarvan een gemiste week geen deel kan zijn (`cycle_missed` boekt zonder `group_id`, CHECK `points_ledger_gemist_is_niet_van_een_groep`) | nee: het bit zegt niets over een stand |

⚠️ **Het bit van `straf_groepsband_klopt_voor_mij` is smaller dan dat van zijn
broer uit 0325.** `straf_teamband_klopt_voor_mij(p_goal_id)` geeft een
buitenstaander een bit over elk doel-uuid (§4 van het vorige document, open voor
de engineer-review). Deze functie geeft een buitenstaander alleen `false`. Wat
overblijft is voor een lid van de groep: *hoort dit doel-uuid bij iemand die nu
lid is*. Dat is geen lid-tot-lid-gegeven dat een lid niet al via
`group_members` ziet (📏 `group_members_select` is `mag_groep_lezen(group_id)`),
tenzij het doel-uuid uit een andere bron komt. Voorgesteld als Laag-rij voor de
engineer-review (security-review van 06-12), naast de rij over 0325.
**Wordt zwaarder als:** doel-uuid's naar niet-leden lekken (een URL, een
melding, een systeembericht).

⚠️ **De security-review vond één bijvangst die niet nieuw is:** een
`correction` mag een `group_id` dragen (de CHECK
`points_ledger_gemist_is_niet_van_een_groep` geldt alleen voor `cycle_missed`,
📏 productie 06-12), dus een groepstotaal in `mijn_klassementen()` kan dalen.
Dat geldt sinds 0333 even goed voor `groep_klassement()`; voorgesteld als
Laag-rij in de aflevering op QS8-181.

## 4. Wat er veranderd is, en de ijking

- `hoogstens` van 105 naar 107; beide namen met handtekening en grant-migratie
  in de reden, met een verwijzing naar dit document.
- De toets "elke functie bij naam" kreeg een tweede lijst
  (`ERBIJ_SINDS_22_11`), en de som is nu `81 + 24 + 2 = hoogstens`.
- De gemeten stand in de test is 107.

Met de hand gebroken in `scripts/adviseur-controle.mjs`:

| mutatie | wat er omviel |
| --- | --- |
| `hoogstens: 108` | 5 toetsen, waaronder "108e definer-functie", "daling van 107 naar 106", "gemeten stand van 06-12-2026" en "24 + 2" |
| `hoogstens: 106` | 10 toetsen: de gemeten stand zelf is rood, en daarmee elke toets die erop bouwt |
| `straf_groepsband_klopt_voor_mij(…)` uit de reden | precies één: "noemt straf_groepsband_klopt_voor_mij(p_goal_id uuid, p_group_id uuid) in de reden" |

## 5. Wat niet gemeten is

- `npm run adviseur:controle` zelf: vraagt een token voor de Management API.
- Het antwoordformaat van de Management API; de MCP-tool geeft gegroepeerde
  lints zonder `cache_key` (ER-rij 7 van de aflevering van #794). Voor §1 is de
  sleutel daarom uit `metadata` opgebouwd.

## 6. De 107, zoals `get_advisors` ze op 06-12-2026 meldde

Zodat de volgende meting weer per naam kan vergelijken.

- `aandeel_wacht_op_teamgenoot(g uuid)`
- `ai_verbruik()`
- `annuleer_adempauze(p_id uuid)`
- `archiveer_groep(p_group_id uuid, p_bevestigd boolean)`
- `benoem_organisatiebeheerder(p_organization_id uuid, p_user_id uuid)`
- `berichten_over()`
- `beslis_deadline_verzoek(p_request_id uuid, p_akkoord boolean, p_note text)`
- `beslis_lidmaatschapsverzoek(p_request_id uuid, p_naar text)`
- `blokkeer(p_user uuid)`
- `buddyzoek_stand(p_goal_id uuid)`
- `buddyzoek_stand(p_goal_id uuid, p_vandaag date)`
- `buddyzoekopdrachten_over()`
- `create_group(group_name text, huddle_day smallint, tz text, zichtbaarheid text)`
- `dagafvinkingen_over()`
- `deblokkeer(p_user uuid)`
- `deel_prestatie(p_group_id uuid, p_badge text)`
- `deelt_groep_met_eigenaar(g uuid)`
- `deelt_open_groep_met_doel(g uuid)`
- `dien_opnieuw_in(p_weekly_goal_id uuid, p_achieved_level text, p_note text, p_attachment_url text)`
- `getuigenissen()`
- `groep_helden(p_group_id uuid, p_limit integer, p_offset integer)`
- `groep_klassement(p_group_id uuid, p_limit integer, p_offset integer)`
- `groep_teller(p_group_id uuid)`
- `groepsdatum(gid uuid)`
- `handel_melding_af(p_report_id uuid, p_status text)`
- `heropen_groep(p_group_id uuid, p_bevestigd boolean)`
- `herorden_mijlpalen(p_goal_id uuid, p_ids uuid[])`
- `herorden_weekplan(p_goal_id uuid, p_ids uuid[])`
- `herstel_stuurloze_straf(p_commitment_id uuid, p_actie text, p_getuige uuid, p_bevestigd boolean)`
- `invite_preview(code text)`
- `is_aandeel_van_een_ander(g uuid)`
- `is_group_admin(gid uuid)`
- `is_group_member(gid uuid)`
- `is_organisatielid(p_organization_id uuid)`
- `is_platform_beheerder()`
- `join_group_with_code(code text)`
- `ketting_stand(p_group_id uuid, p_period_start date)`
- `keur_teamdoel_goed(p_team_goal_id uuid)`
- `lid_van_levende_groep(gid uuid)`
- `lid_van_open_groep(gid uuid)`
- `lidmaatschapsverzoeken_over()`
- `maak_organisatie(p_naam text)`
- `maak_teamdoel(p_group_id uuid, p_titel text, p_streefdatum date, p_beschrijving text)`
- `maak_teamgroep(p_organization_id uuid, p_naam text, p_huddledag smallint, p_tz text, p_zichtbaarheid text)`
- `mag_groep_lezen(gid uuid)`
- `meld(p_group_id uuid, p_subject_id uuid, p_message_id uuid, p_reden text, p_toelichting text)`
- `meldingen_over()`
- `mijn_bevestigingsstanden(p_weekly_goal_ids uuid[])`
- `mijn_blokkades()`
- `mijn_datum()`
- `mijn_klassementen(p_limit integer, p_offset integer)`
- `neem_aandeel(p_team_goal_id uuid, p_titel text)`
- `ontdek_groepen(p_categorie text, p_taal text, p_limit integer, p_offset integer)`
- `openstaande_meldingen(p_limit integer, p_na_at timestamp with time zone, p_na_id uuid)`
- `organisatie_uitnodigcode(p_organization_id uuid)`
- `organisatieleden(p_organization_id uuid, p_limit integer, p_na_user_id uuid)`
- `organisatieteams(p_organization_id uuid, p_limit integer, p_na_id uuid)`
- `plan_adempauze(p_goal_id uuid, p_starts_cycle date, p_ends_cycle date)`
- `registreer_push_token(p_token text, p_platform text, p_p256dh text, p_auth text)`
- `rond_doel_af(p_goal_id uuid)`
- `rotate_invite_code(p_group_id uuid)`
- `schuif_weekdoel_door(p_weekly_goal_id uuid, p_cycle_start_date date)`
- `set_invite_revoked(p_group_id uuid, p_revoked boolean)`
- `shares_group_with_goal(g uuid)`
- `shares_group_with_user(other uuid)`
- `sluit_weekdoel_af(p_weekly_goal_id uuid)`
- `start_weekplanstap(p_step_id uuid, p_cycle_start_date date)`
- `straf_groepsband_klopt_voor_mij(p_goal_id uuid, p_group_id uuid)`
- `straf_teamband_klopt_voor_mij(p_goal_id uuid)`
- `straffen_bij_uitstelverzoek(p_goal_ids uuid[])`
- `teambalk(p_team_goal_id uuid)`
- `treed_terug_als_organisatiebeheerder(p_organization_id uuid)`
- `trek_deadline_verzoek_in(p_request_id uuid)`
- `trek_goedkeuring_in(p_approval_id uuid)`
- `vereiste_goedkeuringen(p_group_id uuid, p_owner uuid)`
- `verlaat_groep(p_group_id uuid, p_bevestigd boolean, p_nieuwe_beheerder uuid)`
- `verlaat_organisatie(p_organization_id uuid)`
- `vernieuw_organisatiecode(p_organization_id uuid, p_intrekken boolean)`
- `verwijder_doel(p_goal_id uuid)`
- `verwijder_lid(p_group_id uuid, p_user_id uuid, p_bevestigd boolean)`
- `verwijder_mijn_account()`
- `verwijder_weekdoel(p_weekly_goal_id uuid)`
- `verzoekers_eerder_lid(p_group_id uuid)`
- `vindbaar_voor_mij(other uuid)`
- `vraag_ai_job(p_kind text, p_goal_id uuid, p_input jsonb)`
- `vraag_deadline_verschuiving(p_goal_id uuid, p_group_id uuid, p_new_date date, p_reason text)`
- `vraag_lidmaatschap_aan(p_group_id uuid, p_bericht text)`
- `vraag_teamdoel_afronding(p_team_goal_id uuid)`
- `weekbelofte_begunstigde_bekend(p_groep uuid, p_getuige uuid)`
- `weekdoelen_over()`
- `weekpas_standen(p_goal_ids uuid[])`
- `weekplanstappen_over()`
- `weekreacties_over()`
- `word_organisatielid(p_code text)`
- `zet_doelstatus(p_goal_id uuid, p_gearchiveerd boolean)`
- `zet_groepsklassement(p_group_id uuid, p_aan boolean, p_bevestigd boolean)`
- `zet_groepsontdekbaarheid(p_group_id uuid, p_naar boolean, p_bevestigd boolean)`
- `zet_groepszichtbaarheid(p_group_id uuid, p_naar text, p_bevestigd boolean)`
- `zet_huddledag(p_group_id uuid, p_dag smallint, p_oude_start date, p_nieuwe_start date, p_bevestigd boolean)`
- `zet_organisatielid_uit(p_organization_id uuid, p_user_id uuid)`
- `zet_streefdatum(p_goal_id uuid, p_date date)`
- `zet_taakzichtbaarheid(p_taak uuid, p_group_id uuid)`
- `zet_week_startdag(p_dag smallint, p_oude_start date, p_nieuwe_start date)`
- `zichtbare_reeksen_van_groep(p_group_id uuid)`
- `zoek_buddies_aan(p_goal_id uuid, p_bevestigd boolean)`
- `zoek_buddies_uit(p_goal_id uuid)`
- `zoek_mensen(p_term text, p_limit integer, p_offset integer)`
