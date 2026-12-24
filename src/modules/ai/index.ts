// Publieke rand van de module ai.
// CLAUDE.md: module-communicatie loopt uitsluitend via dit bestand.

export {
  fetchJob,
  startAlsHijWacht,
  vraagMijlpaalTip,
  vraagMijlpalen,
  vraagPlan,
  vraagWeekdoelen,
  werkJobAf,
  type Job,
  type DoelToestemming,
  type JobVerwijzing,
  type Uitkomst,
} from './jobs';

export {
  neemTodoVoorstellen,
  vraagTodoVoorstellen,
  werkTodoVoorstellenAf,
  type VoorstelStand,
} from './todo-voorstellen';

export { JOB_STATUSSEN, type JobStatus } from './job-schemas';

export { aiFoutmelding } from './foutmelding';

export {
  haalbaarheidUit,
  mijlpalenUit,
  planUit,
  weekdoelenUit,
  type VoorstelMijlpaal,
  type VoorstelPlan,
  type VoorstelWeekdoel,
} from './uitvoer';

export {
  onvolledigMelding,
  pasPlanToe,
  type PlanUitkomst,
} from './plan-toepassen';

export {
  MAX_MIJLPALEN,
  rijenUitPlan,
  type MijlpaalRij,
  type PlanRijen,
} from './plan-rijen';
