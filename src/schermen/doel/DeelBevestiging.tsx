import { useState, type ReactNode } from 'react';

import {
  bevestigDelen,
  deelweg,
  fetchDeelbevestigingen,
  koppelvraag,
  ontkoppelDoelVanGroep,
  type Deelstand,
  type DoelGroep,
} from '@/modules/buddies';
import { fetchGevoeligheid } from '@/modules/goals';
import { t } from '@/shared/i18n';
import { Body, Button, Caption, Choice, useAsync } from '@/shared/ui';

import { Antwoordformulier, GevoeligheidsVraag } from './GevoeligheidsVraag';

/** Het antwoord en de bevestigingen van één doel. Een leesfout werpt, zodat het scherm niets beweert. */
export async function laadDeelstand(goalId: string): Promise<Deelstand> {
  const [antwoord, bevestigd] = await Promise.all([fetchGevoeligheid(goalId), fetchDeelbevestigingen(goalId)]);
  return { antwoord, bevestigd };
}

type Keuze = '' | 'ja' | 'nee';

/**
 * De uitdrukkelijke bevestiging om een gezondheids- of verslavingsdoel met één groep te delen — QS8-977.
 *
 * ⚠️ **Een keuze plus een knop, en niets voorgeselecteerd** (besluit Quinten, 22-12-2026). Eén knop die meteen deelt
 *    is geen uitdrukkelijke toestemming in de zin van AVG art. 9.
 *
 * ⚠️ `gekoppeld` is "zo houden of stoppen" bij een doel dat er al staat. "Nee" ontkoppelt dan alleen déze groep.
 */
export function DeelBevestiging(props: BevestigingProps) {
  // ⚠️ De sleutel wist een gemaakte keuze zodra de groep van stand wisselt: het "ja" gold de vorige tekst.
  return <Bevestigingskeuze key={`${props.groep.group_id}-${props.groep.zichtbaarheid}`} {...props} />;
}

interface BevestigingProps {
  readonly goalId: string;
  readonly groep: DoelGroep;
  readonly gekoppeld: boolean;
  readonly onKlaar: (gedeeld: boolean) => void;
  /** Na een weigering: haal de groep opnieuw op, want de tekst kan verouderd zijn. */
  readonly onVerouderd: () => void;
}

function Bevestigingskeuze({
  goalId,
  groep,
  gekoppeld,
  onKlaar,
  onVerouderd,
}: BevestigingProps) {
  const [keuze, setKeuze] = useState<Keuze>('');
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  async function leg() {
    if (keuze === '') return;
    if (keuze === 'nee' && !gekoppeld) return onKlaar(false);

    setBezig(true);
    setFout(null);
    const uitkomst =
      keuze === 'ja' ? await bevestigDelen(goalId, groep) : await ontkoppelDoelVanGroep(goalId, groep.group_id);
    setBezig(false);

    if (uitkomst.ok) return onKlaar(keuze === 'ja');
    // De keuze gold de oude tekst; na een weigering begint hij opnieuw.
    setKeuze('');
    setFout(uitkomst.melding);
    onVerouderd();
  }

  const zin = groep.zichtbaarheid === 'open' ? 'gevoelig.bevestig_open' : 'gevoelig.bevestig_beschermd';

  return (
    <>
      <Choice<Keuze>
        label={t(zin, { naam: groep.name })}
        hint={gekoppeld ? t('gevoelig.staat_al') : undefined}
        opties={[
          { waarde: 'ja', label: t('gevoelig.wil_delen', { naam: groep.name }) },
          { waarde: 'nee', label: t('gevoelig.wil_niet_delen') },
        ]}
        waarde={keuze}
        onKies={setKeuze}
        disabled={bezig}
      />
      {fout === null ? null : <Caption danger>{fout}</Caption>}
      <Button block busy={bezig} disabled={keuze === ''} onPress={() => void leg()}>
        {t('gevoelig.keuze_vastleggen')}
      </Button>
    </>
  );
}

export interface Deelstandlading {
  readonly stand: Deelstand | undefined;
  readonly laden: boolean;
}

/**
 * De deelstand van een doel, met de twee manieren om hem opnieuw te lezen. `herlaadGroepen` hoort bij het scherm: na een
 * weigering kan juist de groep veranderd zijn, dus dan leest `onVerouderd` ze allebei.
 */
export function useDeelstand(goalId: string, herlaadGroepen: () => void) {
  const { data: stand, loading: laden, herlaad } = useAsync(
    goalId === '' ? null : () => laadDeelstand(goalId),
    [goalId],
  );
  const onVerouderd = () => {
    herlaadGroepen();
    herlaad();
  };
  return { stand, laden, herlaad, onVerouderd };
}

export type Deelstandbron = ReturnType<typeof useDeelstand>;

interface ActieProps extends Deelstandlading {
  readonly goalId: string;
  readonly groep: DoelGroep;
  readonly onKlaar: (gedeeld: boolean) => void;
  readonly onVerouderd: () => void;
  /** De groep is al gekozen: toon de bevestiging meteen, zonder knop ervoor. */
  readonly meteen?: boolean;
  /** De gewone knop, voor een doel dat geen bevestiging vraagt. */
  readonly children: ReactNode;
  /**
   * Het scherm stelt de gezondheidsvraag zelf al, boven de groepen (`/doel/samen`). Dan staat hier alleen de zin, en
   * niet nog een keer de vraag.
   */
  readonly vraagElders?: boolean;
}

/**
 * De actie bij een groep waar dit doel nog niet in staat.
 *
 * ⚠️ Is de stand niet te lezen, dan staat de gewone knop er: de database weigert zo nodig met een uitleg, en een
 *    leeg vlak zou zwijgen over waarom er niets kan.
 */
export function Koppelactie(props: ActieProps) {
  const { goalId, groep, stand, laden, onKlaar, onVerouderd, meteen = false, children, vraagElders = false } = props;
  const [open, setOpen] = useState(meteen);

  if (stand === undefined) return laden ? null : children;

  switch (deelweg(stand, groep)) {
    case 'direct':
      return children;
    case 'beantwoorden':
      // ⚠️ K30 (QS8-1068): hier, bij het delen, wordt de vraag gesteld. De database weigert de koppeling zonder antwoord
      //    (0368), dus de groep ziet het doel niet vóór dit antwoord. Na het antwoord leest `onVerouderd` de stand
      //    opnieuw, en dan staat er de gewone knop of de bevestiging voor deze groep.
      if (vraagElders) return <Caption>{t('gevoelig.eerst_beantwoorden')}</Caption>;
      return open ? (
        <Antwoordformulier goalId={goalId} onBewaard={onVerouderd} />
      ) : (
        <Button onPress={() => setOpen(true)}>{t('deling.koppel', { naam: groep.name })}</Button>
      );
    case 'teamgroep':
      return <Caption>{t('gevoelig.teamgroep')}</Caption>;
    case 'bevestigen':
      break;
  }

  if (!open) return <Button onPress={() => setOpen(true)}>{t('deling.koppel', { naam: groep.name })}</Button>;

  return (
    <DeelBevestiging
      goalId={goalId}
      groep={groep}
      gekoppeld={false}
      onKlaar={(gedeeld) => {
        setOpen(false);
        if (gedeeld) onKlaar(true);
      }}
      onVerouderd={onVerouderd}
    />
  );
}

/**
 * De actie bij een groep waar dit doel al in staat. `children` is de knop om te stoppen met delen.
 *
 * ⚠️ **Reageert de eigenaar niet, dan blijft de koppeling staan en de vraag ook** (besluit Quinten, 22-12-2026). In
 *    een teamgroep is stoppen de enige keuze.
 */
export function Koppelvraag({ goalId, groep, stand, onKlaar, onVerouderd, children }: ActieProps) {
  const vraag = stand === undefined ? 'geen' : koppelvraag(stand, groep);
  if (vraag === 'geen') return children;
  if (vraag === 'teamgroep') {
    return (
      <>
        <Body>{t('gevoelig.teamgroep_gekoppeld')}</Body>
        {children}
      </>
    );
  }
  return <DeelBevestiging goalId={goalId} groep={groep} gekoppeld onKlaar={onKlaar} onVerouderd={onVerouderd} />;
}

/**
 * Wat er nog nodig is nadat de database een koppeling weigerde: de vraag, of de bevestiging voor deze groep.
 *
 * ⚠️ Het groepsscherm toont een lijst doelen en leest de antwoorden daar niet bij: dat zou één verzoek per doel zijn.
 *    Het vraagt het pas bij het doel dat de gebruiker koos.
 */
export function DeelStap(props: Omit<ActieProps, keyof Deelstandlading | 'meteen'>) {
  const { goalId } = props;
  const { stand, laden, herlaad, onVerouderd } = useDeelstand(goalId, props.onVerouderd);

  if (stand?.antwoord === null) return <GevoeligheidsVraag goalId={goalId} onGewijzigd={herlaad} />;
  return <Koppelactie {...props} meteen stand={stand} laden={laden} onVerouderd={onVerouderd} />;
}
