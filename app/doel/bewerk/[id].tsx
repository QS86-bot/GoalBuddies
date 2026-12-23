import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { reportError } from '@/lib/observability';
import { fetchGroepenVanDoel, type DoelGroep } from '@/modules/buddies';
import {
  andereTitel,
  categorieKeuzegroepen,
  fetchDoel,
  fetchGevoeligheid,
  wijzigDoel,
  zetGevoeligheid,
  type Categorie,
  type DoelMetVoortgang,
  type GevoeligAntwoord,
} from '@/modules/goals';
import type { GevoeligKeuze } from '@/schermen/doel/GevoeligheidsVraag';
import { TitelGroepen, TitelVraag } from '@/schermen/doel/TitelVraag';
import { opmaaktaal, t } from '@/shared/i18n';
import { toonDatum } from '@/shared/time';
import {
  AsyncView,
  Button,
  Caption,
  Card,
  GegroepeerdeKeuze,
  Field,
  Screen,
  useAsync,
  useTerug,
  Sectie,
} from '@/shared/ui';
import { useVolgTaal } from '@/shared/i18n/react';

/**
 * Een bestaand doel bewerken — de knop die bij `wijzigDoel()` ontbrak.
 *
 * ⚠️ **Deze functie stond er sinds QS8-106 en had nul aanroepers.** De
 *    controleronde van 28-08 vond hem als onbereikbare feature: een doel was na
 *    aanmaken niet meer te wijzigen, ook geen typefout in de titel. Dat is de
 *    variant van onwrikbare regel 18 zonder kapot onderdeel — elk schakeltje
 *    was af en de keten was nergens verbonden, dus geen enkele test kón het zien.
 *
 * ⚠️ **De streefdatum staat hier niet, en dat is een domeinregel en geen
 *    omissie.** `doelPatchSchema` is `doelSchema.omit({ target_date: true })`:
 *    een datum verschuiven loopt via het verzoek aan een buddy (A7), want anders
 *    is elke afspraak eenzijdig op te rekken. Het scherm zegt dat met zoveel
 *    woorden in plaats van het veld stilzwijgend weg te laten — een ontbrekend
 *    veld leest als een bug, een uitgelegd veld als een keuze.
 *
 * ⚠️ **Een eigen scherm en geen blok in `app/doel/[id].tsx`.** Dat bestand is
 *    ruim vijftienhonderd regels; hetzelfde argument als bij het weekdoelscherm.
 */
export default function DoelBewerken() {
  useVolgTaal();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const terug = useTerug(`/doel/${id}`);

  const {
    data: doel,
    loading,
    error,
    herlaad,
  } = useAsync(id ? () => laad(id) : null, [id]);

  return (
    <Screen
      title={t('doelbewerken.titel')}
      eyebrow={t('doelbewerken.eyebrow')}
      terug={{ naar: `/doel/${id}` }}
    >
      <AsyncView
        loading={loading}
        error={error}
        data={doel ?? undefined}
        isEmpty={(d) => d === null}
        onRetry={herlaad}
        empty={{
          symbool: 'onbekend', title: t('doelbewerken.leeg_titel'),
          body: t('doelbewerken.leeg_tekst'),
        }}
      >
        {(geladen) =>
          geladen === null ? null : (
            // ⚠️ De sleutel remount het formulier zodra er een ánder doel geladen
            //    is. Zonder hem houden de `useState`-beginwaarden het eerste doel
            //    vast — dezelfde val als op het onboardingscherm (28-08).
            <Formulier key={geladen.doel.id} {...geladen} onKlaar={() => router.replace(`/doel/${geladen.doel.id}`)} />
          )
        }
      </AsyncView>

      <Button symbool="close" variant="stil" block onPress={terug}>
        {t('doelbewerken.annuleren')}
      </Button>
    </Screen>
  );
}

interface Geladen {
  readonly doel: DoelMetVoortgang;
  readonly antwoord: GevoeligAntwoord | null;
  readonly groepen: readonly DoelGroep[];
}

/**
 * ⚠️ Is het antwoord niet te lezen, dan blijft het doel gewoon te bewerken. De database laat een oud antwoord toch
 *    vervallen, en dan stelt het doelscherm de vraag.
 */
async function leesAntwoord(id: string): Promise<GevoeligAntwoord | null> {
  try {
    return await fetchGevoeligheid(id);
  } catch (fout) {
    reportError(fout, 'goals.gevoeligheid');
    return null;
  }
}

async function laad(id: string): Promise<Geladen | null> {
  const [doel, antwoord, groepen] = await Promise.all([fetchDoel(id), leesAntwoord(id), fetchGroepenVanDoel(id)]);
  return doel === null ? null : { doel, antwoord, groepen };
}

interface FormulierProps extends Geladen {
  readonly onKlaar: () => void;
}

function Formulier({ doel, antwoord, groepen, onKlaar }: FormulierProps) {
  const [titel, setTitel] = useState(doel.title);
  const [identiteit, setIdentiteit] = useState(doel.identity_statement ?? '');
  const [beschrijving, setBeschrijving] = useState(doel.description ?? '');
  const [categorie, setCategorie] = useState<Categorie>((doel.category ?? 'other') as Categorie);
  const [uren, setUren] = useState(
    doel.available_hours_per_week === null ? '' : String(doel.available_hours_per_week),
  );

  const [gevoelig, setGevoelig] = useState<GevoeligKeuze>('');

  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  // ⚠️ Een "ja" blijft staan, en een doel zonder antwoord krijgt de vraag al op het doelscherm.
  const anders = andereTitel(doel.title, titel);
  const vorig = antwoord === 'ja' || !anders ? null : antwoord;

  async function bewaar() {
    if (vorig !== null && gevoelig === '') {
      setFout(t('gevoelig.kies_eerst'));
      return;
    }
    setBezig(true);
    setFout(null);

    const uitkomst = await wijzigDoel(doel.id, {
      title: titel,
      description: beschrijving.trim() === '' ? null : beschrijving,
      category: categorie,
      identity_statement: identiteit.trim() === '' ? null : identiteit,
      available_hours_per_week: uren.trim() === '' ? null : Number(uren),
    });

    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      setBezig(false);
      return;
    }

    // ⚠️ Eerst de titel, dan het antwoord: de database laat het oude antwoord vervallen bij de titel. Mislukt deze stap,
    //    dan is er geen antwoord en stelt het doelscherm de vraag.
    if (vorig !== null && gevoelig !== '') await zetGevoeligheid(doel.id, gevoelig);

    onKlaar();
  }

  return (
    <>
      <Card>
        <Field
          label={t('nieuwdoel.wat')}
          hint={t('nieuwdoel.wat_hint')}
          value={titel}
          onChangeText={setTitel}
          placeholder={t('nieuwdoel.wat_voorbeeld')}
        />

        {vorig === null ? null : (
          <TitelVraag vorig={vorig} groepen={groepen} waarde={gevoelig} onKies={setGevoelig} />
        )}
        {antwoord === 'ja' && anders ? <TitelGroepen groepen={groepen} /> : null}

        <Field
          label={t('nieuwdoel.identiteit')}
          hint={t('nieuwdoel.identiteit_hint')}
          value={identiteit}
          onChangeText={setIdentiteit}
          placeholder={t('nieuwdoel.identiteit_voorbeeld')}
        />
      </Card>

      <Card>
        {/*
          ⚠️ Twaalf gebieden in drie families — QS8-224, en drie families sinds
             A58. Een enkele `Choice` met twaalf knoppen is geen keuze maar een
             muur; zie de kop van
             `GegroepeerdeKeuze`.
        */}
        <GegroepeerdeKeuze
          label={t('nieuwdoel.categorie')}
          hint={t('nieuwdoel.categorie_hint')}
          groepen={categorieKeuzegroepen()}
          waarde={categorie}
          onKies={setCategorie}
        />

        {/* ⚠️ Geen datumveld, maar wel uitleg. Zie de kop van dit bestand. */}
        <Sectie kop={t('doelbewerken.streefdatum_kop')} hulp={t('doelbewerken.streefdatum_uitleg', { datum: toonDatum(doel.target_date, opmaaktaal()) })} />
      </Card>

      <Card nested>
        <Field
          label={t('nieuwdoel.beschrijving')}
          value={beschrijving}
          onChangeText={setBeschrijving}
          multiline
          numberOfLines={4}
          placeholder={t('nieuwdoel.beschrijving_voorbeeld')}
        />

        <Field
          label={t('nieuwdoel.uren')}
          hint={t('nieuwdoel.uren_hint')}
          value={uren}
          onChangeText={setUren}
          inputMode="numeric"
          placeholder="6"
        />
      </Card>

      {fout === null ? null : <Caption danger>{fout}</Caption>}

      <Button symbool="content-save-outline" variant="primair" block busy={bezig} onPress={() => void bewaar()}>
        {t('doelbewerken.bewaren')}
      </Button>
    </>
  );
}
