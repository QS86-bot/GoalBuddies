/**
 * De componentbibliotheek. Eén import voor elk scherm.
 *
 * ⚠️ Drie regels die in deze componenten zijn ingebakken en die je niet moet
 *    omzeilen door "even zelf" iets te tekenen:
 *
 *    1. `FloorCeiling` en `MemberRow` verbergen tegenslag voor de groep
 *       (domeinregel 7). Ze renderen niets in plaats van iets grijs.
 *    2. `MilestoneProgress` heet zo omdat er nooit een score in mag
 *       (domeinregel 10). Voortgang stijgt; score kan dalen.
 *    3. `AsyncView` dwingt loading, error én leeg af (CLAUDE.md regel 16).
 */

export { AsyncView, Laadstaat } from './AsyncView';
export { KaartSkelet } from './Skelet';
export { laad, terugvalZetters, useAsync, useAsyncMetTerugval } from './useAsync';
export { heeftGrofteWijzer } from './raakmaat';
export { useBladerlijst, type Bladzijde } from './useBladerlijst';
export { bindVertrekwacht, vertrekstap } from './vertrekwacht';
export type { Terugknop, Venster, Vertrekstap, Vertrekwacht, VertrekGebeurtenis } from './vertrekwacht';
export { useVertrekwacht } from './useVertrekwacht';
export { TeBeoordelenKaart } from './TeBeoordelenKaart';
export {
  beoordeelkopSleutel,
  toonBeoordeelkaart,
} from './tebeoordelen';
export { Bevestiging } from './Bevestiging';
export { Avatar } from './Avatar';
export { AvatarKeuze } from './AvatarKeuze';
export { initialen } from './naming';
export { Button, type ButtonVariant } from './Button';
export { Schakelaar } from './Schakelaar';
export { Schakelregel } from './Schakelregel';
export { MeerKnop } from './MeerKnop';
export { Applausrij, type ApplausKnopSoort } from './Applausrij';
export { Pictogramknop, PICTOGRAMKNOP_GLYPHS, type PictogramknopGlyph } from './Pictogramknop';
export { Actiekaart } from './Actiekaart';
export { Afvinkcirkel } from './Afvinkcirkel';
export { Arcering } from './Arcering';
export { Card } from './Card';
export { AlleenSchermlezer } from './AlleenSchermlezer';
export { KAARTSYMBOLEN, type Kaartsymbool } from './kaartsymbolen';
export { Kaartkop } from './Symboolrondje';
export { Kopregel } from './Kopregel';
export { Knoppenrij, knoppenrij } from './Knoppenrij';
export { ChatRegel, type Chatbijlage } from './ChatRegel';
export { Choice, type Optie } from './Choice';
export { CategorieMerk } from './CategorieMerk';
export { Pictogram } from './Pictogram';
export { BETEKENISSEN, PICTOGRAMMEN, PICTOGRAM_BETEKENISSEN, type Betekenis, type PictogramNaam } from './pictogrammen';
export { DatumKeuze } from './DatumKeuze';
export { Kalender, type KalenderDag } from './Kalender';
export { Ritmestrook } from './Ritmestrook';
export { DAGEN_IN_STROOK, ritmestrook, type Strookdag } from './strookdagen';
export { Weekbalken, type WeekbalkRegel } from './Weekbalken';
export { CATEGORIEMERKEN, categoriemerk, type Categoriemerk, type Familie } from './merken';
export { GegroepeerdeKeuze, type Keuzegroep } from './GegroepeerdeKeuze';
export { Meerkeuzelijst } from './Meerkeuzelijst';
export { Deelknop } from './Deelknop';
export { QrCode } from './QrCode';
export { Groepskaart } from './Groepskaart';
export { BEWIJSFOTO_TEKSTEN, CHATFOTO_TEKSTEN, Foto, type FotoProps } from './Foto';
export { CHATDOC_TEKSTEN, Document, type DocumentProps } from './Document';
export { DoelStandKaart, DoelWeekpas } from './DoelStandKaart';
export { HeldEmbleem } from './HeldEmbleem';
export { AdempauzeRoute, adempauzeRouteTekst, type AdempauzeRouteProps } from './AdempauzeRoute';
export { EmptyState } from './EmptyState';
export { Blokfout, Foutbundel, Foutbundelmelding, Foutmelding, useFoutMelden } from './Foutmelding';
export { Field } from './Field';
export { OntdekGroepKaart, type OntdekGroepKaartGegevens } from './OntdekGroepKaart';
export { Ketting } from './Ketting';
export { FloorCeiling } from './FloorCeiling';
export { Meldpaneel, type MeldpaneelProps } from './Meldpaneel';
export { MeridianEmbleem } from './MeridianEmbleem';
export { MemberRow } from './MemberRow';
export { MilestoneProgress } from './MilestoneProgress';
export { Opkomst } from './Opkomst';
export { RisicoBadge } from './RisicoBadge';
export { Taakbalk, useTaakbalkVorm } from './Taakbalk';
export { useMeldingWacht, zetMeldingWacht } from './meldingstip';
export {
  actiefTabblad,
  BREED_VANAF,
  TABBLADEN,
  toontTaakbalk,
  ZONDER_TAAKBALK,
} from './tabbladen';
export type { Tabblad, Taakbalkvorm } from './tabbladen';
export { TabFout } from './TabFout';
export { RootVangnet } from './RootVangnet';
export { Verbindingsbalk } from './Verbindingsbalk';
export { useGehydrateerd } from './useGehydrateerd';
export { Screen, useTerug, type Terug } from './Screen';
export { Paginakop, Streep as Voortgangsstreep, type Paginameldingen } from './Paginakop';
export { alsVoortgang, type Voortgang } from './paginakop-vorm';
export { StreakCounter } from './StreakCounter';
export { Weekpas } from './Weekpas';
export type { WeekpasAanbod, WeekpasWeigering } from './WeekpasAchteraf';
export { Weekplanblok, type WeekplanRegel } from './Weekplanblok';
export { Viering } from './Viering';
export { TaalKeuze } from './TaalKeuze';
export {
  noemtTegenvaller,
  TEGENVALLER_WOORDEN,
  TIP_SETS,
  TIPSET_PER_CATEGORIE,
  tipSetVoor,
  ZEEF_IJKING,
  TIPS_PER_CATEGORIE,
  tipVoorWeek,
  weektip,
  type TipSet,
} from './tips';
export { WeekStartKeuze } from './WeekStartKeuze';
export { Accountregel } from './Accountregel';
export { Body, Caption, Eyebrow, Heading, Sectiekop, Subheading } from './Text';
export { Regel, Regellijst, type Markering, type StipToon, type StipVorm } from './Regel';
export { Sectie } from './Sectie';
export { Toelichting } from './Toelichting';

export {
  bevestigingen,
  type BevestigingsNaam,
  weekdoelActies,
  type BevestigingsTekst,
  type WeekdoelActies,
} from './acties';

export {
  aantalDeeltjes,
  magVieren,
  reeksVoorWeek,
  stipPlek,
  viering,
  weekTitel,
  type Viering as VieringInhoud,
  type VieringSoort,
} from './vieringen';

export { HULPVRAAG_MAX, hulpvraagVoorstel } from './hulpvraag';

export { AdempauzeBericht } from './AdempauzeBericht';
export { adempauzeBerichtVoorstel } from './adempauze-bericht';

export {
  risicoLabel,
  risicoTeken,
  risicoToon,
  risicoUitleg,
} from './risico';

export {
  useHulpvraagVerborgen,
  useNachtuilWeg,
  useVieringenAan,
  useVragenlijstkaartWeg,
  useWeekViering,
  vergeetGevierdeWeken,
} from './voorkeuren';

export { focusRing, motionDuration, useReducedMotion } from './a11y';
export { lettertype } from './lettertype';
export { useTypeschaal } from './useTypeschaal';
export { Lijnpictogram } from './Lijnpictogram';
export { LIJNSET, type Lijnnaam } from './lijnset';
export { bewegingsDuur, bewegingsStijl, type BewegingsStijl } from './beweging';
export { Wachtbalk } from './Wachtbalk';
export {
  VERWACHTE_WACHT_MS,
  voortgangsweergave,
  wachtstand,
  type Voortgangsweergave,
  type Wachtfase,
  type Wachtstand,
} from './wachtvoortgang';
export {
  FLOOR_MARK,
  mijlpaalProcent,
  rangeState,
  kettingLabel,
  kettingVulling,
  besteReeksLabel,
  streakLabel,
  puntenUitleg,
  weekpasUitleg,
  weekpasLabel,
  weekpasAanbod,
  weekpasReddeDezeCyclus,
  weekpasVoortgang,
  type Achieved,
  type AchterafVenster,
  type RangeState,
  type Tone,
  type Viewer,
  type WeeklyGoalStatus,
} from './metrics';
