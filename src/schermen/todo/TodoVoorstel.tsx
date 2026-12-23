import { useState } from 'react';

import { GevoeligheidsVraag, type Gevoeligheid } from '@/schermen/doel';
import { t } from '@/shared/i18n';
import type { AiToestemming } from '@/shared/aitoestemming';
import { telTekens } from '@/shared/tekst';
import { VOORSTEL_TEKST_MAX } from '@/shared/todovoorstel';
import { Body, Button, Caption, Card, Knoppenrij, Kopregel, Subheading, Wachtbalk } from '@/shared/ui';

import { useTodoVoorstel } from './useTodoVoorstel';
import { Voorstellenlijst, type Kalenderklok } from './Voorstellenlijst';

/**
 * "Splits met AI" onder het invoerveld van De Lijst, en alles wat daarna komt — QS8-902.
 *
 * ⚠️ **Eerst de vraag, dan pas de AI** (zelfde vorm als QS8-965): zonder antwoord is er geen knop die iets verstuurt, en
 *    bij ja staat er een toestemming in plaats van de gewone knop. De database en de Edge Function weigeren het nog een keer.
 *
 * ⚠️ `children` is de knop "Toevoegen": die hoort op dezelfde regel en blijft van het invoerveld.
 */
export function TodoVoorstel({
  userId,
  tekst,
  klok,
  onKlaar,
  teller,
  children,
}: {
  readonly userId: string | null;
  readonly tekst: string;
  readonly klok: Kalenderklok | null;
  /** Er staan nieuwe taken op de lijst; `verwerkt` is de tekst waar ze uit komen. */
  readonly onKlaar: (verwerkt: string) => void;
  /** Hoeveel tekens er nog passen; staat links van de knoppen. */
  readonly teller: string;
  readonly children: React.ReactNode;
}) {
  const voorstel = useTodoVoorstel({ userId, tekst, onKlaar });
  const { fase } = voorstel.stand;
  const tekens = telTekens(tekst.trim());
  const past = tekens > 0 && tekens <= VOORSTEL_TEKST_MAX;

  return (
    <>
      <Kopregel
        acties={
          <Knoppenrij>
            {fase === 'rust' || fase === 'mislukt' ? (
              <Button variant="secundair" disabled={userId === null || !past} onPress={voorstel.vraag}>
                {t('todovoorstel.knop')}
              </Button>
            ) : null}
            {children}
          </Knoppenrij>
        }
      >
        <Caption>{teller}</Caption>
      </Kopregel>
      {tekens > VOORSTEL_TEKST_MAX ? <Caption danger>{t('todovoorstel.te_lang')}</Caption> : null}
      <Paneel tekst={tekst} past={past} klok={klok} voorstel={voorstel} />
    </>
  );
}

function Paneel({
  tekst,
  past,
  klok,
  voorstel: { stand, sluit, splits, wijzig, voegToe },
}: {
  readonly tekst: string;
  readonly past: boolean;
  readonly klok: Kalenderklok | null;
  readonly voorstel: ReturnType<typeof useTodoVoorstel>;
}) {
  switch (stand.fase) {
    case 'rust':
      return null;
    case 'mislukt':
      return <Caption danger>{stand.melding}</Caption>;
    case 'vraag':
      // ⚠️ `key`: het antwoord ging over de vorige tekst. Verandert de tekst, dan begint de vraag opnieuw.
      return <Vraag key={tekst} magSplitsen={past} onSplits={splits} onZelf={sluit} />;
    case 'bezig':
      return <Wachten onStop={sluit} />;
    case 'voorstellen':
      return (
        <Voorstellenlijst
          regels={stand.regels}
          onvolledig={stand.onvolledig}
          bezig={stand.bezig}
          melding={stand.melding}
          klok={klok}
          onWijzig={wijzig}
          onVoegToe={() => void voegToe()}
          onWeg={sluit}
        />
      );
  }
}

function Vraag({
  magSplitsen,
  onSplits,
  onZelf,
}: {
  readonly magSplitsen: boolean;
  readonly onSplits: (toestemming: AiToestemming) => Promise<void>;
  readonly onZelf: () => void;
}) {
  const [gevoelig, setGevoelig] = useState<Gevoeligheid>(null);
  return (
    <Card nested>
      <GevoeligheidsVraag
        waarde={gevoelig}
        onKies={setGevoelig}
        vraag={t('todovoorstel.vraag')}
        uitleg={t('todovoorstel.vraag_uitleg')}
      />
      {gevoelig === 'ja' ? (
        <>
          <Subheading>{t('todovoorstel.toestemming_kop')}</Subheading>
          <Body>{t('todovoorstel.toestemming_tekst')}</Body>
          <Button variant="secundair" block disabled={!magSplitsen} onPress={() => void onSplits('gevoelig_met_toestemming')}>
            {t('todovoorstel.toestemming_ja')}
          </Button>
        </>
      ) : (
        <Button
          variant="secundair"
          block
          disabled={!magSplitsen || gevoelig === null}
          onPress={() => void onSplits('niet_gevoelig')}
        >
          {t('todovoorstel.knop')}
        </Button>
      )}
      <Button variant="secundair" block onPress={onZelf}>
        {t('todovoorstel.toestemming_nee')}
      </Button>
    </Card>
  );
}

function Wachten({ onStop }: { readonly onStop: () => void }) {
  return (
    <Card nested>
      <Wachtbalk
        teksten={{
          kop: t('todovoorstel.wacht_kop'),
          langer: t('todovoorstel.wacht_langer'),
          label: t('todovoorstel.wacht_label'),
        }}
        stappen={[t('todovoorstel.stap_lezen'), t('todovoorstel.stap_splitsen'), t('todovoorstel.stap_datums')]}
        uitweg={
          <Button variant="stil" block onPress={onStop}>
            {t('todovoorstel.stoppen')}
          </Button>
        }
      />
    </Card>
  );
}
