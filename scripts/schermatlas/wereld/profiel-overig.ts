import { ID } from '../ids';
import type { Dataset, Rij } from '../nepserver';

/**
 * Het deel van de wereld van een actieve gebruiker voor Profiel, Instellingen, de organisatie en het teamdoel —
 * QS8-1043. Zie `./kern.ts` voor de mensen, groepen en doelen.
 *
 * Sanne is beheerder van de organisatie Klantcontact Noord (`ID.organisatie`), met twee teams: Team Klantenservice
 * (`ID.teamgroep`, uit de kern) en Team Facturatie. In Team Klantenservice loopt het teamdoel `ID.teamdoel`, waarin
 * Sanne een aandeel heeft.
 *
 * ⚠️ De rijen van `team_goals` staan in `./groep-mensen.ts` (voor `/groep/teamdoelen`); hier staat alleen wat
 *    `/teamdoel/<id>` daarnaast vraagt. Dezelfde rij in twee delen geeft `maybeSingle()` twee rijen: PGRST116.
 *
 * ⚠️ **Alleen wat de echte server zou geven.** `organization_members` geeft alleen je eigen rij (0316), de
 *    uitnodigcode komt alleen uit `organisatie_uitnodigcode()`, en `team_goal_shares` geeft alleen jouw aandeel: geen lijst van wie er nog meer een heeft of hoe ver
 *    een ander is (domeinregel 4 en 7, besluit 11 en 21). De teambalk is één getal zonder noemer.
 */

/** Collega's die alleen in de organisatie zitten, niet in een groep van Sanne: er is geen profielrij van ze. */
const COLLEGA = {
  fatima: '12121212-1212-4121-8121-121212121212',
  thijs: '13131313-1313-4131-8131-131313131313',
  lotte: '14141414-1414-4141-8141-141414141414',
} as const;

const TEAM_FACTURATIE = '22222222-2222-4222-8222-222222222225';
/** Het persoonlijke doel dat Sannes aandeel is; de kaart op `/teamdoel` linkt er alleen naartoe. */
const AANDEEL_DOEL = '77777777-7777-4777-8777-777777777774';
const GEBLOKKEERD = '15151515-1515-4151-8151-151515151515';

const ORGANISATIE_NAAM = 'Klantcontact Noord';

/** `organisatieleden()` (0316): `user_id, display_name, role`, gesorteerd op `user_id`. */
function organisatieleden(): Rij[] {
  const leden: Rij[] = [
    { user_id: ID.ik, display_name: 'Sanne', role: 'admin' },
    { user_id: ID.buddy3, display_name: 'Joris', role: 'admin' },
    { user_id: COLLEGA.fatima, display_name: 'Fatima', role: 'member' },
    { user_id: COLLEGA.thijs, display_name: 'Thijs', role: 'member' },
    { user_id: COLLEGA.lotte, display_name: 'Lotte', role: 'member' },
  ];
  return leden.sort((a, b) => String(a['user_id']).localeCompare(String(b['user_id'])));
}

/** `organisatieteams()` (0324): `id, name`, gesorteerd op `id`. */
const organisatieteams = (): Rij[] => [
  { id: ID.teamgroep, name: 'Team Klantenservice' },
  { id: TEAM_FACTURATIE, name: 'Team Facturatie' },
];

function organisaties(): Dataset['tabellen'] {
  return {
    // `organizations` heeft een kolomgrant zonder de uitnodigcode; de client vraagt `id, name`.
    organizations: [{ id: ID.organisatie, name: ORGANISATIE_NAAM }],
    // Alleen de eigen rij: dat is de enige die de policy van `organization_members` teruggeeft.
    organization_members: [{ organization_id: ID.organisatie, user_id: ID.ik, role: 'admin', joined_at: '2026-11-02T09:00:00Z' }],
    team_goal_shares: [{ team_goal_id: ID.teamdoel, user_id: ID.ik, goal_id: AANDEEL_DOEL, created_at: '2026-11-10T12:15:00Z' }],
  };
}

export function deel(): Dataset {
  return {
    tabellen: {
      ...organisaties(),
      hero_profiles: [{ user_id: ID.ik, hero_key: 'meridian', source: 'quiz', chosen_at: '2026-10-04T18:05:00Z' }],
    },
    rpc: {
      organisatieleden: organisatieleden(),
      organisatieteams: organisatieteams(),
      organisatie_uitnodigcode: { code: 'KVR7TQ2M', ingetrokken: false },
      // Eén getal: het aantal behaalde mijlpalen in alle aandelen samen, zonder noemer en zonder persoon (0320).
      teambalk: 9,
      // Niemand vroeg nog om afronding; de kaart biedt dan "Afronding aanvragen" (0359).
      teamdoel_afrondstand: [{ gevraagd: false, door_mij: false }],
      mijn_blokkades: [{ user_id: GEBLOKKEERD, display_name: 'Kevin', created_at: '2026-11-28T21:40:00Z' }],
    },
  };
}
