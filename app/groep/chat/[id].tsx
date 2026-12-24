import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { useProfiel, useSession } from '@/modules/auth';
import {
  bewaarChatCache,
  chatUitCache,
  cursorVan,
  fetchChat,
  fetchGroep,
  huidigeGroepsperiode,
  isSysteembericht,
  meldBericht,
  meldredenLabels,
  MELDREDENEN,
  type Meldreden,
  gevouwenTekst,
  systeemberichtTekst,
  vouwSysteemberichten,
  type ChatRegelItem,
  BIJLAGE_BEWAARDAGEN,
  soortBijlage,
  soortUitPad,
  stuurBericht,
  verwijderBericht,
  voegSamen,
  volgChat,
  type ChatBericht,
  type Groep,
} from '@/modules/buddies';
import { opmaaktaal, t } from '@/shared/i18n';
import { space } from '@/shared/theme';
import { toonKlokTijd, type TimeZone } from '@/shared/time';
import {
  AsyncView,
  Body,
  Bevestiging,
  bevestigingen,
  Button,
  Pictogramknop,
  Caption,
  Card,
  ChatRegel,
  type Chatbijlage,
  Field,
  Meldpaneel,
  Screen,
  knoppenrij,
} from '@/shared/ui';
import { naarVerzending } from '@/shared/kiezers';
import {
  useChatbijlage,
  type Chatbijlagekeuze,
  useDocumentOpenen,
  type Documentopener,
} from '@/modules/buddies/react';
import { useApplaus } from '@/schermen/chat/useApplaus';
import { useChatGezien } from '@/schermen/groep/useChatGezien';
import { ApplausOnderBericht, sprekersUit } from '@/schermen/chat/ApplausOnderBericht';
import { useVolgTaal } from '@/shared/i18n/react';

/** De vijf redenen met hun labels; een functie, want de taal ligt niet vast op importtijd. */
function MELDREDEN_OPTIES(): readonly { readonly waarde: string; readonly label: string }[] {
  const labels = meldredenLabels();
  return MELDREDENEN.map((r) => ({ waarde: r, label: labels[r] }));
}

/**
 * De bijlage van één bericht, klaar voor `ChatRegel`.
 *
 * ⚠️⚠️ **De soort komt uit `type` en niet uit `attachment_url`.** Het pad is
 *    `<groep>/<afzender>/<naam>.<ext>` en dat is voor `chatfotos` en `chatdocs`
 *    identiek; `soortBijlage()` is de enige plek waar de emmer wordt afgeleid,
 *    en migratie 0242 is wat de soort aan de extensie gepaard houdt.
 *
 * ⚠️⚠️ **De twee takken doen tegengestelde dingen met `attachment_url`, en dat
 *    is de naad van deze feature.** Bij een foto is het al een **ondertekende
 *    URL** en gaat hij rechtstreeks door. Bij een document is het een **kaal
 *    pad**: het gaat níét naar het component, alleen naar `opener.openen()`,
 *    die eerst tekent. Wisselen die twee ooit om, dan lekt er een pad naar een
 *    `<Image>` of een handtekening naar de vergelijking hieronder.
 *
 * ⚠️ `pad !== null &&` staat er met opzet vóór elke vergelijking: zonder dat
 *    zou `null === null` een bericht zonder pad eeuwig als "bezig" tonen.
 */
function chatbijlage(bericht: ChatBericht, opener: Documentopener): Chatbijlage | undefined {
  const soort = soortBijlage(bericht);
  if (soort === null) return undefined;
  if (soort === 'foto') return { soort: 'foto', url: bericht.attachment_url };

  const pad = bericht.attachment_url;
  return {
    soort: 'doc',
    naam: bericht.attachment_name ?? '',
    documentsoort: pad === null ? null : soortUitPad(pad),
    bezig: pad !== null && opener.bezigPad === pad,
    fout: pad !== null && opener.foutPad === pad ? t('chatdoc.openen_mislukt') : null,
    onOpenen: () => {
      if (pad !== null) void opener.openen(pad);
    },
  };
}

/**
 * De groepschat — QS8-69.
 *
 * ⚠️ Realtime en geen polling: het acceptatiecriterium is aflevering binnen twee
 *    seconden. Bij een signaal haalt dit scherm de nieuwste pagina op en voegt hem
 *    samen met wat er al staat (`voegSamen`). Het losse bericht uit de payload
 *    invoegen zou goedkoper zijn, maar die payload heeft geen naam en geen avatar —
 *    die staan in `profiles` — en dan heet een nieuw bericht "Een buddy" tot de
 *    volgende verversing.
 *
 * ⚠️ De chat leest bij een slechte verbinding uit de cache van de lopende
 *    groepsperiode. Een cache van een oudere periode wordt weggegooid en niet
 *    getoond: een gesprek van drie weken terug tonen als "de groep nu" is erger
 *    dan een leeg scherm, want dan denk je dat er niets gebeurd is.
 *
 * ⚠️ Wat hier staat, staat er omdat mensen het zelf getypt hebben, plus
 *    systeemberichten van de allowlist uit migratie 0025. Er is geen enkel
 *    berichttype dat een gemiste week, een verbroken reeks of een achterstand van
 *    iemand anders kan bevatten — de database laat het niet bestaan
 *    (domeinregel 7).
 */
export default function GroepChat() {
  useVolgTaal();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { userId } = useSession();
  const { profiel } = useProfiel();

  const [groep, setGroep] = useState<Groep | null>(null);
  const [berichten, setBerichten] = useState<readonly ChatBericht[] | null>(null);
  const [meer, setMeer] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [uitCache, setUitCache] = useState(false);
  const [ouderBezig, setOuderBezig] = useState(false);
  const [wegFout, setWegFout] = useState<string | null>(null);

  const lijst = useRef<FlatList<ChatRegelItem> | null>(null);

  /**
   * ⚠️ Eén opener voor het hele gesprek en niet één per rij. De stand hangt aan
   *    het pad (`bezigPad`, `foutPad`), zodat een tik op het ene document geen
   *    spinner onder het andere zet — en zodat een rij die uit beeld scrolt zijn
   *    poging niet vergeet.
   */
  const opener = useDocumentOpenen();

  /**
   * Het nieuwste bericht dat we al naar beneden gescrold hebben.
   *
   * ⚠️ Zonder dit springt "Ouder laden" je terug naar de onderkant. De lijst
   *    scrolt op `onContentSizeChange`, en die vuurt ook als er bovenaan iets
   *    bíjkomt — dus dan lees je precies niet wat je net opvroeg.
   */
  const laatstGezien = useRef<string | null>(null);

  const periodeStart = groep === null ? null : huidigeGroepsperiode(groep).startDate;

  // ---------------------------------------------------------------------------
  // Eerste lading: de groep, dan de cache, dan de server
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (!id) return;
    let levend = true;

    (async () => {
      try {
        const g = await fetchGroep(id);
        if (!levend) return;
        setGroep(g);

        if (g === null) {
          setBerichten([]);
          return;
        }

        const start = huidigeGroepsperiode(g).startDate;

        // ⚠️ Eerst de cache op het scherm en dán de server. Bij een trage
        //    verbinding staat er zo binnen een oogwenk iets in plaats van een
        //    spinner, en de server overschrijft het zodra hij antwoordt.
        const bewaard = await chatUitCache(id, start);
        if (levend && bewaard !== null && bewaard.length > 0) {
          setBerichten(bewaard);
          setUitCache(true);
          setLoading(false);
        }

        const pagina = await fetchChat(id);
        if (!levend) return;

        setBerichten(pagina.berichten);
        setMeer(pagina.meer);
        setUitCache(false);
        setError(null);
        void bewaarChatCache(id, start, pagina.berichten);
      } catch (fout: unknown) {
        // ⚠️ Staat er al iets uit de cache, dan is dit geen foutscherm maar een
        //    regel erboven. Het gesprek dat je al las weghalen voor een melding
        //    dat het internet weg is, is precies het tegenovergestelde van wat een
        //    cache moet doen.
        if (levend) setError(fout);
      } finally {
        if (levend) setLoading(false);
      }
    })();

    return () => {
      levend = false;
    };
  }, [id]);

  // ---------------------------------------------------------------------------
  // Realtime
  // ---------------------------------------------------------------------------
  const verversNieuwste = useCallback(() => {
    if (!id) return;

    fetchChat(id)
      .then((pagina) => {
        setBerichten((oud) => {
          const samen = voegSamen(oud ?? [], pagina.berichten);
          if (periodeStart !== null) void bewaarChatCache(id, periodeStart, samen);
          return samen;
        });
        setUitCache(false);
        setError(null);
      })
      .catch(() => {
        // Stil: een mislukte verversing mag het gesprek dat er staat niet
        // vervangen door een foutscherm. De volgende gebeurtenis of het
        // heropenen van het scherm probeert het opnieuw.
      });
  }, [id, periodeStart]);

  useEffect(() => {
    if (!id) return;
    // ⚠️ De opzegfunctie moet echt aangeroepen worden: een abonnement dat blijft
    //    hangen, telt door op een gratis tier.
    return volgChat(userId, id, verversNieuwste);
  }, [userId, id, verversNieuwste]);

  // ---------------------------------------------------------------------------
  // Terug in de tijd
  // ---------------------------------------------------------------------------
  async function laadOuder() {
    if (!id || berichten === null || ouderBezig) return;

    const cursor = cursorVan(berichten);
    if (cursor === null) return;

    setOuderBezig(true);
    try {
      const pagina = await fetchChat(id, cursor);
      setBerichten((oud) => voegSamen(oud ?? [], pagina.berichten));
      setMeer(pagina.meer);
    } catch (fout: unknown) {
      setError(fout);
    } finally {
      setOuderBezig(false);
    }
  }

  /**
   * Een eigen bericht weghalen.
   *
   * ⚠️ Meteen uit de lijst en niet wachten op de server, want de eigen
   *    DELETE-gebeurtenis komt hier niet terug: het abonnement staat bewust
   *    alleen op INSERT. Mislukt het, dan komt de melding en zet de volgende
   *    verversing hem terug — dat is beter dan een regel die blijft staan zonder
   *    dat iemand weet waarom.
   */
  /**
   * Melden — QS8-232.
   *
   * ⚠️ **Het paneel staat onder de lijst en niet in een dialoog over het
   *    bericht heen.** Wie meldt, wil kunnen blijven zien waar het over ging;
   *    een overlay die de chat afdekt maakt van de melding een handeling in het
   *    donker. Vandaar één geopend bericht tegelijk in de state.
   */
  const [meldId, setMeldId] = useState<string | null>(null);
  /** Het eigen bericht waar de weghaalvraag bij openstaat (QS8-912: niets verdwijnt zonder bevestiging). */
  const [wegId, setWegId] = useState<string | null>(null);
  const [meldBezig, setMeldBezig] = useState(false);
  const [meldFout, setMeldFout] = useState<string | null>(null);
  const [gemeld, setGemeld] = useState<readonly string[]>([]);

  async function verstuurMelding(reden: string, toelichting: string) {
    if (meldId === null || !id) return;
    setMeldBezig(true);
    setMeldFout(null);

    const uitkomst = await meldBericht(id, meldId, reden as Meldreden, toelichting);
    setMeldBezig(false);

    if (!uitkomst.ok) {
      setMeldFout(uitkomst.melding);
      return;
    }

    setGemeld((huidig) => [...huidig, meldId]);
    setMeldId(null);
  }

  async function haalWeg(berichtId: string) {
    setBerichten((oud) => (oud ?? []).filter((b) => b.id !== berichtId));

    const uitkomst = await verwijderBericht(berichtId);
    if (!uitkomst.ok) {
      setWegFout(uitkomst.melding);
      verversNieuwste();
      return;
    }

    setWegFout(null);

    // ⚠️ De cache wordt binnen de state-updater geschreven en niet uit de
    //    `berichten` van deze render. Die variabele is bevroren op het moment dat
    //    deze functie gemaakt werd, en er zit een netwerkronde tussen: kwam er
    //    intussen via `volgChat` een bericht binnen, dan zou de cache met een
    //    oudere, incomplete lijst overschreven worden — precies op het moment dat
    //    een slechte verbinding er het meest op leunt. Bevinding van de
    //    code-review op EPIC 7.
    setBerichten((oud) => {
      const zonder = (oud ?? []).filter((b) => b.id !== berichtId);
      if (periodeStart !== null && id) void bewaarChatCache(id, periodeStart, zonder);
      return zonder;
    });
  }

  const tz = profiel?.tz ?? groep?.tz ?? 'UTC';
  const applaus = useApplaus(
    userId ?? null,
    id ?? '',
    (berichten ?? []).map((b) => b.completion_id),
  );
  const sprekers = useMemo(() => sprekersUit(berichten ?? []), [berichten]);
  // QS8-1065 (K35): de groepskaart weet zo dat je dit gelezen hebt. Lokaal, nooit in de database.
  useChatGezien(id ?? '', berichten?.at(-1)?.created_at ?? null, applaus.beschikbaar === 'klaar');

  return (
    <Screen
      title={groep?.name ?? t('chat.titel')}
      eyebrow={t('chat.eyebrow')}
      scroll={false}
      terug={{ naar: `/groep/${id}` }}
    >
      {/*
        ⚠️ `data` is de groep plús de berichten, en `isEmpty` kijkt naar de groep.
           Met alleen de berichtenlijst erin kreeg een niet-lid "Nog geen
           berichten" te zien plus een invoerveld dat bij elke poging weigert —
           en dat is precies het orakel dat `fetchGroep()` juist vermijdt: een
           groep waar je niet in zit hoort er hetzelfde uit te zien als een groep
           die niet bestaat.

           Een lege lijst in een groep waar je wél in zit is géén leegstaat: dan
           hoort de invoerbalk er te staan. Vandaar de `ListEmptyComponent`.
      */}
      <AsyncView
        loading={loading}
        error={berichten === null ? error : null}
        data={berichten === null ? undefined : { groep, rijen: berichten }}
        isEmpty={(s) => s.groep === null}
        onRetry={verversNieuwste}
        empty={{
          symbool: 'onbekend', title: t('chat.geen_lid_titel'),
          body:
            t('chat.geen_lid_tekst'),
        }}
      >
        {({ groep: g, rijen }) => (
          <View style={styles.vult}>
            {uitCache ? (
              <Caption>{t('chat.uit_cache')}</Caption>
            ) : null}

            {wegFout === null ? null : <Caption danger>{wegFout}</Caption>}
            {applaus.fout === null ? null : <Caption danger>{applaus.fout}</Caption>}
            {applaus.beschikbaar === 'fout' ? <Caption>{t('applaus.niet_beschikbaar')}</Caption> : null}

            <FlatList
              ref={lijst}
              style={styles.vult}
              /*
                ⚠️ **Samengevouwen systeemberichten — QS8-198.** Een actieve groep
                   bedolf zijn eigen gesprek onder systeemregels. Drie of meer
                   gelijksoortige op dezelfde dag worden één regel; er valt niets
                   weg, alleen de herhaling.

                ⚠️ **Op de klok van de groep en niet die van de lezer.** `tz`
                   hierboven is de tijdzone van het profiel — goed voor de
                   klokjes naast een bericht, want dat is een lezersvraag. Waar
                   de dag ophoudt is een gróepsvraag (domeinregel 1): anders
                   ziet een lid op reis een ander aantal regels dan zijn
                   groepsgenoten thuis, en dan praten ze over een gesprek dat er
                   voor ieder anders uitziet.
              */
              data={vouwSysteemberichten(rijen, (g?.tz ?? tz) as TimeZone)}
              keyExtractor={(regel) =>
                regel.soort === 'gevouwen' ? `gevouwen-${regel.id}` : regel.bericht.id
              }
              contentContainerStyle={styles.rijen}
              // ⚠️ Alleen naar beneden als er onderaan iets nieuws is bijgekomen.
              //    Zonder deze vergelijking springt "Ouder laden" je terug naar de
              //    onderkant, want dan verandert de inhoudshoogte ook.
              onContentSizeChange={() => {
                const nieuwste = rijen.at(-1)?.id ?? null;
                if (nieuwste === laatstGezien.current) return;
                laatstGezien.current = nieuwste;
                lijst.current?.scrollToEnd({ animated: false });
              }}
              keyboardShouldPersistTaps="handled"
              ListHeaderComponent={
                meer ? (
                  <Button symbool="chevron-up" variant="stil" block busy={ouderBezig} onPress={() => void laadOuder()}>
                    {t('chat.ouder_laden')}
                  </Button>
                ) : null
              }
              ListEmptyComponent={
                <Card nested>
                  <Body muted>
                    {t('chat.nog_niets')}
                  </Body>
                </Card>
              }
              renderItem={({ item: regel }) =>
                regel.soort === 'gevouwen' ? (
                  <ChatRegel body={gevouwenTekst(regel)} />
                ) : isSysteembericht(regel.bericht) ? (
                  // ⚠️ De zin wordt hier gemaakt en komt niet uit `item.body` —
                  //    migratie 0059, QS8-107 stap 2. `body` is nog wél gevuld,
                  //    maar alleen als terugval; het rechtstreeks tonen zou de
                  //    Nederlandse zin uit de database vastzetten in het scherm,
                  //    en dat is precies wat vertalen straks onmogelijk maakt.
                  <View style={styles.systeem}>
                    <ChatRegel body={systeemberichtTekst(regel.bericht)} />
                    <ApplausOnderBericht
                      bericht={regel.bericht}
                      userId={userId ?? null}
                      stand={applaus}
                      namen={sprekers}
                    />
                  </View>
                ) : (
                  <ChatRegel
                    body={regel.bericht.body}
                    bijlage={chatbijlage(regel.bericht, opener)}
                    senderName={regel.bericht.sender_name}
                    senderAvatar={regel.bericht.sender_avatar}
                    vanMij={regel.bericht.sender_id === userId}
                    tijd={toonKlokTijd(regel.bericht.created_at, tz, opmaaktaal())}
                    {...(regel.bericht.sender_id === userId
                      ? { onWeghalen: () => setWegId(regel.bericht.id) }
                      : { onMelden: () => setMeldId(regel.bericht.id) })}
                  />
                )
              }
            />

            {meldId === null ? null : (
              <Meldpaneel
                redenen={MELDREDEN_OPTIES()}
                bezig={meldBezig}
                fout={meldFout}
                onVerstuur={(reden, toelichting) => void verstuurMelding(reden, toelichting)}
                onAnnuleer={() => {
                  setMeldId(null);
                  setMeldFout(null);
                }}
              />
            )}

            {wegId === null ? null : (
              <Bevestiging
                tekst={bevestigingen().berichtWeghalen}
                onBevestig={() => {
                  void haalWeg(wegId);
                  setWegId(null);
                }}
                onAnnuleer={() => setWegId(null)}
              />
            )}

            {gemeld.length === 0 ? null : <Caption>{t('melden.verzonden')}</Caption>}

            <Invoer
              groupId={id ?? ''}
              senderId={userId ?? null}
              onVerstuurd={verversNieuwste}
            />
          </View>
        )}
      </AsyncView>

      <Button symbool="arrow-left" variant="stil" block onPress={() => router.replace(`/groep/${id}`)}>
        {t('chat.terug')}
      </Button>
    </Screen>
  );
}

/**
 * De invoerbalk.
 *
 * ⚠️ Het veld wordt pas geleegd nadat de server het bericht heeft aangenomen. Een
 *    optimistische leging voelt sneller, maar bij een mislukte verzending is je
 *    zin dan weg én is er niets verstuurd — en dat is de ergste van de twee.
 */
function Invoer({
  groupId,
  senderId,
  onVerstuurd,
}: {
  readonly groupId: string;
  readonly senderId: string | null;
  readonly onVerstuurd: () => void;
}) {
  const [tekst, setTekst] = useState('');
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  // ⚠️ De bijlage blijft hier tot de server hem heeft aangenomen — zelfde reden
  //    als bij de tekst hierboven: bij een mislukte verzending is je keuze
  //    anders weg én is er niets verstuurd.
  const keuze = useChatbijlage();

  async function verstuur() {
    // ⚠️ Zonder sessie helemaal niet versturen. Een lege afzender liep de server
    //    in en kwam terug als een weigering van RLS, waarna het scherm zei dat je
    //    misschien geen lid meer was van de groep — een beschuldiging voor iets
    //    dat gewoon een sessie is die nog laadt. Zelfde les als in EPIC 6.
    if (senderId === null || senderId === '' || groupId === '') {
      setFout(t('chat.sessie_laadt'));
      return;
    }

    setBezig(true);
    setFout(null);

    const uitkomst = await stuurBericht(
      groupId,
      senderId,
      tekst,
      keuze.bijlage === null ? undefined : naarVerzending(keuze.bijlage),
    );
    setBezig(false);

    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      return;
    }

    setTekst('');
    keuze.wis();
    onVerstuurd();
  }

  return (
    <View style={styles.invoer}>
      <Field
        label={t('chat.invoer_label')}
        value={tekst}
        onChangeText={setTekst}
        multiline
        maxLength={4000}
        placeholder={t('chat.invoer_hint')}
        {...(fout === null ? {} : { error: fout })}
      />
      {keuze.fout === null ? null : <Caption danger>{keuze.fout}</Caption>}

      <Bijlageknoppen keuze={keuze} />

      <Pictogramknop
        glyph="send"
        accessibilityLabel={t('chat.versturen')}
        variant="accent"
        laden={bezig}
        // ⚠️ Een bijlage zonder onderschrift is een volwaardig bericht — spiegel
        //    van `chat_messages_inhoud_vereist` (0024) en van `berichtSchema`.
        //    Tijdens het versturen toont hij een spinner en neemt hij geen tik aan (`laden`).
        disabled={tekst.trim() === '' && keuze.bijlage === null}
        onPress={() => void verstuur()}
      />
    </View>
  );
}

/**
 * De twee bijlageknoppen, of de ene weghaalknop.
 *
 * ⚠️ **Allebei de knoppen staan er altijd, ook zonder gekozen bijlage** — een
 *    knop die pas verschijnt als je iets gedaan hebt, is geen ingang. En het
 *    zijn er twee naast elkaar en geen menu achter één knop: PRD 7.4 vraagt om
 *    documenten *náást* foto's, en een soort die je eerst moet uitvouwen bestaat
 *    voor de helft van de gebruikers niet.
 *
 * ⚠️ **Een gekozen bijlage krijgt een zin en niet alleen een veranderde knop.**
 *    Zonder die bevestiging is de enige aanwijzing dát het gelukt is, dat er
 *    iets ánders op de knop staat — en dat leest niemand als "gelukt". Bij een
 *    document staat de **naam** in die zin: wie drie pdf's in zijn map heeft,
 *    wil vóór het versturen weten welke hij pakte.
 */
function Bijlageknoppen({ keuze }: { readonly keuze: Chatbijlagekeuze }) {
  const gekozen = keuze.bijlage;

  if (gekozen === null) {
    return (
      <>
        {/*
          ⚠️ **De laadstand wijst één knop aan en niet allebei** — QS8-444. Tussen
             de tik en de bytes zit het systeemvenster plús het lezen, en dat
             laatste mag tot dertig seconden duren bij een bestand dat nog uit
             iCloud of Drive moet komen. Zonder deze `busy` gebeurt er in die tijd
             niets zichtbaars en tikt de gebruiker nog eens.
        */}
        <View style={styles.bijlagen}>
          <Pictogramknop
            glyph="image-plus"
            accessibilityLabel={t('chatfoto.knop')}
            laden={keuze.bezig === 'foto'}
            disabled={keuze.bezig !== null}
            onPress={() => void keuze.kiesEenFoto()}
          />
          <Pictogramknop
            glyph="paperclip"
            accessibilityLabel={t('chatdoc.knop')}
            laden={keuze.bezig === 'doc'}
            disabled={keuze.bezig !== null}
            onPress={() => void keuze.kiesEenDocument()}
          />
        </View>
      </>
    );
  }

  return (
    <>
      <Caption>
        {gekozen.soort === 'foto'
          ? t('chatfoto.gekozen')
          : `${t('chatdoc.gekozen')}: ${gekozen.naam}`}
      </Caption>

      {/*
        ⚠️ **De bewaartermijn staat er vóór het versturen en niet erna** — QS8-396.
           Een gebruiker die weet dat de server zijn bijlage na drie weken
           weggooit, kiest anders dan een gebruiker die dat pas merkt als hij weg
           is. Het is bovendien de eerlijke helft van dezelfde belofte: de zin die
           straks in de plaats van de bijlage staat, noemt hetzelfde getal.

        ⚠️ **Sinds QS8-408 ook bij een document, en sinds QS8-411 met dezelfde
           zin.** Hier stond eerst dat de zin alléén bij een foto hoorde (de
           opruimpas dekte `chatdocs` niet), en daarna dat het er twee waren met
           elk een eigen constante. Dat tweede was een afwijking van een besluit
           dat er al lag: **één termijn, één constante, en één sleutel waar de
           zin voor beide klopt.** Deze zin gaat over de server en niet over wat
           je koos, dus hij klopt voor beide.
      */}
      <Caption>{t('bijlage.bewaartermijn', { dagen: BIJLAGE_BEWAARDAGEN })}</Caption>
      <Pictogramknop
        glyph="close"
        accessibilityLabel={gekozen.soort === 'foto' ? t('chatfoto.weghalen') : t('chatdoc.weghalen')}
        onPress={keuze.haalWeg}
      />
    </>
  );
}

const styles = StyleSheet.create({
  vult: { flex: 1 },
  systeem: { alignItems: 'center', gap: space.blokGap - 6 },
  rijen: { gap: space.blokGap - 6, paddingBottom: space.blokGap },
  invoer: { gap: space.blokGap - 6, paddingTop: space.blokGap - 6 },
  // De regel van elk knoppenblok (QS8-1024): zie `Knoppenrij`.
  bijlagen: knoppenrij,
});
