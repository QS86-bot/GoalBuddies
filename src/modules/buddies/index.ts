// Publieke rand van de module buddies.
// CLAUDE.md: module-communicatie loopt uitsluitend via dit bestand.

export {
  archiveerGroep,
  heropenGroep,
  fetchGekoppeldeDoelIds,
  fetchGroep,
  fetchGroepenVanDoel,
  fetchGroepsoverzicht,
  fetchMijnGroepen,
  fetchMijnLidmaatschap,
  fetchUitnodiging,
  koppelDoelAanGroep,
  LEDEN_PER_PAGINA,
  maakGroep,
  neemDeel,
  ontkoppelDoelVanGroep,
  verlaatGroep,
  vernieuwUitnodiging,
  wijzigGroep,
  zetHuddledag,
  zetGroepszichtbaarheid,
  zetUitnodigingIngetrokken,
  type Groep,
  type Lijstgroep,
  type Groepslid,
  type Lidmaatschap,
  type Pagina,
  type Resultaat,
  type Uitnodiging,
  type UitnodigingLid,
  type Vertrek,
} from './api';

export {
  beslissendeGroep,
  enigeOfGekozen,
  isTeamgroep,
  koppelbareGroepen,
  type DoelGroep,
} from './deling';

export {
  bevestigDelen,
  deelweg,
  fetchDeelbevestigingen,
  koppelvraag,
  type Deelstand,
} from './deelbevestiging';

export {
  beginfase,
  deelbaarBericht,
  deelbareKaart,
  deelbareUitnodiging,
  uitnodigingsBericht,
  type Beginfase,
} from './samen';

export {
  fetchProfielDoelen,
  fetchProfielGroepen,
  fetchProfielVanLid,
  fetchProfielWeekdoelen,
  isEigenTab,
  profielTabs,
  type GedeeldeGroep,
  type LidProfiel,
  type ProfielDoel,
  type ProfielTab,
  type ProfielWeekdoel,
} from './profiel';

export {
  BIJLAGE_BEWAARDAGEN,
  CHATFOTO_BUCKET,
  CHATFOTO_MAX_BYTES,
  CHATFOTO_TYPES,
  chatfotoPad,
  keurChatfoto,
  metGetekendeChatfotos,
} from './chatfoto';

export {
  CHATDOC_BUCKET,
  CHATDOC_GELDIGHEID_S,
  CHATDOC_MAX_BYTES,
  CHATDOC_NAAM_MAX,
  CHATDOC_TYPES,
  chatdocPad,
  keurChatdoc,
  schoneBestandsnaam,
  soortUitPad,
  tekenChatdoc,
} from './chatdoc';

export {
  actieVoor,
  lidmaatschapStand,
  titelIsVerlopen,
  toontDoelen,
  uitnodigingsStand,
  type Actie,
  type LidmaatschapStand,
  type UitnodigingsStand,
} from './uitnodiging-stand';

export {
  maakToetredenSlot,
  toetredenMetSlot,
  type ToetredenUitvoer,
} from './uitnodiging-toetreden';

export {
  bewaarOpenstaandeUitnodiging,
  bewaarToegetredenGroep,
  openstaandeUitnodiging,
  isVanAnder,
  padVoorUitnodiging,
  toegetredenGroep,
  UITNODIGING_GELDIG_UREN,
  vergeetOpenstaandeUitnodiging,
  vergeetToegetredenGroep,
  type OpenstaandeUitnodiging,
} from './pending';

export {
  beslisVerzoek,
  fetchOntdekteGroepen,
  fetchOpenstaandeVerzoeken,
  fetchMijnOpenAanvragen,
  fetchVerzoekenOver,
  GROEPEN_PER_PAGINA,
  trekAanvraagIn,
  vraagLidmaatschapAan,
  zetOntdekbaar,
  type Lidmaatschapsverzoek,
  type Verleden,
  type Verledensoort,
  groepsKaartVan,
  type OntdekteGroep,
} from './ontdekken';

export type { Buddyzoekstand } from './wachtrij';
export {
  ALTERNATIEVEN_MAX,
  fetchBuddyzoekAlternatieven,
  fetchBuddyzoekopdrachtenOver,
  fetchBuddyzoekStand,
  isVerlopen,
  kiesAlternatieven,
  stopBuddyZoeken,
  verloopdatumTekst,
  zoekBuddies,
} from './wachtrij';

export { fetchDezeWeek, type DezeWeekPerLid } from './deze-week';
export { fetchPauzes, type PauzePerLid } from './pauzes';
export { fetchGroepXp, type NiveauPerLid } from './groep-xp';
export {
  fetchGroepstoestemmingen,
  legStandaardVast,
  zetGroepstoestemming,
  TOESTEMMING_TEKSTVERSIE,
  type Toestemmingsantwoord,
  type Groepstoestemming,
  type Herkomst,
} from './toestemming';
export {
  blokkeer,
  deblokkeer,
  fetchBlokkades,
  fetchMeldingenOver,
  fetchOpenstaandeMeldingen,
  handelMeldingAf,
  meldBericht,
  meldPersoon,
  onderwerpNaam,
  verwijderLid,
  type Blokkade,
  type Meldingcursor,
  type OpenstaandeMelding,
} from './veiligheid';
export { meldZinTerug } from './zin-melden';

export {
  meldredenLabels,
  MELDREDENEN,
  TOELICHTING_MAX,
  type Meldreden,
} from './veiligheid-schemas';

export { fetchKettingStand } from './ketting';

export {
  GOEDKEURING_REDENEN,
  goedkeuringMeldingen,
  zetGroepsgoedkeuring,
  type GoedkeuringReden,
} from './goedkeuring-zet';
export {
  goedkeuringPoort,
  leesGoedkeuringVerplicht,
  type GoedkeuringGroep,
  type GoedkeuringPoort,
} from './goedkeuring-poort';

export {
  fetchGroepsteller,
  fetchKlassement,
  fetchUitnodigingWeg,
  fetchMijnKlassementen,
  kanKlassementZetten,
  klikKlassementUitnodigingWeg,
  toonKlassementUitnodiging,
  toonVindbaarZin,
  kijkerOntbreekt,
  leesVanafJa,
  vervaltBijArchiveren,
  klassementPlek,
  type KlassementPlek,
  type KlassementUitkomstVorm,
  klassementMeldingen,
  zetGroepsklassement,
  type Groepsteller,
  type KlassementGroep,
  type Klassementsrij,
} from './klassement';

export {
  groepsperiodeVan,
  huidigeGroepsperiode,
  isHuddledagOp,
  isHuddledagVandaag,
} from './periods';

export {
  bewaarChatCache,
  chatUitCache,
  fetchChat,
  stuurBericht,
  verwijderBericht,
  volgChat,
  type ChatBericht,
  type ChatCursor,
  type ChatPagina,
} from './chat';

export {
  BERICHT_MAX,
  BERICHTEN_PER_PAGINA,
  berichtSchema,
  cursorVan,
  isSysteembericht,
  SYSTEEM_GEBEURTENISSEN,
  voegSamen,
  type BerichtInvoer,
  type SysteemGebeurtenis,
  soortBijlage,
} from './chat-schemas';

export {
  bewaarWeekafsluiting,
  fetchWeekafsluiting,
  fetchWeekafsluitingReacties,
  type ReactieCursor,
  type ReactiePagina,
  reageerOpAntwoord,
  REACTIES_PER_PAGINA,
  verwijderReactie,
  verwijderWeekafsluiting,
} from './weekafsluiting';

export {
  ANTWOORD_MAX,
  groepeerReacties,
  heeftInhoud,
  REACTIE_MAX,
  reactieSchema,
  voegReactiesSamen,
  beginwaardeVraag1,
  magOvernemenUitDagzetten,
  voorstelUitDagzetten,
  vragen,
  weekafsluitingSchema,
  type Antwoord,
  type AntwoordVeld,
  type Reactie,
  type WeekafsluitingInvoer,
} from './weekafsluiting-schemas';

export {
  bewijseisLabels,
  BEWIJSEISEN,
  CODE_ALFABET,
  CODE_LENGTE,
  codeSchema,
  groepPatchSchema,
  groepSchema,
  huddledagen,
  huddledagLabel,
  isCodeVorm,
  GOEDKEURINGSREGELS,
  goedkeuringsregelLabels,
  goedkeuringsregelUitleg,
  leesGoedkeuringsregel,
  leesVoertaal,
  leesZichtbaarheid,
  leesKlassementAan,
  uitnodigingKlassementTekst,
  normaliseerCode,
  leesSeizoenscadans,
  QUORUM_MAX,
  QUORUM_MIN,
  SEIZOENSCADANSEN,
  seizoenscadansLabels,
  OMSCHRIJVING_MAX,
  toonCode,
  UITDAGING_REGELS_MAX,
  uitnodigingsLink,
  voertaalLabels,
  VOERTALEN,
  zichtbaarheidLabels,
  zichtbaarheidUitleg,
  ZICHTBAARHEDEN,
  type Bewijseis,
  type Goedkeuringsregel,
  type GroepInvoer,
  type Seizoenscadans,
  type GroepPatch,
  type Voertaal,
  type Zichtbaarheid,
} from './schemas';

export {
  kentGebeurtenis,
  oudLid,
  systeemberichtTekst,
} from './systeemberichten';
export {
  gevouwenTekst,
  voegNamenSamen,
  vouwSysteemberichten,
  type ChatRegelItem,
} from './systeemberichten-vouwen';
export type { SysteembericthInvoer } from './systeemberichten';

// Mensen zoeken buiten je eigen groepen — QS8-476.
export {
  MENSEN_PER_PAGINA,
  ZOEKTERM_MIN,
  termIsLangGenoeg,
  zoekMensen,
} from './zoeken';
export type { GevondenPersoon } from './zoeken';

export { fetchGroepGedempt, zetGroepGedempt } from './demping';
export {
  fetchMijnPorren,
  fetchPorbareLeden,
  geefPor,
  fetchPorpushAan,
  fetchPorrenUit,
  zetPorrenGezien,
  zetPorrenUit,
  type MijnPor,
  type PorbaarLid,
  type PorUitkomst,
} from './porren';
export {
  beantwoordPor,
  fetchMijnPorantwoorden,
  PORANTWOORDEN,
  // QS8-1065 exporteert al een `AntwoordUitkomst` (groepsuitnodiging); deze heet daarom naar de por.
  type AntwoordUitkomst as PorantwoordUitkomst,
  type MijnPorantwoord,
  type Porantwoord,
} from './porantwoord';
export { deelPrestatie, leesDeelUitslag, type DeelUitslag } from './prestatie-delen';
export {
  groepeerKlassementen,
  naarKlassementenRij,
  ontdubbelRijen,
  toonAlleLeden,
  type Klassementkaart,
  type KlassementenRij,
  type Klassementregel,
} from './klassementen-vorm';
export { fetchUitdaging, meldUitdaging, startUitdaging, stopUitdaging } from './uitdaging';
export { bannervorm, meldbareUitdaging, type Bannervorm, type Uitdaging, type Uitdagingstand } from './uitdaging-vorm';
export { uitdagingseinde, uitdagingsstarten } from './periods';

export {
  fetchGroepskaartSignalen,
  GROEPSKAARTEN_PER_VERZOEK,
  type Groepssignalen,
  type KaartLid,
} from './groepskaart';
export { groepenMetZinTerug } from './zin-terug-mag';

export {
  beantwoordGroepsuitnodiging,
  fetchMijnGroepsuitnodigingen,
  fetchUitnodigbareGroepen,
  nodigUitVoorGroep,
  type AntwoordReden,
  type AntwoordUitkomst,
  type Groepsuitnodiging,
  type UitnodigbareGroep,
  type UitnodigReden,
  type UitnodigUitkomst,
} from './profiel-uitnodiging';
export { fetchPrivacystanden, type GroepPrivacy } from './privacy-api';
export {
  privacyregels,
  REGELS as PRIVACYREGELS,
  samenvattingVoor,
  ZICHTBAAR as PRIVACY_ZICHTBAAR,
  type Privacystand,
} from './privacyregels';
