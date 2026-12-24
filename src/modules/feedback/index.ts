// Publieke rand van de module feedback.
// CLAUDE.md: module-communicatie loopt uitsluitend via dit bestand.

export { FEEDBACK_MAX, feedbackSchema, type FeedbackReden } from './feedback-schemas';

export {
  fetchFeedbackVoorBeheerder,
  stuurFeedback,
  FEEDBACK_PER_PAGINA,
  type FeedbackCursor,
  type FeedbackPagina,
  type FeedbackRij,
  type StuurUitkomst,
} from './api';
