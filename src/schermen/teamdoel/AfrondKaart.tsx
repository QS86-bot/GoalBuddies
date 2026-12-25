import { useState } from 'react';

import {
  keurTeamafrondingGoed,
  laadAfrondstand,
  trekTeamafrondingIn,
  vraagTeamafronding,
  type Afrondstand,
  type Teamdoelstand,
} from '@/modules/organisaties';
import type { Resultaat } from '@/shared/api';
import { t } from '@/shared/i18n';
import { AsyncView, Bevestiging, Body, Button, Caption, Card, Sectie, useAsync } from '@/shared/ui';

import { afrondweergave } from './afrondweergave';

/**
 * De afrondkaart op het teamdoelscherm — QS8-878, na de afdrukken in `docs/afdrukken/qs8-878/`.
 *
 * ⚠️ **Geen persoon, geen punt, geen voortgang van een ander** (domeinregel 7, besluit 11, 21 en 28). De kaart weet
 *    alleen óf er een aanvraag is en óf het de jouwe is (`teamdoel_afrondstand()`, 0359). Na het afronden zegt hij
 *    niets over de bonus (V16 = A); die staat alleen in je eigen puntenboek.
 *
 * ⚠️ **Na elke handeling herlaadt het scherm alles**, en de kaart rekent niets lokaal door. Wat er na een weigering
 *    openstaat, weet alleen de server: `al_gevraagd` betekent dat een teamgenoot net eerder was.
 */
export function AfrondKaart({ stand, onVerandert }: { readonly stand: Teamdoelstand; readonly onVerandert: () => void }) {
  const { teamdoel, balk } = stand;
  const actief = teamdoel.status === 'active';
  const afrond = useAsync(actief ? () => laadAfrondstand(teamdoel.id) : null, [teamdoel.id, actief]);
  // ⚠️ De melding staat hier en niet in de knop: na een weigering herlaadt de kaart, en een melding in de knop
  //    verdween dan met de knop. Na `eigen_afronding` toont de herladen kaart `wachten`, mét de reden erbij.
  const [melding, setMelding] = useState<string | null>(null);

  if (!actief) {
    return <Kaart weergave={afrondweergave(teamdoel.status, balk.aantal, 'geen')} id={teamdoel.id} melding={null} meld={setMelding} na={onVerandert} />;
  }
  return (
    <AsyncView
      loading={afrond.loading}
      error={afrond.error}
      data={afrond.data}
      isEmpty={() => false}
      onRetry={afrond.herlaad}
      empty={{ title: t('teamdoel.afronden_kop'), body: t('teamdoel.laden_mislukt') }}
    >
      {(s: Afrondstand) => (
        <Kaart
          weergave={afrondweergave(teamdoel.status, balk.aantal, s)}
          id={teamdoel.id}
          melding={melding}
          meld={setMelding}
          na={() => {
            afrond.herlaad();
            onVerandert();
          }}
        />
      )}
    </AsyncView>
  );
}

type Handeling = {
  readonly id: string;
  readonly melding: string | null;
  readonly meld: (melding: string | null) => void;
  readonly na: () => void;
};

type KaartProps = Handeling & { readonly weergave: ReturnType<typeof afrondweergave> };

function Fout({ melding }: { readonly melding: string | null }) {
  return melding === null ? null : <Caption danger>{melding}</Caption>;
}

function Kaart({ weergave, ...h }: KaartProps) {
  switch (weergave) {
    case 'geen':
      return null;
    case 'afgerond':
      return (
        <Card>
          {/* QS8-1031, besluit Quinten 23-12-2026: de uitleg achter de i. */}
          <Sectie kop={t('teamdoel.afgerond_kop')} toelichting={t('teamdoel.afgerond_uitleg')}>
            <Body>{t('teamdoel.afgerond_tekst')}</Body>
          </Sectie>
        </Card>
      );
    case 'geenstap':
      return (
        <Card>
          <Sectie kop={t('teamdoel.afronden_kop')}>
            <Body>{t('teamdoel.afronden_geen_stap')}</Body>
            <Fout melding={h.melding} />
            <Caption>{t('teamdoel.afronden_uitleg')}</Caption>
          </Sectie>
        </Card>
      );
    case 'wachten':
      return <Wachten {...h} />;
    case 'aanvragen':
      return <Aanvragen {...h} />;
    case 'goedkeuren':
      return <Goedkeuren {...h} />;
  }
}

/** Eén handeling met een knop: bezig, een melding bij een weigering, en daarna herladen — ook na een weigering. */
function useHandeling(doe: () => Promise<Resultaat<true>>, { meld, na }: Handeling) {
  const [bezig, setBezig] = useState(false);
  async function start() {
    setBezig(true);
    meld(null);
    const uitkomst = await doe();
    setBezig(false);
    meld(uitkomst.ok ? null : uitkomst.melding);
    na();
  }
  return { bezig, start: () => void start() };
}

function Aanvragen(props: Handeling) {
  const h = useHandeling(() => vraagTeamafronding(props.id), props);
  return (
    <Card>
      <Sectie kop={t('teamdoel.afronden_kop')} hulp={t('teamdoel.afronden_uitleg')}>
        <Caption>{t('teamdoel.afronden_bonus')}</Caption>
        <Fout melding={props.melding} />
        <Button symbool="flag-checkered" variant="primair" block busy={h.bezig} onPress={h.start}>
          {t('teamdoel.afronden_aanvragen')}
        </Button>
      </Sectie>
    </Card>
  );
}

function Goedkeuren(props: Handeling) {
  const [open, setOpen] = useState(false);
  const h = useHandeling(() => keurTeamafrondingGoed(props.id), props);
  return (
    <Card>
      <Sectie kop={t('teamdoel.afronden_kop')}>
        <Body>{t('teamdoel.afronden_ander')}</Body>
        {open ? (
          <Bevestiging
            tekst={{
              titel: t('teamdoel.afronden_bevestig_titel'),
              uitleg: t('teamdoel.afronden_bevestig_uitleg'),
              bevestig: t('teamdoel.afronden_bevestig_knop'),
            }}
            bezig={h.bezig}
            fout={props.melding}
            onBevestig={h.start}
            onAnnuleer={() => {
              setOpen(false);
              props.meld(null);
            }}
          />
        ) : (
          <>
            <Fout melding={props.melding} />
            <Caption>{t('teamdoel.afronden_definitief')}</Caption>
            <Caption>{t('teamdoel.afronden_bonus')}</Caption>
            <Button symbool="check" variant="primair" block onPress={() => setOpen(true)}>
              {t('teamdoel.afronden_goedkeuren')}
            </Button>
          </>
        )}
      </Sectie>
    </Card>
  );
}

/**
 * Je eigen aanvraag: wachten op een teamgenoot, of intrekken (QS8-884, 0360).
 *
 * ⚠️ De intrekknop is `secundair` en staat achter een bevestiging, zoals elke handeling die iets weghaalt. Er gaat
 *    geen bericht naar de groep; daarna toont de kaart weer `aanvragen`.
 */
function Wachten(props: Handeling) {
  const [open, setOpen] = useState(false);
  const h = useHandeling(() => trekTeamafrondingIn(props.id), props);
  return (
    <Card>
      <Sectie kop={t('teamdoel.afronden_kop')}>
        <Body>{t('teamdoel.afronden_gevraagd')}</Body>
        {open ? (
          <Bevestiging
            tekst={{
              titel: t('teamdoel.intrekken_titel'),
              uitleg: t('teamdoel.intrekken_uitleg'),
              bevestig: t('teamdoel.intrekken_knop'),
            }}
            bezig={h.bezig}
            fout={props.melding}
            onBevestig={h.start}
            onAnnuleer={() => {
              setOpen(false);
              props.meld(null);
            }}
          />
        ) : (
          <>
            <Fout melding={props.melding} />
            <Caption>{t('teamdoel.afronden_wacht')}</Caption>
            <Button variant="secundair" block onPress={() => setOpen(true)}>
              {t('teamdoel.intrekken')}
            </Button>
          </>
        )}
      </Sectie>
    </Card>
  );
}
