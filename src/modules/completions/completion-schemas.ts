import { z } from 'zod';
import { t } from '../../shared/i18n';
import { telTekens, schoneVrijeTekst } from '../../shared/tekst';

/**
 * De invoerregels van een afronding en van de Dagzet — QS8-121.
 *
 * ⚠️ Dit bestand importeert bewust niets uit `api.ts`. Zou het dat wel doen, dan
 *    trekt elke test die deze regels wil controleren `lib/supabase` mee, en
 *    daarmee de Supabase-client, AsyncStorage en React Native — in een test die
 *    in Node draait. Zelfde reden als `chat-schemas.ts`, `weekafsluiting-
 *    schemas.ts` en `deadline-schemas.ts`.
 *
 * ⚠️ `dagzetSchema.group_id` bepaalt welke ene groep een Dagzet mag lezen en raakt
 *    daarmee domeinregel 7 én 9 (QS8-956). `null` is alleen de schrijver. Er is
 *    geen `visibility` meer in de invoer: die kolom volgt in de database uit de
 *    groep (0371), zodat de twee niet uiteen kunnen lopen.
 */

export const afrondSchema = z.object({
  achieved_level: z.enum(['floor', 'ceiling']),
  note: z
    .string()
    // ⚠️ Eerst schoonmaken, dán oordelen — QS8-506.
    .transform(schoneVrijeTekst)
    .refine((v) => telTekens(v) <= 2000, { error: () => t('validatie.notitie_lang') })
    .nullable(),
});

export type AfrondInvoer = z.infer<typeof afrondSchema>;

export const dagzetSchema = z.object({
  body: z
    .string()
    // ⚠️ Zichtbaar voor de groep zodra er een `group_id` op staat — QS8-507, QS8-956.
    .transform(schoneVrijeTekst)
    .refine((v) => telTekens(v) >= 1, { error: () => t('validatie.dagzet_leeg') })
    .refine((v) => telTekens(v) <= 2000, { error: () => t('validatie.notitie_lang') }),
  weekly_goal_id: z.uuid().nullable(),
  group_id: z.uuid().nullable(),
});

export type DagzetInvoer = z.infer<typeof dagzetSchema>;
