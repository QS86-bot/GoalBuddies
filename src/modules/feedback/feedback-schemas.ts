import { z } from 'zod';

import { schoneVrijeTekst, telTekens } from '../../shared/tekst';

/** De grens van CHECK `feedback_tekst_lengte` (0440), in codepunten. */
export const FEEDBACK_MAX = 2000;

/** Waarom feedback niet aankwam. Het scherm vertaalt deze; `fout` is al het andere. */
export type FeedbackReden = 'leeg' | 'te_lang' | 'limiet' | 'fout';

export const feedbackSchema = z
  .string()
  .transform(schoneVrijeTekst)
  .superRefine((tekst, ctx) => {
    if (tekst === '') ctx.addIssue({ code: 'custom', message: 'leeg' });
    else if (telTekens(tekst) > FEEDBACK_MAX) ctx.addIssue({ code: 'custom', message: 'te_lang' });
  });
