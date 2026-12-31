// Publieke rand van de module auth.
// CLAUDE.md: module-communicatie loopt uitsluitend via dit bestand.

export {
  signInWithEmail,
  signInWithOAuth,
  signOut,
  signUpWithEmail,
  verwijderMijnAccount,
  type AanmeldUitkomst,
  type OAuthProvider,
  type Uitkomst,
} from './api';

export { neemAfscheid } from './afscheid';

export { BEVESTIG_WACHTTIJD_MS, bevestigWachttijd, opnieuwVersturen } from './aanmeldbevestiging';

export { OAUTH_GOOGLE_VLAG, oauthProviders } from './oauth-aanbod';

export {
  AVATAR_BUCKET,
  AVATAR_GELDIGHEID_S,
  AVATAR_MAX_BYTES,
  AVATAR_TYPES,
  avatarPad,
  keurBestand,
  metGetekendeAvatars,
  tekenAvatars,
  uploadAvatar,
  verwijderAvatar,
} from './avatar';

export { SessionProvider, useSession } from './SessionProvider';
export { PerAccount } from './PerAccount';
export { ProfielProvider, useProfiel, type AfrondOpties } from './ProfielProvider';
export { useTijdzoneSync } from './useTijdzoneSync';
export { moetSynchroniseren } from './tijdzonesync-regel';

export {
  fetchProfiel,
  heeftNaam,
  isOnboarded,
  rondOnboardingAf,
  updateProfiel,
  userClock,
  zetWeekStartdag,
  type Profiel,
  type ProfielUitkomst,
} from './profile';

export {
  aanmeldenSchema,
  emailSchema,
  inloggenSchema,
  profielPatchSchema,
  profielSchema,
  tijdzoneSchema,
  wachtwoordSchema,
  weekdagSchema,
  type AanmeldenInvoer,
  type InloggenInvoer,
  type ProfielInvoer,
  type ProfielPatch,
} from './schemas';

export { bestemmingVoor, NA_ONBOARDING_BEREIKBAAR, type Bestemming, type Routestand } from './routewacht';
export { useRoutebestemming } from './useRoutebestemming';

export {
  andereModus,
  beginModus,
  ROUTE_AANMELDEN,
  type Aanmeldmodus,
  type Routeparameters,
} from './aanmeldmodus';

export {
  HERSTEL_PAD,
  VERGETEN_PAD,
  useHerstelsignaal,
  herstelstand,
  herstelWachttijd,
  stelNieuwWachtwoordIn,
  vraagHerstelAan,
  type Herstelsignaal,
  type Herstelstand,
} from './wachtwoordherstel';
export { useLinksignaal } from './linksignaal';
