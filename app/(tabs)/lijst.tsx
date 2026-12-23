import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useProfiel, useSession } from '@/modules/auth';
import { enigeOfGekozen, fetchMijnGroepen, type Lijstgroep } from '@/modules/buddies';
import {
  TAAK_MAX,
  deelTaak,
  fetchGeslotenGroepen,
  fetchTaken,
  maakTaak,
  verwijderTaak,
  verzetTaak,
  verschuifbaar,
  zetAfgevinkt,
  type Taak,
} from '@/modules/todos';
import { Datumlabel } from '@/schermen/todo/Datumlabel';
import { DeelOmschrijving, lezendeGroep } from '@/schermen/todo/DeelOmschrijving';
import { Omschrijving } from '@/schermen/todo/Omschrijving';
import { TaakBewerken } from '@/schermen/todo/TaakBewerken';
import { ExtraVelden, LEEG, omschrijvingTeLang } from '@/schermen/todo/Velden';
import { bewaarExtra, bewaarTaak, halfBewaard } from '@/schermen/todo/bewaar';
import { t } from '@/shared/i18n';
import { telTekens } from '@/shared/tekst';
import { space } from '@/shared/theme';
import type { TimeZone, Weekday } from '@/shared/time';
import {
  AsyncView,
  Bevestiging,
  Button,
  Caption,
  Card,
  Choice,
  Field,
  Paginakop,
  Sectiekop,
  Pictogramknop,
  Regel,
  Regellijst,
  Screen,
  bevestigingen,
  useAsync,
  useAsyncMetTerugval,
} from '@/shared/ui';
import { useVolgTaal } from '@/shared/i18n/react';

/**
 * De Lijst — losse taken, privé — QS8-380, tabel uit migratie 0246.
 *
 * ⚠️ **Een taak telt nooit mee**, en dat staat ook in de lege staat. De app heeft
 *    weekdoelen die punten opleveren en peer-goedkeuring vragen; wie hier iets
 *    neerzet moet niet gaan denken dat dit meetelt. Domeinregel 9 trekt dezelfde
 *    grens voor De Dagzet, en om dezelfde reden.
 *
 * ⚠️ **Alles is privé, en dat staat er als zin én als grendel.** De zin hangt in
 *    `beloftes.test.ts` aan een reden; de grendel is `todo_items` zelf, dat sinds
 *    0246 vier eigenaar-only policies draagt. Delen is QS8-381 — en zolang dat
 *    niet bestaat, hoort er geen schakelaar te staan die niets doet.
 *
 * ⚠️ **Het invoerveld is het gedeelde `Field` en geen eigen `TextInput`.** Dat is
 *    de hele reden dat inspreken later werkt: QS8-250 hangt de microfoon aan
 *    `Field`, en dan verschijnt hij hier vanzelf.
 *    `tests/beloftes/tekstinvoer.test.ts` wordt rood zodra dit scherm zijn eigen
 *    invoer bouwt.
 */
export default function Lijst() {
  useVolgTaal();
  const { userId } = useSession();
  const { profiel } = useProfiel();
  const lijst = useTaken(userId);

  // ⚠️ Apart van de lijst, en met een terugval op een lege reeks: een lijst
  //    zonder groepen is bruikbaar (je deelt dan niets), een lijst die helemaal
  //    niet laadt niet. Zelfde afweging als de risicostanden op het doelenscherm.
  const groepen = useAsyncMetTerugval(userId ? () => fetchMijnGroepen() : null, [], [userId]);
  const [melding, setMelding] = useState<string | null>(null);
  const gesloten = useGeslotenGroepen(groepen);

  return (
    <Screen title={t('lijst.titel')} kop={<Paginakop titel={t('lijst.titel')} />}>
      <Caption>{t('lijst.prive_uitleg')}</Caption>

      <Invoer userId={userId} tz={profiel?.tz ?? null} startDag={startDagVan(profiel)} onKlaar={lijst.opnieuw} onFout={setMelding} />

      {melding === null ? null : <Caption danger>{melding}</Caption>}

      <AsyncView
        loading={lijst.loading}
        error={lijst.error}
        data={lijst.pagina}
        isEmpty={() => lijst.rijen.length === 0}
        onRetry={lijst.herlaad}
        empty={{ symbool: 'lijst', title: t('lijst.leeg_titel'), body: t('lijst.leeg_tekst') }}
      >
        {() => (
          <Takenlijst
            rijen={lijst.rijen}
            groepen={groepen}
            gesloten={gesloten}
            tz={profiel?.tz ?? null}
            startDag={startDagVan(profiel)}
            userId={userId}
            totaal={lijst.pagina?.totaal ?? lijst.rijen.length}
            meer={lijst.pagina?.meer ?? false}
            onGewijzigd={lijst.opnieuw}
            onFout={setMelding}
            onMeer={lijst.volgendePagina}
          />
        )}
      </AsyncView>
    </Screen>
  );
}

/** De groepen waar geen omschrijving heen gaat; `null` zolang dat niet te zeggen is (QS8-908). */
function useGeslotenGroepen(groepen: readonly Lijstgroep[]) {
  return useAsyncMetTerugval(() => fetchGeslotenGroepen(groepen), null, [groepen]);
}

/** De week-startdag uit het profiel, of `null` zolang dat laadt (domeinregel 1). */
function startDagVan(profiel: { readonly week_start_day: number } | null | undefined): Weekday | null {
  return profiel ? (profiel.week_start_day as Weekday) : null;
}

/**
 * De laadstand van de lijst: de opgehaalde pagina's, de volgende, en opnieuw.
 *
 * ⚠️ **Elke wijziging leest opnieuw vanaf pagina 0, en dat is geen luiheid.**
 *    Afvinken en verplaatsen veranderen de vólgorde, dus de opgehaalde pagina's
 *    kloppen daarna niet meer bij elkaar: een taak die zakt, zou anders twee
 *    keer in beeld staan.
 */
function useTaken(userId: string | null) {
  const [paginaNr, setPaginaNr] = useState(0);
  const [eerdere, setEerdere] = useState<readonly Taak[]>([]);

  const { data: pagina, loading, error, herlaad } = useAsync(
    userId ? () => fetchTaken(userId, { pagina: paginaNr }) : null,
    [userId, paginaNr],
  );

  const rijen = [...eerdere, ...(pagina?.rijen ?? [])];

  const opnieuw = useCallback(() => {
    setEerdere([]);
    setPaginaNr(0);
    herlaad();
  }, [herlaad]);

  const volgendePagina = () => {
    setEerdere(rijen);
    setPaginaNr((n) => n + 1);
  };

  return { pagina, rijen, loading, error, herlaad, opnieuw, volgendePagina };
}

/**
 * Het invoerveld en de knop.
 *
 * ⚠️ **De teller telt in codepunten en niet met `.length`.** `telTekens()` is de
 *    eenheid die de database telt (`char_length`); een teller in
 *    UTF-16-eenheden toont bij emoji een andere grens dan de grens die geldt.
 *    Zie CLAUDE.md, Emoji.
 */
function Invoer({
  userId,
  tz,
  startDag,
  onKlaar,
  onFout,
}: {
  readonly userId: string | null;
  readonly tz: TimeZone | null;
  readonly startDag: Weekday | null;
  readonly onKlaar: () => void;
  readonly onFout: (melding: string | null) => void;
}) {
  const [tekst, setTekst] = useState('');
  const [extra, setExtra] = useState(LEEG);
  const [open, setOpen] = useState({ omschrijving: false, datum: false });
  const [bezig, setBezig] = useState(false);
  const tekens = telTekens(tekst.trim());

  const voegToe = async () => {
    if (userId === null || bezig) return;
    setBezig(true);
    const uitkomst = await maakTaak(userId, { body: tekst });
    // ⚠️ Twee verzoeken die niet atomair zijn: de taak staat dan al, dus het veld gaat leeg en de melding zegt
    //    dat de rest niet bewaard is. Nog eens op toevoegen drukken zou een tweede taak maken.
    const rest = uitkomst.ok ? await bewaarExtra(userId, { id: uitkomst.waarde.id }, extra) : null;
    setBezig(false);

    if (!uitkomst.ok) {
      onFout(uitkomst.melding);
      return;
    }
    setTekst('');
    setExtra(LEEG);
    setOpen({ omschrijving: false, datum: false });
    onFout(rest?.ok === false ? halfBewaard() : null);
    onKlaar();
  };

  return (
    <Card>
      <Field
        label={t('lijst.veld_label')}
        hint={t('lijst.veld_hint')}
        placeholder={t('lijst.veld_plaats')}
        value={tekst}
        onChangeText={setTekst}
        multiline
      />
      <ExtraVelden
        extra={extra}
        open={open}
        onOpen={(veld) => setOpen((o) => ({ ...o, [veld]: true }))}
        onKies={setExtra}
        tz={tz}
        startDag={startDag}
      />
      <View style={styles.voet}>
        <Caption>{t('lijst.teller', { n: tekens, max: TAAK_MAX })}</Caption>
        <Pictogramknop
          glyph="plus"
          accessibilityLabel={t('lijst.toevoegen')}
          laden={bezig}
          disabled={tekens === 0 || tekens > TAAK_MAX || omschrijvingTeLang(extra.omschrijving)}
          onPress={() => void voegToe()}
        />
      </View>
    </Card>
  );
}

/**
 * De lijst in drie groepen: met datum, zonder datum, klaar. De server levert de rijen al in die volgorde
 * (`taakVolgorde()`), dus groeperen verandert de volgorde niet.
 *
 * ⚠️ **Alleen open taken zonder datum zijn met de hand te verschuiven** (`verschuifbaar()`), en de buren komen
 *    uit die groep. Aan het einde van wat er geladen is, staat de buur op de volgende pagina; de knop is daar uit.
 */
function Takenlijst({
  rijen,
  groepen,
  gesloten,
  tz,
  startDag,
  userId,
  totaal,
  meer,
  onGewijzigd,
  onFout,
  onMeer,
}: {
  readonly rijen: readonly Taak[];
  readonly groepen: readonly Lijstgroep[];
  readonly gesloten: readonly string[] | null;
  /** De tijdzone van de gebruiker; `null` zolang het profiel nog laadt. */
  readonly tz: TimeZone | null;
  readonly startDag: Weekday | null;
  readonly userId: string | null;
  readonly totaal: number;
  readonly meer: boolean;
  readonly onGewijzigd: () => void;
  readonly onFout: (melding: string | null) => void;
  readonly onMeer: () => void;
}) {
  const schuifbaar = rijen.filter(verschuifbaar);
  const blokken = [
    { kop: t('lijst.groep_datum'), taken: rijen.filter((x) => x.done_at === null && x.afhandeldatum !== null) },
    { kop: t('lijst.groep_zonder'), taken: schuifbaar },
    { kop: t('lijst.groep_klaar'), taken: rijen.filter((x) => x.done_at !== null) },
  ].filter((b) => b.taken.length > 0);

  return (
    <View style={styles.lijst}>
      {blokken.map((blok) => (
        <Card key={blok.kop}>
          <Sectiekop>{blok.kop}</Sectiekop>
          <Regellijst>
            {blok.taken.map((taak) => (
              <TaakRegel
                key={taak.id}
                taak={taak}
                groepen={groepen}
                gesloten={gesloten}
                tz={tz}
                startDag={startDag}
                userId={userId}
                vorige={buur(schuifbaar, taak, -1)}
                volgende={buur(schuifbaar, taak, +1)}
                onGewijzigd={onGewijzigd}
                onFout={onFout}
              />
            ))}
          </Regellijst>
        </Card>
      ))}

      {meer ? (
        <>
          <Caption>{t('lijst.van_totaal', { aantal: rijen.length, totaal })}</Caption>
          <Button variant="secundair" block onPress={onMeer}>
            {t('lijst.meer_laden')}
          </Button>
        </>
      ) : null}
    </View>
  );
}

/** De buur van `taak` binnen `open`, of `null` aan de rand. */
function buur(open: readonly Taak[], taak: Taak, stap: -1 | 1): Taak | null {
  const plek = open.indexOf(taak);
  if (plek === -1) return null;
  return open[plek + stap] ?? null;
}

/** Wat elke schrijfactie van dit scherm teruggeeft. */
type Uitkomst = { readonly ok: boolean; readonly melding?: string };

/**
 * Voert één schrijfactie uit en vertelt het scherm hoe het afliep.
 *
 * ⚠️ **Een mislukking blijft staan als melding en niet als niets.** Een
 *    `verzetTaak()` die weigert omdat twee taken hetzelfde nummer dragen, geeft
 *    anders een knop die niets doet — en dat is precies de stille terugzetting
 *    waar QS8-314 over gaat.
 */
async function voerUit(
  handeling: () => Promise<Uitkomst>,
  scherm: {
    readonly bezig: boolean;
    readonly setBezig: (b: boolean) => void;
    readonly onFout: (melding: string | null) => void;
    readonly onGewijzigd: () => void;
  },
): Promise<void> {
  if (scherm.bezig) return;
  scherm.setBezig(true);
  const uitkomst = await handeling();
  scherm.setBezig(false);

  scherm.onFout(uitkomst.ok ? null : (uitkomst.melding ?? t('lijst.opslaan_mislukt')));
  // ⚠️ Ook na een mislukking opnieuw lezen: een deel kan wel bewaard zijn, of het antwoord ging verloren nadat de
  //    server al opsloeg. Wat er dan staat, moet zijn wat de groep leest (QS8-908).
  scherm.onGewijzigd();
}

/**
 * Eén regel: de tekst, de stand, en wat je ermee kunt.
 *
 * ⚠️ **Afgevinkt is doorgestreept én in woorden.** Alleen een streep is voor een
 *    schermlezer niets, en `textDecorationLine` reist bovendien niet altijd mee
 *    naar native. De datum eronder zegt hetzelfde in tekst.
 */
function TaakRegel({
  taak,
  groepen,
  gesloten,
  tz,
  startDag,
  userId,
  vorige,
  volgende,
  onGewijzigd,
  onFout,
}: {
  readonly taak: Taak;
  readonly groepen: readonly Lijstgroep[];
  readonly gesloten: readonly string[] | null;
  readonly tz: TimeZone | null;
  readonly startDag: Weekday | null;
  readonly userId: string | null;
  readonly vorige: Taak | null;
  readonly volgende: Taak | null;
  readonly onGewijzigd: () => void;
  readonly onFout: (melding: string | null) => void;
}) {
  const [wijzigt, setWijzigt] = useState(false);
  const [bezig, setBezig] = useState(false);

  const voer = (handeling: () => Promise<Uitkomst>) =>
    void voerUit(handeling, { bezig, setBezig, onFout, onGewijzigd });

  if (wijzigt && userId !== null) {
    return (
      <TaakBewerken
        taak={taak}
        gedeeldeGroep={lezendeGroep(taak, groepen, gesloten)}
        bezig={bezig}
        tz={tz}
        startDag={startDag}
        onStop={() => setWijzigt(false)}
        onOpslaan={(tekst, extra) => {
          setWijzigt(false);
          voer(() => bewaarTaak(userId, taak, tekst, extra));
        }}
      />
    );
  }

  return (
    <TaakWeergave
      taak={taak}
      groepen={groepen}
      gesloten={gesloten}
      tz={tz}
      bezig={bezig}
      vorige={vorige}
      volgende={volgende}
      voer={voer}
      onHernoem={() => setWijzigt(true)}
    />
  );
}

/**
 * De regel zelf, los van de bewerkstand.
 *
 * ⚠️ QS8-898: het vinkje staat in het vak links (`Regel`) en is geen knop meer in de rij eronder. De staat blijft
 *    in woorden staan (de datum in `meta`) en in `aria-checked`; een streep alleen is voor een schermlezer niets.
 */
function TaakWeergave({
  taak,
  groepen,
  gesloten,
  tz,
  bezig,
  vorige,
  volgende,
  voer,
  onHernoem,
}: {
  readonly taak: Taak;
  readonly groepen: readonly Lijstgroep[];
  readonly gesloten: readonly string[] | null;
  readonly tz: TimeZone | null;
  readonly bezig: boolean;
  readonly vorige: Taak | null;
  readonly volgende: Taak | null;
  readonly voer: (handeling: () => Promise<Uitkomst>) => void;
  readonly onHernoem: () => void;
}) {
  const af = taak.done_at !== null;

  return (
    <Regel
      markering={{
        soort: 'vinkje',
        aan: af,
        bezig,
        onWissel: () => voer(() => zetAfgevinkt(taak.id, !af)),
      }}
      titel={taak.body}
      meta={
        <>
          {taak.omschrijving === null ? null : <Omschrijving titel={taak.body} tekst={taak.omschrijving} />}
          <Datumlabel taak={taak} tz={tz} />
        </>
      }
      acties={
        <Regelvoet
          titel={taak.body}
          schuifbaar={verschuifbaar(taak)}
          bezig={bezig}
          vorige={vorige}
          volgende={volgende}
          onVerzet={(buurman) => voer(() => verzetTaak(taak, buurman))}
          onHernoem={onHernoem}
          onWeg={() => voer(() => verwijderTaak(taak.id))}
        />
      }
    >
      <Deelblok taak={taak} groepen={groepen} bezig={bezig} onDeel={(g) => voer(() => deelTaak(taak.id, g))} />
      <DeelOmschrijving taak={taak} groepen={groepen} gesloten={gesloten} bezig={bezig} voer={voer} />
    </Regel>
  );
}

/**
 * De onderrand van een regel: de knoppen, of de bevestiging die er één vervangt.
 *
 * ⚠️ **De bevestiging woont hier en niet in `TaakRegel`.** Verwijderen is de
 *    enige onomkeerbare knop van de vier, dus de vraag *"weet je het zeker"*
 *    hoort bij de knop die hem stelt — niet bij de regel eromheen. Aanleiding was
 *    QS8-386: met de hernoemknop erbij liep `TaakRegel` over de vijftig regels en
 *    werd `regel15:controle` rood.
 */
function Regelvoet({
  titel,
  schuifbaar,
  bezig,
  vorige,
  volgende,
  onVerzet,
  onHernoem,
  onWeg,
}: {
  readonly titel: string;
  readonly schuifbaar: boolean;
  readonly bezig: boolean;
  readonly vorige: Taak | null;
  readonly volgende: Taak | null;
  readonly onVerzet: (buurman: Taak) => void;
  readonly onHernoem: () => void;
  readonly onWeg: () => void;
}) {
  const [vraagt, setVraagt] = useState(false);

  if (vraagt) {
    return (
      <Bevestiging
        tekst={bevestigingen().taakVerwijderen}
        bezig={bezig}
        onBevestig={onWeg}
        onAnnuleer={() => setVraagt(false)}
      />
    );
  }

  return (
    <Regelknoppen
      titel={titel}
      schuifbaar={schuifbaar}
      bezig={bezig}
      vorige={vorige}
      volgende={volgende}
      onVerzet={onVerzet}
      onHernoem={onHernoem}
      onWeg={() => setVraagt(true)}
    />
  );
}

/**
 * Wat er over deze taak naar de groep gaat, en de knop die dat omzet.
 *
 * ⚠️⚠️ **Delen is per taak en met één gekozen groep** — besluit van Quinten,
 *    09-09-2026, variant B2 van QS8-378. Niet "iedereen met wie je een groep
 *    deelt": zit er een leidinggevende in één van je gezelschappen, dan ziet die
 *    anders je boodschappenlijst. CLAUDE.md waarschuwt daar bij domeinregel 7
 *    met zoveel woorden voor.
 *
 * ⚠️ **Bij één groep vraagt de app niets**, en dat is dezelfde afweging die
 *    `beslissendeGroep()` in `modules/buddies/deling.ts` maakte: een keuze
 *    stellen die er niet is, is een stille keuze onder een andere naam. Pas bij
 *    twee of meer verschijnt de lijst — en sinds QS8-651 zónder voorgeselecteerde
 *    groep, via `enigeOfGekozen()`: een voorselectie is een keuze die de
 *    gebruiker niet maakte, met een deelknop die aan stond.
 *
 * ⚠️ **De knop schrijft geen kolom maar roept een RPC aan.** `visibility` en
 *    `shared_group_id` staan in geen enkele kolomgrant; de grendel is de
 *    database en niet dit scherm.
 */
function Deelblok({
  taak,
  groepen,
  bezig,
  onDeel,
}: {
  readonly taak: Taak;
  readonly groepen: readonly Lijstgroep[];
  readonly bezig: boolean;
  readonly onDeel: (groupId: string | null) => void;
}) {
  const [kiest, setKiest] = useState(false);
  const gedeeldMet = groepen.find((g) => g.id === taak.shared_group_id);

  if (taak.shared_group_id !== null) {
    return (
      <View style={styles.knoppen}>
        {/*
          ⚠️ **De naamloze tak is bereikbaar, en dat was hij stil.** `Gedeeld met `
             zonder naam stond er tot de security-ronde op QS8-381: `gedeeldMet`
             komt uit `fetchMijnGroepen()`, en die laat een gearchiveerde groep
             met opzet weg (0153) terwijl de taak daar wél gedeeld blijft — een
             archief blijft leesbaar, dat is de lees/schrijf-splitsing. De
             eigenaar las dan dat hij deelde en niet met wie.

             De andere twee routes hierheen zijn dicht gemaakt in plaats van
             opgevangen: een ex-lid deelt niet door (migratie 0248 §5) en een
             verwijderde groep laat geen `('group', null)` achter (de CHECK
             daar). Wat overblijft is het archief, en dat krijgt een zin.
        */}
        <Caption>
          {gedeeldMet
            ? t('lijst.deel_aan', { groep: gedeeldMet.name })
            : t('lijst.deel_aan_onbekend')}
        </Caption>
        <Button variant="stil" disabled={bezig} onPress={() => onDeel(null)}>
          {t('lijst.deel_terug')}
        </Button>
      </View>
    );
  }

  if (groepen.length === 0) return <Caption>{t('lijst.deel_geen_groep')}</Caption>;

  // ⚠️ "De enige groep, als die er is" via dezelfde regel als elke andere
  //    groepskeuze, en niet via `groepen.length === 1` met een eigen greep: zo
  //    staat de één-groep-regel op één plek en telt de naadtest deze binding mee.
  const enige = enigeOfGekozen(groepen, '', (g) => g.id);

  if (enige !== undefined || !kiest) {
    return (
      <View style={styles.knoppen}>
        <Caption>{t('lijst.deel_uit')}</Caption>
        {/*
          ⚠️ **Symbool met tekst, en bij één groep noemt de tekst de groep vóór de tik** (QS8-912, besluit van Quinten,
             domeinregel 7). Bij één groep deelt deze tik meteen — er is geen bevestiging bijgekomen — en dan staat
             er "Gedeeld met {groep}" met een knop om het terug te draaien. Bij meerdere groepen opent de tik
             `Groepskeuze`, met de uitleg wat de groep ziet.
        */}
        <Pictogramknop
          glyph="share-variant-outline"
          tekst={enige === undefined ? t('lijst.deel_knop') : t('lijst.deel_met_label', { groep: enige.name })}
          disabled={bezig}
          accessibilityLabel={enige === undefined ? t('lijst.deel_knop') : t('lijst.deel_met_label', { groep: enige.name })}
          onPress={() => (enige !== undefined ? onDeel(enige.id) : setKiest(true))}
        />
      </View>
    );
  }

  return <Groepskeuze groepen={groepen} bezig={bezig} onKies={onDeel} />;
}

/** De keuzelijst die alleen verschijnt bij twee of meer groepen. */
function Groepskeuze({
  groepen,
  bezig,
  onKies,
}: {
  readonly groepen: readonly Lijstgroep[];
  readonly bezig: boolean;
  readonly onKies: (groupId: string) => void;
}) {
  // ⚠️ QS8-651: leeg, en niet de eerste. Deze lijst staat er alleen bij twee of
  //    meer groepen, en dan is "de eerste" een groep die niemand aanwees.
  const [keuze, setKeuze] = useState('');
  const gekozen = enigeOfGekozen(groepen, keuze, (g) => g.id);

  return (
    <Card nested>
      <Caption>{t('lijst.deel_uitleg')}</Caption>
      <Choice
        label={t('lijst.deel_kies')}
        opties={groepen.map((g) => ({ waarde: g.id, label: g.name }))}
        waarde={gekozen?.id ?? ''}
        onKies={setKeuze}
        disabled={bezig}
        hint={gekozen === undefined ? t('lijst.deel_kies_eerst') : undefined}
      />
      <Pictogramknop
        glyph="share-variant-outline"
        tekst={gekozen === undefined ? t('lijst.deel_knop') : t('lijst.deel_met_label', { groep: gekozen.name })}
        laden={bezig}
        disabled={gekozen === undefined}
        accessibilityLabel={gekozen === undefined ? t('lijst.deel_knop') : t('lijst.deel_met_label', { groep: gekozen.name })}
        onPress={() => {
          if (gekozen !== undefined) onKies(gekozen.id);
        }}
      />
    </Card>
  );
}

/** De vier knoppen onder een regel (het vinkje staat in het vak links). Apart, want vier knoppen is geen regel. */
function Regelknoppen({
  titel,
  schuifbaar,
  bezig,
  vorige,
  volgende,
  onVerzet,
  onHernoem,
  onWeg,
}: {
  readonly titel: string;
  /** Alleen open taken zonder datum krijgen omhoog en omlaag. */
  readonly schuifbaar: boolean;
  readonly bezig: boolean;
  readonly vorige: Taak | null;
  readonly volgende: Taak | null;
  readonly onVerzet: (buurman: Taak) => void;
  readonly onHernoem: () => void;
  readonly onWeg: () => void;
}) {
  return (
    <View style={styles.knoppen}>
      {/*
        ⚠️ De buur gaat mee in de aanroep en niet als vlag ernaast. Zo kan een
           knop die aan staat geen buur missen: `disabled` en `onPress` lezen
           dezelfde waarde.
      */}
      {schuifbaar ? (
        <>
          <Pictogramknop
            glyph="arrow-up"
            accessibilityLabel={t('lijst.omhoog_label', { titel })}
            disabled={bezig || vorige === null}
            onPress={() => vorige !== null && onVerzet(vorige)}
          />
          <Pictogramknop
            glyph="arrow-down"
            accessibilityLabel={t('lijst.omlaag_label', { titel })}
            disabled={bezig || volgende === null}
            onPress={() => volgende !== null && onVerzet(volgende)}
          />
        </>
      ) : null}
      <Pictogramknop glyph="pencil-outline" accessibilityLabel={t('lijst.hernoemen_label', { titel })} disabled={bezig} onPress={onHernoem} />
      <Pictogramknop
        glyph="trash-can-outline"
        variant="gevaar" tekst={t('knop.verwijderen')}
        accessibilityLabel={t('lijst.verwijderen_label', { titel })}
        disabled={bezig}
        onPress={onWeg}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  lijst: { gap: space.blokGap },
  voet: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space.blokGap,
  },
  knoppen: { flexDirection: 'row', flexWrap: 'wrap', gap: space.blokGap - 3, alignItems: 'center' },
});

// ⚠️ QS8-705: een renderfout op dit tabblad is een foutstaat met herstelknop en
//    geen wit scherm. Zie `src/shared/ui/TabFout.tsx`.
export { TabFout as ErrorBoundary } from '@/shared/ui';
