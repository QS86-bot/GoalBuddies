// Publieke rand van de module goals.
// CLAUDE.md: module-communicatie loopt uitsluitend via dit bestand.

export {
  DRUKTES,
  ERVARINGEN,
  maakProefplan,
  PROEFPLAN_BEWAARDAGEN,
  PROEFPLAN_WEKEN,
  proefplanInvoerSchema,
  type ProefplanInvoer,
  type Drukte,
  type Ervaring,
  type ProefWeek,
  type Proefplan,
} from './proefplan';
export {
  bewaarProefplan,
  fetchMijnProefplan,
  proefplanSleutel,
  trekProefplanIn,
  wisMijnProefplan,
  type WachtendProefplan,
} from './proefplan-mee';
export { maakDoelVanProefplan } from './proefplan-toepassen';

export {
  dagenOntbreken,
  dagenUitKeuze,
  dagopties,
  GEEN_DAGEN,
  GEEN_PLAFOND,
  vloerOntbreekt,
  type Dagoptie,
  type Dagvelden,
} from './ritme-invoer';

export {
  BADGES,
  badgeLabels,
  badgeUitleg,
  kentBadge,
  type Badge,
  type VerdiendeBadge,
} from './badges';

export { BADGE_WAARDE, ZELDZAAMHEDEN, type BadgeWaarde, type Zeldzaamheid } from './badge-zeldzaamheid';
export { fetchBadges } from './badges-api';

export { naEenNieuwDoel, naarSamen, SAMEN } from './doelroute';
export { leesDoelvoorzet, naarNieuwDoel, type Doelvoorzet } from './doelvoorzet';

export {
  fetchDoel,
  fetchDoelen,
  heeftActiefDoel,
  fetchKoppelbareDoelen,
  fetchDoelnamen,
  maakDoel,
  PER_PAGINA,
  rondDoelAf,
  wijzigDoel,
  zetArchief,
  zetStreefdatum,
  type Afronding,
  type Doel,
  type DoelMetVoortgang,
  type Doelnaam,
  type Pagina,
  type Resultaat,
} from './api';

export {
  ARGUMENT_MAX,
  ARGUMENT_MIN,
  deadlineVerzoekSchema,
  type DeadlineVerzoekInvoer,
} from './deadline-schemas';

export {
  beslisDeadlineVerzoek,
  fetchLaatsteBesluit,
  fetchOpenVerzoek,
  uitstelGevraagd,
  fetchOpenVerzoekenVoorGroep,
  trekDeadlineVerzoekIn,
  VERZOEKEN_PER_PAGINA,
  vraagDeadlineVerschuiving,
  type DeadlineVerzoek,
} from './deadline';

export {
  afsluitbareCyclus,
  huidigeCyclus,
  inCoulanceperiode,
  zojuistAfgeslotenCyclus,
} from './cycles';

export {
  annuleerAdempauze,
  fetchAdempauzes,
  planAdempauze,
  type IngeplandePauze,
  type Adempauze,
} from './adempauze';

export {
  berichtGroepen,
  berichtMagBij,
  pauzeMetBericht,
  stuurLos,
  stuurLosMetRem,
  type BerichtGroep,
  type BerichtUitkomst,
} from './adempauze-bericht';

export {
  MAX_ADEMPAUZE_CYCLI,
  periodeUitDatums,
  type AdempauzePeriode,
} from './adempauze-periode';

export {
  fetchMijlpaalTips,
  fetchVolgendeMijlpalen,
  herordenMijlpalen,
  maakMijlpaal,
  terugzetstand,
  volgendeMijlpaal,
  verwijderMijlpaal,
  wijzigMijlpaal,
  zetMijlpaalStatus,
  type Mijlpaaltip,
  type Terugzetstand,
} from './mijlpalen';

export {
  MIJLPAAL_TITEL_MAX,
  mijlpaalSchema,
  verplaats,
  type MijlpaalInvoer,
  type MijlpaalStatus,
} from './mijlpaal-schemas';

export { fetchGevoeligheden, fetchGevoeligheid, zetGevoeligheid, type GevoeligAntwoord } from './gevoeligheid';
export { andereTitel } from './titelwijziging';
export { bewaarInterview, fetchInterview, type Interview } from './interview';

export {
  ANTWOORD_MAX,
  GESPIEGELDE_VELDEN,
  heeftAntwoorden,
  interviewStappen,
  interviewSchema,
  LEEG_INTERVIEW,
  SPIEGELING,
  spiegelpatch,
  urenUitTekst,
  vulVoorUitDoel,
  type DoelVoorvulling,
  type GespiegeldVeld,
  type InterviewInvoer,
  type Voorvulling,
} from './interview-schemas';

export {
  fetchDoorschuifbaar,
  fetchMijlpalen,
  fetchWachtendeWeken,
  fetchDoelenZonderBeoordelaar,
  doelenZonderBeoordelaar,
  type KoppelingMetLeden,
  fetchWeekdoelen,
  maakWeekdoel,
  schuifDoor,
  sluitWeekdoelAf,
  verwijderWeekdoel,
  type Mijlpaal,
  type MijlpaalOpDoel,
  type Weekdoel,
} from './weekly';

export { weekdoelSchema, type AfrondInvoer, type WeekdoelInvoer } from './weekly-schemas';

export { verwijderDoel } from './api';
export { fetchWeekpasStanden, type WeekpasStanden } from './weekpas';
export { fetchPuntenDezeWeek } from './punten-week';

export { fetchDoelStanden, type DoelStand, type Reeks } from './stand';
export { doelIdsInBeeld } from './doelen-in-beeld';

export {
  fetchAdempauzeRoutes,
  fetchWeekpasVensters,
  weekpasAchterafMeldingen,
  zetWeekpasAchterafIn,
  type AdempauzeRoute,
  type AdempauzeRoutes,
  type WeekpasVenster,
  type WeekpasVensters,
} from './weekpas-achteraf';

export { fetchRisico, fetchRisicos, type Risico } from './risico';

export {
  CATEGORIEEN,
  CATEGORIE_GROEPEN,
  categorieKeuzegroepen,
  groepLabels,
  DOELGEBEURTENISSEN,
  MAX_DAGEN_PER_WEEK,
  niveauUitDagen,
  teltDagen,
  leesRitme,
  RITMES,
  ritmeLabels,
  ritmeUitleg,
  DOELGEBEURTENISSEN_CLIENT,
  categorieLabels,
  datumLigtInDeToekomst,
  doelPatchSchema,
  doelSchema,
  STATUSSEN,
  type Categorie,
  type DoelInvoer,
  type DoelPatch,
  type DoelStatus,
  type Ritme,
} from './schemas';

export {
  fetchIngeschovenDezeCyclus,
  fetchWeekplan,
  herordenWeekplan,
  maakWeekplan,
  startWeekplanstapNu,
  stelWeekplanstapBij,
  verwijderWeekplanstap,
  type Weekplanstap,
} from './weekplan';

export {
  isPlanstapReden,
  MAX_PLANSTAPPEN,
  meldingBijReden,
  meldingZonderDagen,
  PLANSTAP_REDENEN,
  planstapWijzigSchema,
  weekplanSchema,
  weekplanstapSchema,
  type PlanstapReden,
  type PlanstapWijziging,
  type WeekplanInvoer,
  type WeekplanstapInvoer,
} from './weekplan-schemas';

export { fetchWeekbalken } from './overzicht';
export {
  laatsteCycli,
  standUitWeekdoelen,
  WEKEN_IN_OVERZICHT,
  type Weekbalk,
  type Weekstand,
} from './overzicht-stand';

export {
  eigenGevoelSchoon,
  gevoelLabels,
  GEVOELENS,
  LEGE_VRAGENLIJST,
  MAX_EIGEN_GEVOEL,
  MAX_FOCUSGEBIEDEN,
  MINUTEN_OPTIES,
  MOMENTEN,
  minutenLabels,
  momentLabels,
  beantwoordeVragen,
  heeftVragenlijstAntwoord,
  patchUitVragenlijst,
  urenPerWeekUitMinuten,
  valkuilAntwoord,
  valkuilLabels,
  VALKUILEN,
  vragenlijstSchema,
  type Gevoel,
  type GevoelWissen,
  type Minuten,
  type Moment,
  type Valkuil,
  type VragenlijstInvoer,
  type VragenlijstVelden,
} from './vragenlijst-schemas';

export {
  PROFIELCONTEXT,
  PROFIELSPIEGELING,
  vulVoorInterview,
  vulVoorUitProfiel,
  type Interviewvulling,
  type ProfielContextVeld,
  type ProfielVoorvulling,
  type Voorvulbron,
} from './interview-schemas';

export {
  SJABLONEN,
  sjabloonRijen,
  sjabloonTeksten,
  zoekSjablonen,
  type Sjabloon,
  type SjabloonId,
  type SjabloonRijen,
} from './sjablonen';
export {
  BESCHERMING_MAX_PAGINAS,
  BESCHERMING_PAGINA,
  fetchEigenBeschermdeWeken,
  type Beschermingsrijen,
} from './beschermde-weken';
