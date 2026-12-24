import { useRouter } from 'expo-router';

import {
  belofteaanbod,
  belofteperiode,
  belofteweek,
  heeftOpenDoelstraf,
  wachtOpBeslissing,
  type Commitment,
} from '@/modules/commitments';
import { opmaaktaal, t } from '@/shared/i18n';
import { now, toonDatumLang, type UserClock } from '@/shared/time';
import { Body, Button, Caption, Card, Subheading } from '@/shared/ui';

/**
 * De ingang naar het beloftescherm, op het doelscherm — QS8-761, criterium 1.
 *
 * ⚠️ **Staat er al een belofte, dan toont dit die belofte en geen aanbod** (QS8-1056). "Een weekbelofte
 *    doen" onder een doel met een lopende belofte biedt iets aan dat niet kan.
 *
 * ⚠️ **Zonder groep geen knop; mét een lopende belofte altijd de kaart met haar knop.** Het
 *    tweede is de reden dat dit niet alleen naar `groepen` kijkt: wie zijn groep
 *    verliet terwijl zijn belofte loopt, moet haar nog kunnen intrekken (§4 van
 *    de poort QS8-744). Dezelfde `belofteaanbod()` als het scherm zelf.
 * ⚠️ [AANNAME] "Een groep" is hier elke groep, ook een automatisch gevormde; de
 *    lijst van het doelscherm kent die kolom niet. Het scherm toont dan de lege
 *    staat zonder verzendknop.
 */
export function BelofteIngang({
  goalId,
  doelStatus,
  streefdatum,
  vandaag,
  klok,
  commitments,
  heeftGroep,
  vanMij,
}: {
  readonly goalId: string;
  readonly doelStatus: string;
  readonly streefdatum: string;
  readonly vandaag: string | null;
  readonly klok: UserClock | null;
  readonly commitments: readonly Commitment[];
  readonly heeftGroep: boolean;
  /** Een groepsgenoot ziet dit doel ook (`goals_select`), maar een belofte is van de eigenaar. */
  readonly vanMij: boolean;
}) {
  const router = useRouter();
  if (klok === null || !vanMij) return null;

  const dezeWeek = belofteperiode(klok, now()).start;
  const aanbod = belofteaanbod({
    // Nieuwste eerst, zoals `fetchBelofteStand()`; `fetchCommitments()` geeft de oudste eerst.
    beloftes: [...commitments].reverse(),
    doelstrafOpen: heeftOpenDoelstraf(commitments),
    doelStatus,
    streefdatum,
    vandaag,
    dezeWeek,
    heeftGetuige: heeftGroep,
  });
  const open = () => router.push(`/doel/belofte/${goalId}`);
  if (aanbod.soort === 'loopt' || aanbod.soort === 'deze_week_al') {
    return <StaandeBelofte belofte={aanbod.belofte} klok={klok} dezeWeek={dezeWeek} onOpen={open} />;
  }
  if (aanbod.soort !== 'kan') return null;

  return (
    <Button variant="stil" onPress={open}>
      {t('belofte.knop')}
    </Button>
  );
}

/**
 * De belofte die er al is, met de weg naar haar scherm (daar staan de stand en het intrekken).
 *
 * ⚠️ Alleen de eigen tekst en de week, in de bewoordingen van `BestaandeBelofte`. Wat een belofte
 *    belooft en wat de stand betekent, blijft op het beloftescherm.
 */
function StaandeBelofte({
  belofte,
  klok,
  dezeWeek,
  onOpen,
}: {
  readonly belofte: Commitment;
  readonly klok: UserClock;
  readonly dezeWeek: string;
  readonly onOpen: () => void;
}) {
  const week = belofteweek(klok, belofte.periode_start ?? '');
  const taal = opmaaktaal();

  return (
    <Card>
      <Subheading>{t(belofte.periode_start === dezeWeek ? 'belofte.jouw' : 'belofte.vorige_kop')}</Subheading>
      <Body>{belofte.body}</Body>
      {week === null ? null : (
        <Caption>
          {t('belofte.week', { start: toonDatumLang(week.start, taal), einde: toonDatumLang(week.laatsteDag, taal) })}
        </Caption>
      )}
      {wachtOpBeslissing(belofte, dezeWeek) ? <Caption>{t('belofte.week_voorbij_wacht')}</Caption> : null}
      <Button variant="stil" onPress={onOpen}>
        {t('belofte.bekijk')}
      </Button>
    </Card>
  );
}
