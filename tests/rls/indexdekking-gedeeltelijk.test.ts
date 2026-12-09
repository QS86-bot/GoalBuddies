import { describe, expect, it } from 'vitest';

import { psqlMetInvoer, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Een gedeeltelijke index dekt een foreign key alleen met `kolom IS NOT NULL` — QS8-868,
 * migratie 0349.
 *
 * ⚠️⚠️ **De bewaking van onwrikbare regel 11 was blind voor een hele klasse.**
 *    `indexdekking_bewaking()` (0097) keek naar de kolommen vooraan een index en niet
 *    naar de voorwaarde. 📏 `weekpas_vensters.user_id` (0346) had alleen een index met
 *    `WHERE herberekend_op IS NULL`, en de bewaking gaf 0. Met `enable_seqscan = off`
 *    koos Postgres voor de cascade-lookup toch een seq scan, en zo ook bij
 *    `completions.weekly_goal_id` en `notifications_sent.user_id`.
 *
 * ⚠️ **`kolom IS NOT NULL` is wél dekking**, en dat is gemeten, niet aangenomen: de
 *    planner leidt uit `kolom = $1` af dat de kolom niet null is (23 foreign keys
 *    leunen daarop). De bewaking accepteert precies die vorm, en geen andere.
 *
 * ⚠️ **Met de hand geijkt** (08-12-2026, lokale PG16): de drie nieuwe indexen in een
 *    teruggedraaide transactie weggehaald → de nieuwe bewaking meldt precies die drie,
 *    het lichaam van 0097 meldt er 0.
 *
 * ⚠️ Alles in één transactie met een `rollback`: de proeftabellen blijven nooit staan.
 */

const beschikbaar = stackBeschikbaarOfFaal(
  `select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'indexdekking_bewaking'`,
  import.meta.url,
);

/** Een opstelling in één transactie; geeft stdout of de foutmelding terug. */
function meet(sql: string): string {
  try {
    return psqlMetInvoer(`begin;\n${sql}\nrollback;`);
  } catch (fout) {
    return fout instanceof Error ? fout.message : String(fout);
  }
}

/** Een oudertabel en een kindtabel met een foreign key en verder niets. */
const PROEF = `
create table public.proef_ouder (id uuid primary key);
create table public.proef_kind (
  id uuid primary key,
  ouder_id uuid references public.proef_ouder (id) on delete cascade,
  klaar boolean
);`;

/** De meldingen van de bewaking over de proeftabel, als `proef=<n>`. */
const TEL = `select 'proef=' || count(*) from public.indexdekking_bewaking() where tabel = 'proef_kind';`;

describe.skipIf(!beschikbaar)('indexdekking_bewaking() en gedeeltelijke indexen (QS8-868)', () => {
  const TIMEOUT = 30_000;

  it(
    'meldt een foreign key die alleen een gedeeltelijke index met een andere voorwaarde heeft',
    () => {
      const uit = meet(`${PROEF}
        create index proef_kind_open on public.proef_kind (ouder_id) where klaar is null;
        ${TEL}`);
      expect(uit).toContain('proef=1');
    },
    TIMEOUT,
  );

  it(
    'telt een gedeeltelijke index met "kolom IS NOT NULL" als dekking, en een volledige ook',
    () => {
      const nietNull = meet(`${PROEF}
        create index proef_kind_ouder on public.proef_kind (ouder_id) where ouder_id is not null;
        ${TEL}`);
      expect(nietNull).toContain('proef=0');

      const volledig = meet(`${PROEF}
        create index proef_kind_ouder on public.proef_kind (ouder_id);
        ${TEL}`);
      expect(volledig).toContain('proef=0');
    },
    TIMEOUT,
  );

  it(
    'telt "IS NOT NULL" op een andere kolom niet als dekking',
    () => {
      const uit = meet(`${PROEF}
        create index proef_kind_ouder on public.proef_kind (ouder_id) where klaar is not null;
        ${TEL}`);
      expect(uit).toContain('proef=1');
    },
    TIMEOUT,
  );

  it(
    'meldt de drie foreign keys van de audit weer zodra hun volledige index ontbreekt',
    () => {
      const uit = meet(`
        drop index public.weekpas_vensters_user_id_idx,
                   public.completions_weekly_goal_id_idx,
                   public.notifications_sent_user_id_idx;
        select 'fk=' || constraint_naam from public.indexdekking_bewaking() order by 1;`);
      expect(uit).toContain('fk=completions_weekly_goal_id_fkey');
      expect(uit).toContain('fk=notifications_sent_user_id_fkey');
      expect(uit).toContain('fk=weekpas_vensters_user_id_fkey');
    },
    TIMEOUT,
  );

  it(
    'is leeg op het schema zoals de migraties het opbouwen',
    () => {
      expect(meet(`select 'totaal=' || count(*) from public.indexdekking_bewaking();`)).toContain('totaal=0');
    },
    TIMEOUT,
  );
});
