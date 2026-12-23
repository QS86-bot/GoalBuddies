import { t } from '../../shared/i18n';

import type { Tables } from '../../lib/database.types';
import { reportError } from '../../lib/observability';
import { supabase } from '../../lib/supabase';
import { type Gebruikerscyclus, type UserClock } from '../../shared/time';
import { invoerfout, type Resultaat } from '../../shared/api';

import { kiesLaatsteCyclus, mogelijkeCyclusstarts } from './cyclusgrens';
import { huidigeCyclus } from './cycles';

import { weekdoelSchema, type WeekdoelInvoer } from './weekly-schemas';

// ⚠️ Opnieuw geëxporteerd zodat de aanroepers via `modules/<naam>/index.ts`
//    ongemoeid blijven. De definitie staat sinds 25-08-2026 in `shared/api`;
//    hij stond hiervoor zeven keer woordelijk in deze codebase.
export type { Resultaat };

/**
 * Weekdoelen: het hart van het model.
 *
 * ⚠️ Geen enkele functie hier rekent zelf een week uit. Alles gaat via
 *    `shared/time`, en de klok van de gebruiker komt uit zijn profiel
 *    (CLAUDE.md, correctheidsregel 7). Een weekdoel met een handmatig getypte
 *    `cycle_start_date` is een bug die zich pas maanden later laat zien, als
 *    iemand met een andere week-startdag hem probeert af te ronden.
 */

export type Weekdoel = Tables<'weekly_goals'>;


/**
 * De weekdoelen van één cyclus, over alle doelen van de gebruiker heen.
 *
 * Eén query met een join op `goals`, want het scherm "Vandaag" toont ze door
 * elkaar en niet per doel gegroepeerd.
 *
 * ⚠️ **Geen exacte match op de berekende cyclus** — zie
 *    `mogelijkeCyclusstarts()`. Staan er rijen in beide cycli, dan wint de
 *    látere: dat is de cyclus waar de gebruiker zijn weekdoelen in heeft staan,
 *    en niet de cyclus die zijn apparaat er op dit moment van maakt.
 */
export async function fetchWeekdoelen(
  userId: string,
  cyclus: Gebruikerscyclus,
): Promise<readonly Weekdoel[]> {
  const { data, error } = await supabase()
    .from('weekly_goals')
    .select('*, goals!inner(owner_id)')
    .eq('goals.owner_id', userId)
    .in('cycle_start_date', mogelijkeCyclusstarts(cyclus))
    .order('created_at', { ascending: true })
    .limit(100);

  if (error) {
    reportError(error, 'weekly.list', { user_id: userId });
    throw new Error(t('weekdoel.laden_mislukt'));
  }

  return kiesLaatsteCyclus((data ?? []) as unknown as Weekdoel[]);
}

/**
 * Gemiste weken uit eerdere cycli die je nog kunt meenemen — QS8-47, QS8-106.
 *
 * ⚠️ Alleen `missed`, en dat is geen filter maar de hele voorwaarde. Sinds
 *    migratie 0045 accepteert `markeer_doorgeschoven()` uitsluitend een week die
 *    de rollover al als gemist heeft afgestempeld; alles daarvoor geeft
 *    `not_missed` terug. Zou dit ook `todo` of `cancelled` ophalen, dan bood het
 *    scherm een knop aan die de database gegarandeerd weigert.
 *
 * ⚠️ **Dit is privé en het hoort nergens op een groepsscherm.** Een lijst
 *    gemiste weken is precies wat `weekly_goals_select` in EPIC 5 lekte en wat
 *    migratie 0019 heeft dichtgezet. De filter op `owner_id` is hier de
 *    leesbaarheid voor de volgende lezer; de afdwinging zit in RLS.
 *
 * ⚠️ De huidige cyclus valt erbuiten. Doorschuiven naar de week waar je al in
 *    zit is zinloos, en `maakWeekdoel()` zou dan een tweede rij in dezelfde
 *    cyclus zetten — precies de dubbele-rij-situatie waar Q-TODO A37 nog over
 *    openstaat.
 */
export async function fetchDoorschuifbaar(
  userId: string,
  klok: UserClock,
): Promise<readonly Weekdoel[]> {
  const { data, error } = await supabase()
    .from('weekly_goals')
    .select('*, goals!inner(owner_id)')
    .eq('goals.owner_id', userId)
    .eq('status', 'missed')
    .lt('cycle_start_date', huidigeCyclus(klok).startDate)
    .order('cycle_start_date', { ascending: false })
    .limit(20);

  if (error) {
    reportError(error, 'weekly.carryable', { user_id: userId });
    throw new Error(t('weekdoel.open_laden'));
  }

  return (data ?? []) as unknown as Weekdoel[];
}

/** Hoeveel wachtende weken het blok op Vandaag hoogstens toont. Elke kaart haalt zelf vragen en bewijseis op. */
const MAX_WACHTENDE_WEKEN = 20;

/**
 * Je eigen ingediende weken die nog op een buddy wachten en niet in de gewone lijst staan — QS8-1011.
 *
 * ⚠️ Verzet je je startdag, of is de week voorbij, dan vraagt `fetchWeekdoelen()` de week niet meer op. De vraag van
 *    een buddy en de knop om opnieuw in te dienen staan alleen op de weekkaart, dus dan kon je niet meer antwoorden.
 *
 * ⚠️ `inBeeld` en geen datumgrens: wat de gewone lijst toont hangt van de coulance en `kiesLaatsteCyclus()` af, en een
 *    tweede versie van die regel hier loopt vroeg of laat uiteen. Dan staat een week dubbel, of nergens.
 *
 * ⚠️ De filter op `owner_id` is hier nodig en geen herhaling van RLS: een groepsgenoot mag jouw ingediende week lezen,
 *    dus zonder de filter stond die van een ander in dit blok.
 */
export async function fetchWachtendeWeken(
  userId: string,
  inBeeld: readonly string[],
): Promise<readonly Weekdoel[]> {
  const basis = supabase()
    .from('weekly_goals')
    .select('*, goals!inner(owner_id)')
    .eq('goals.owner_id', userId)
    .eq('status', 'pending');

  const { data, error } = await (inBeeld.length === 0 ? basis : basis.not('id', 'in', `(${inBeeld.join(',')})`))
    .order('cycle_start_date', { ascending: false })
    .order('id', { ascending: true })
    .limit(MAX_WACHTENDE_WEKEN);

  if (error) {
    reportError(error, 'weekly.waiting', { user_id: userId });
    throw new Error(t('weekdoel.open_laden'));
  }

  return (data ?? []) as unknown as Weekdoel[];
}

/** Eén koppeling van een eigen doel, met wat er nodig is om te zien of er nog iemand kan goedkeuren — QS8-1017. */
export interface KoppelingMetLeden {
  readonly goal_id: string;
  readonly groups: {
    readonly status: string;
    readonly group_members: readonly { readonly user_id: string; readonly status: string }[];
  } | null;
}

/**
 * Welke van deze doelen nu niemand hebben die een week kan goedkeuren — QS8-1017.
 *
 * ⚠️ **Dezelfde toets als `heeft_nog_beoordelaar()` (0147)**: een koppeling met een actieve of slapende groep waarin
 *    een actief lid zit dat niet de eigenaar is. Een slapende groep telt mee sinds 0432 (QS8-1050, besluit A): haar
 *    leden kunnen nog keuren. Wijkt deze kopie af, dan zegt het blok "er is niemand" terwijl de database een buddy
 *    ziet, of andersom. `tests/rls/wachtende-weken.test.ts` legt de twee naast elkaar.
 *
 * ⚠️ Een doel zonder één koppeling valt er ook onder: voor de week maakt het niet uit of je nooit deelde of ontkoppelde.
 */
export function doelenZonderBeoordelaar(
  goalIds: readonly string[],
  koppelingen: readonly KoppelingMetLeden[],
  userId: string,
): ReadonlySet<string> {
  const metBeoordelaar = new Set(
    koppelingen
      .filter(
        (k) =>
          (k.groups?.status === 'active' || k.groups?.status === 'sleeping') &&
          k.groups.group_members.some((m) => m.status === 'active' && m.user_id !== userId),
      )
      .map((k) => k.goal_id),
  );
  return new Set(goalIds.filter((id) => !metBeoordelaar.has(id)));
}

/** Het plafond op koppelingen in één verzoek: twintig wachtende weken maal een handvol groepen per doel. */
const MAX_KOPPELINGEN = 200;

/**
 * De doelen van je wachtende weken waar nu niemand meer is die kan goedkeuren — QS8-1017, voor het blok op Vandaag.
 *
 * ⚠️ Eén verzoek voor alle doelen samen (regel 12). `goal_group_links_select` en `group_members_select` geven alleen
 *    groepen waar je zelf in zit; voor de eigenaar is dat hetzelfde antwoord, want vertrekken haalt de koppeling weg (0102).
 *
 * ⚠️ Gebruiksgemak en geen grens: of een week vanzelf wordt goedgekeurd, beslist `vastgelopen_goedkeuringen()`. Daarom
 *    belooft de tekst bij zo'n week ook niets over vanzelf goedkeuren.
 */
export async function fetchDoelenZonderBeoordelaar(
  userId: string,
  goalIds: readonly string[],
): Promise<ReadonlySet<string>> {
  if (goalIds.length === 0) return new Set();

  const { data, error } = await supabase()
    .from('goal_group_links')
    .select('goal_id, groups(status, group_members(user_id, status))')
    .in('goal_id', [...new Set(goalIds)])
    .order('goal_id', { ascending: true })
    .order('group_id', { ascending: true })
    .limit(MAX_KOPPELINGEN);

  if (error) {
    reportError(error, 'weekly.waitingReviewers', { user_id: userId });
    throw new Error(t('weekdoel.open_laden'));
  }

  return doelenZonderBeoordelaar(goalIds, (data ?? []) as unknown as KoppelingMetLeden[], userId);
}

/**
 * Eén mijlpaal, voor zover een weekdoelformulier en het bewerkformulier hem nodig
 * hebben.
 *
 * ⚠️ **`description` staat er sinds 28-08 bij, en dat is een reparatie en geen
 *    uitbreiding.** `wijzigMijlpaal()` stuurt titel, omschrijving én streefdatum
 *    in één UPDATE, zoals `mijlpaalSchema` voorschrijft. Zonder dit veld had het
 *    bewerkscherm geen andere keus dan `description: null` mee te sturen, en dan
 *    wist elke titelcorrectie stilzwijgend de omschrijving. Het type dwingt de
 *    juiste waarde af in plaats van hem te laten raden.
 */
export type Mijlpaal = Pick<
  Tables<'milestones'>,
  'id' | 'title' | 'status' | 'order_index' | 'target_date' | 'description'
>;

/**
 * Een mijlpaal zoals het doelscherm hem toont, met het moment van afvinken —
 * QS8-919. Een eigen type, omdat alleen dat scherm het venster hoeft te kennen.
 */
export type MijlpaalOpDoel = Mijlpaal & Pick<Tables<'milestones'>, 'completed_at'>;

/**
 * De mijlpalen van een doel, op volgorde — QS8-43, QS8-112.
 *
 * ⚠️ `dropped` valt af. Een laten vallen mijlpaal is geen keuze meer om een
 *    weekdoel onder te hangen, en hem tonen zou de lijst vullen met dingen die
 *    je juist hebt weggestreept.
 *
 * ⚠️ Sorteert op `order_index` en niet op datum. De volgorde van mijlpalen is
 *    de volgorde die de gebruiker (of de Doelcoach) heeft gekozen; `target_date`
 *    mag leeg zijn en is dus geen betrouwbare sorteersleutel.
 */
export async function fetchMijlpalen(goalId: string): Promise<readonly MijlpaalOpDoel[]> {
  const { data, error } = await supabase()
    .from('milestones')
    .select('id, title, status, order_index, target_date, description, completed_at')
    .eq('goal_id', goalId)
    .neq('status', 'dropped')
    .order('order_index', { ascending: true })
    .limit(50);

  if (error) {
    reportError(error, 'goals.milestones', { goal_id: goalId });
    throw new Error(t('weekdoel.mijlpalen_laden'));
  }

  return data ?? [];
}


/**
 * Voegt een weekdoel toe — QS8-43 en QS8-44.
 *
 * ⚠️ `cycle_start_date` wordt hier berekend uit de klok van de gebruiker, niet
 *    door de aanroeper meegegeven. Dat is het hele punt van deze functie: er is
 *    precies één plek waar een weekdoel aan een cyclus wordt gekoppeld.
 *
 * ⚠️ **Er stond hier ook een `cycle_index`, en die is met QS8-147 weg.** Om hem
 *    te vullen deed elke aanroeper eerst `eersteCyclusVanDoel()` — één extra
 *    query vóór élk aanmaken — voor een kolom die nergens gelezen werd. Migratie
 *    0185 heeft hem laten vallen; de onderbouwing staat in die kop en in
 *    `docs/decisions/2026-09-07-een-kolom-die-alleen-geschreven-werd.md`.
 */
export async function maakWeekdoel(
  klok: UserClock,
  invoer: WeekdoelInvoer,
): Promise<Resultaat<Weekdoel>> {
  const gevalideerd = weekdoelSchema.safeParse(invoer);
  if (!gevalideerd.success) {
    return { ok: false, melding: invoerfout(gevalideerd.error, t('doel.invoer')) };
  }

  const cyclus = huidigeCyclus(klok);

  const { data, error } = await supabase()
    .from('weekly_goals')
    .insert({
      goal_id: gevalideerd.data.goal_id,
      milestone_id: gevalideerd.data.milestone_id,
      title: gevalideerd.data.title,
      floor_text: gevalideerd.data.floor_text,
      ceiling_text: gevalideerd.data.ceiling_text,
      /**
       * ⚠️ **De ontbrekende schakel van QS8-253, gesloten in QS8-260.** 0140 gaf
       *    `weekly_goals` deze twee kolommen, de CHECK, de trigger en de
       *    kolomgrant; `weekdoelSchema` valideert ze en het dashboard leest ze.
       *    Deze regels stonden er niet, dus `ceiling_days` was in de praktijk
       *    altijd NULL en gedroeg élk weekdoel zich zoals vóór A53.
       *
       * ⚠️ **Er is met opzet géén UPDATE-grant op deze twee.** `ceiling_days` ís
       *    het oordeel over de week: wie hem halverwege van 5 naar 3 zet, haalt
       *    zijn plafond met terugwerkende kracht. Ze horen dus alleen bij het
       *    aanmaken, en dat is precies wat deze insert doet.
       */
      floor_days: gevalideerd.data.floor_days,
      ceiling_days: gevalideerd.data.ceiling_days,
      cycle_start_date: cyclus.startDate,
    })
    .select('*')
    .single();

  if (error) {
    reportError(error, 'weekly.create', { goal_id: gevalideerd.data.goal_id });
    return { ok: false, melding: t('weekdoel.opslaan_mislukt') };
  }

  return { ok: true, waarde: data };
}

/**
 * Verwijdert een weekdoel dat je net per ongeluk hebt aangemaakt — migratie 0046.
 *
 * ⚠️ Dit is niet de tegenhanger van `sluitWeekdoelAf()` maar het uitzonderingspad
 *    ernaast. Afsluiten is een besluit over een week die je niet gaat halen, en
 *    dat kost een minpunt zodra de cyclus verstrijkt. Verwijderen is voor de
 *    dubbele invoer en het weekdoel onder het verkeerde doel: het mag alleen
 *    zolang de rij vers is (`bedenktijd()`, nu 24 uur), nog op `todo` staat en er
 *    geen voltooiing aan hangt.
 *
 * ⚠️ De reden komt terug zodat het scherm hem kan tonen. Een verwijdering die
 *    stil niets doet is hier het verkeerde faalgedrag — de gebruiker verwacht
 *    het resultaat te zien.
 */
export async function verwijderWeekdoel(id: string): Promise<Resultaat<true>> {
  const { data, error } = await supabase().rpc('verwijder_weekdoel', {
    p_weekly_goal_id: id,
  });

  if (error) {
    reportError(error, 'weekly.delete');
    return { ok: false, melding: t('weekdoel.verwijderen_mislukt') };
  }

  const uitkomst = (data ?? {}) as { ok?: boolean; reason?: string };
  if (uitkomst.ok !== true) {
    return { ok: false, melding: verwijderMelding(uitkomst.reason) };
  }

  return { ok: true, waarde: true };
}

function verwijderMelding(reden: string | undefined): string {
  switch (reden) {
    case 'te_oud':
      return t('weekdoel.te_oud');
    case 'not_open':
      return t('weekdoel.al_gebeurd');
    case 'heeft_voltooiing':
      return t('weekdoel.al_ingediend');
    default:
      return t('weekdoel.verwijderen_mislukt');
  }
}

/**
 * Sluit een weekdoel af — A40, migratie 0045.
 *
 * ⚠️ Heette `verwijderWeekdoel()` en gooide de rij ook echt weg. Dat was een
 *    gat: de rollover stempelt een week pas ná afloop als gemist, dus wie zijn
 *    weekdoel wiste vóórdat de cyclus sloot, had die week nooit gemist — geen
 *    minpunt, geen onderbreking, en een reeks die stalde in plaats van brak.
 *
 * ⚠️ De rij blijft nu staan met status `cancelled`, en de rollover veegt hem bij
 *    het verstrijken van de cyclus mee naar `missed`. Afsluiten kost dus wat het
 *    hoort te kosten, en een weekpas kan het opvangen zoals elke gemiste week.
 *    Verwijderen kán niet meer: het recht is ingetrokken, dus een rechtstreekse
 *    DELETE geeft 42501.
 */
export async function sluitWeekdoelAf(id: string): Promise<Resultaat<true>> {
  const { data, error } = await supabase().rpc('sluit_weekdoel_af', {
    p_weekly_goal_id: id,
  });

  if (error) {
    reportError(error, 'weekly.cancel');
    return { ok: false, melding: t('weekdoel.afsluiten_mislukt') };
  }

  const uitkomst = (data ?? {}) as { ok?: boolean; reason?: string };
  if (uitkomst.ok !== true) {
    return {
      ok: false,
      melding:
        uitkomst.reason === 'not_open'
          ? t('weekdoel.niet_meer_open')
          : t('weekdoel.afsluiten_mislukt'),
    };
  }

  return { ok: true, waarde: true };
}

/**
 * Schuift een onvoltooid weekdoel door naar de huidige cyclus — QS8-47.
 *
 * ⚠️ Het oude weekdoel blijft staan met status `carried`, en verdwijnt dus niet
 *    stilletjes. Dat is privé: een doorgeschoven weekdoel komt nooit in de
 *    groepsfeed (domeinregel 7).
 *
 * ⚠️ Via een RPC en niet via een update. Sinds migratie 0023 kan de client
 *    `weekly_goals.status` niet meer schrijven: die kolom was de achterdeur om
 *    jezelf goed te keuren zonder buddy, en daarmee de hele peer-goedkeuring te
 *    omzeilen. Doorschuiven is een van de twee statusovergangen die van de
 *    gebruiker mogen komen, en die loopt nu langs een functie die toetst dat de
 *    week ook echt van jou is en nog openstaat.
 */
export async function schuifDoor(
  doel: Weekdoel,
  klok: UserClock,
): Promise<Resultaat<Weekdoel>> {
  const cyclus = huidigeCyclus(klok);

  const { data, error } = await supabase().rpc('schuif_weekdoel_door', {
    p_weekly_goal_id: doel.id,
    p_cycle_start_date: cyclus.startDate,
  });

  if (error) {
    reportError(error, 'weekly.carry');
    return { ok: false, melding: t('weekdoel.doorschuiven_mislukt') };
  }

  const uitkomst = (data ?? {}) as { ok?: boolean; reason?: string; weekdoel?: Weekdoel };
  if (uitkomst.ok !== true) {
    return { ok: false, melding: doorschuifMelding(uitkomst.reason) };
  }

  // ⚠️ De RPC geeft de nieuwe rij terug, dus er is geen tweede rondgang meer.
  //    Ontbreekt hij toch, dan is dat een fout van de functie en geen geval dat
  //    de gebruiker moet oplossen — een lege `waarde` teruggeven zou het scherm
  //    laten denken dat er niets gebeurd is terwijl de week wél doorgeschoven is.
  if (!uitkomst.weekdoel) {
    reportError(new Error('schuif_weekdoel_door gaf ok zonder weekdoel'), 'weekly.carry');
    return { ok: false, melding: t('weekdoel.doorschuiven_mislukt') };
  }

  return { ok: true, waarde: uitkomst.weekdoel };
}

function doorschuifMelding(reden: string | undefined): string {
  switch (reden) {
    // ⚠️ `not_open` bestaat sinds 0045 niet meer als reden — de RPC geeft
    //    `not_missed` terug. De tak is weg in plaats van dood te blijven staan:
    //    dode foutafhandeling suggereert dat een geval nog kan optreden, en dan
    //    gaat de volgende lezer ernaar zoeken.
    case 'not_missed':
      return t('weekdoel.nog_niet_afgesloten');
    case 'te_veel_deze_dag':
      return t('weekdoel.te_veel_deze_dag');
    default:
      return t('weekdoel.doorschuiven_mislukt');
  }
}
