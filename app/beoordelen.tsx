import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useSession } from '@/modules/auth';
import {
  beoordeel,
  fetchBeoordelingen,
  INTREKVENSTER_MINUTEN,
  trekGoedkeuringIn,
  volgBeoordelingen,
  type Cursor,
  type TeBeoordelen,
  type Wachtrij,
} from '@/modules/completions';
import { useZinTerugMag } from '@/schermen/beoordelen/useZinTerugMag';
import { ZinTerug } from '@/schermen/beoordelen/ZinTerug';
import { t } from '@/shared/i18n';
import { space } from '@/shared/theme';
import {
  AsyncView,
  Avatar,
  BEWIJSFOTO_TEKSTEN,
  Body,
  Button,
  Pictogramknop,
  Caption,
  Card,
  Field,
  Foto,
  Screen,
  Subheading,
  knoppenrij,
} from '@/shared/ui';
import { useVolgTaal } from '@/shared/i18n/react';

/**
 * Beoordelen — QS8-62 en QS8-63.
 *
 * ⚠️ Twee gelijkwaardige acties, en dat is een acceptatiecriterium en geen
 *    smaakkwestie. De PRD noemde de tweede "request changes"; dat woord maakt
 *    van een vraag een afwijzing. Zou "Goedkeuren" primair zijn en "Vertel me
 *    meer" een stille tekstlink, dan is doorvragen sociaal duurder dan
 *    doorklikken — en dan keurt iedereen alles goed en zegt de goedkeuring
 *    niets meer.
 *
 * ⚠️ Alles wat je nodig hebt om te oordelen staat er meteen bij: het weekdoel,
 *    de vloer en het plafond, wat er gehaald is en de notitie. Beoordelen mag
 *    geen tweede scherm en geen wachttijd kosten, anders zakt de
 *    goedkeuringssnelheid — en dat is de succesmetriek uit de PRD (≥80% binnen
 *    48 uur).
 *
 * ⚠️ Deze lijst bevat uitsluitend afgeronde weken. Er komt nooit iemand in voor
 *    wat hij níét gedaan heeft (domeinregel 7).
 */
export default function Beoordelen() {
  useVolgTaal();
  const { userId } = useSession();

  const [wachtrij, setWachtrij] = useState<Wachtrij | null>(null);
  const zinTerugMag = useZinTerugMag(wachtrij?.rijen);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [ronde, setRonde] = useState(0);
  /**
   * De cursors van de pagina's die je gezien hebt — 0125.
   *
   * ⚠️ **Een stapel en geen paginanummer, want een cursor is vooruit-alleen.**
   *    `null` op plek 0 is de eerste pagina; elke keer dat je verder bladert
   *    komt de cursor van de láátste rij erbij. "Vorige" pakt er een af. Dat is
   *    de prijs van keyset-paginering, en hij is klein: de stapel is precies zo
   *    lang als het aantal keren dat je hebt doorgeklikt.
   *
   * ⚠️ **Herladen na een oordeel haalt dezelfde pagina opnieuw op, en dat is nu
   *    stabiel.** Met `offset` schoof de lijst onder de plek door zodra je
   *    goedkeurde — precies de knop van dit scherm. Een cursor is een waarde: de
   *    rij waar hij naar wijst mag verdwijnen zonder dat er iets overslaat.
   */
  const [cursors, setCursors] = useState<readonly (Cursor | null)[]>([null]);
  const pagina = cursors.length - 1;
  const [aanHetTypen, setAanHetTypen] = useState(false);
  const [verouderd, setVerouderd] = useState(false);
  /**
   * ⚠️ Een lijst en niet één regel. Het scherm moedigt aan om drie buddy's
   *    achter elkaar te beoordelen, en met één plek werd de strook van de eerste
   *    stilzwijgend vervangen door die van de tweede — terwijl het venster van
   *    vijftien minuten op de server gewoon doorliep. Je kon dus niets meer
   *    terugdraaien wat je nog wél mocht terugdraaien, zonder dat iets dat zei.
   */
  const [terug, setTerug] = useState<readonly { id: string; naam: string; meteen: boolean }[]>([]);

  useEffect(() => {
    let levend = true;

    fetchBeoordelingen({ na: cursors[pagina] ?? null })
      .then((uitkomst) => {
        if (!levend) return;
        setWachtrij(uitkomst);
        setVerouderd(false);
        setError(null);
      })
      .catch((f: unknown) => {
        if (levend) setError(f);
      })
      .finally(() => {
        if (levend) setLoading(false);
      });

    return () => {
      levend = false;
    };
  }, [ronde, cursors, pagina]);

  const herlaad = useCallback(() => setRonde((n) => n + 1), []);

  /**
   * ⚠️ Realtime en geen polling: het acceptatiecriterium is twee seconden. Maar
   *    níét herladen terwijl iemand een vraag zit te typen — dan verdwijnt zijn
   *    half getypte zin met de kaart mee, zonder een woord uitleg, en denkt hij
   *    dat hij iets kapot heeft gemaakt.
   *
   *    In plaats daarvan komt er een regel te staan dat er iets veranderd is,
   *    met een knop. Verversen is dan zijn keuze.
   *
   * ⚠️ De opzegfunctie moet echt aangeroepen worden: een abonnement dat blijft
   *    hangen, telt door op een gratis tier.
   */
  useEffect(() => {
    const stop = volgBeoordelingen(userId, () => {
      if (aanHetTypen) setVerouderd(true);
      else herlaad();
    });
    return stop;
  }, [userId, herlaad, aanHetTypen]);

  return (
    <Screen title={t('beoordeling.titel')} terug={{ naar: '/' }}>
      <AsyncView
        loading={loading}
        error={error}
        data={wachtrij ?? undefined}
        isEmpty={(w) => w.rijen.length === 0}
        onRetry={herlaad}
        empty={{
          symbool: 'beoordelen', title: t('beoordeling.leeg_titel'),
          body: t('beoordeling.leeg_tekst'),
        }}
      >
        {(w) => (
          <View style={styles.lijst}>
            {/*
              ⚠️ Niet stilzwijgend herladen terwijl er getypt wordt. Deze regel
                 is de vervanging: er is iets veranderd, en verversen is jouw
                 keuze in plaats van iets dat je zin opeet.
            */}
            {verouderd ? (
              <Card nested>
                <Body muted>{t('beoordelen.verouderd')}</Body>
                <Pictogramknop glyph="refresh" accessibilityLabel={t('beoordelen.verversen')} onPress={herlaad} />
              </Card>
            ) : null}

            {terug.map((item) => (
              <Terugdraaien
                key={item.id}
                approvalId={item.id}
                naam={item.naam}
                meteen={item.meteen}
                onWeg={() => setTerug((r) => r.filter((x) => x.id !== item.id))}
                onTeruggedraaid={() => {
                  setTerug((r) => r.filter((x) => x.id !== item.id));
                  herlaad();
                }}
              />
            ))}

            {w.rijen.map((item) => (
              <BeoordeelKaart
                key={item.completion_id}
                item={item}
                approverId={userId ?? null}
                zinTerug={zinTerugMag?.has(item.group_id) === true}
                onKlaar={(approvalId, status) => {
                  if (status === 'approved') {
                    // QS8-1065: "ziet het meteen" alleen als met jou de drempel gehaald is.
                    const meteen = item.approvals_done + 1 >= item.approvals_required;
                    setTerug((r) => [...r, { id: approvalId, naam: item.owner_name, meteen }]);
                  }
                  herlaad();
                }}
                onTypen={setAanHetTypen}
              />
            ))}

            {w.meer || pagina > 0 ? (
              <View style={styles.acties}>
                {pagina > 0 ? (
                  <Button symbool="arrow-left" onPress={() => setCursors((c) => c.slice(0, -1))}>
                    {t('beoordelen.vorige')}
                  </Button>
                ) : null}
                {/*
                  ⚠️ Alleen doorbladeren als er een cursor ís. Een volle pagina
                     zónder bruikbare cursor kan niet bestaan zolang
                     `submitted_at` en `completion_id` gevuld zijn, maar de knop
                     hangt aan een waarde die de server stuurt — en een knop die
                     `null` als grens doorgeeft, laadt de eerste pagina opnieuw.
                */}
                {w.meer && w.cursor !== null ? (
                  // QS8-1061: een pijl naar rechts, het spiegelbeeld van "Vorige". Omlaag hoorde bij "Meer laden".
                  <Button symbool="arrow-right" onPress={() => setCursors((c) => [...c, w.cursor])}>
                    {t('beoordelen.meer_laden')}
                  </Button>
                ) : null}
              </View>
            ) : null}
          </View>
        )}
      </AsyncView>
      {/*
        ⚠️ Geen tweede terugknop onderaan (QS8-1069). De kop heeft er al een, naar Vandaag, en twee knoppen die hetzelfde
           doen laten de lezer zoeken naar het verschil.
      */}
    </Screen>
  );
}

/**
 * De strook waarmee je een goedkeuring terugdraait — Q-TODO A19.
 *
 * ⚠️ Gekozen boven een bevestigingsstap vóór het boeken. Twee gelijkwaardige
 *    knoppen zonder tussenstap is een acceptatiecriterium van 6.1; een
 *    bevestiging kost die vlotheid bij élke goedkeuring, terwijl de vergissing
 *    zeldzaam is. Deze strook kost niets tot je hem nodig hebt.
 *
 * ⚠️ Verdwijnt niet vanzelf na een paar seconden. Een strook die wegtikt terwijl
 *    je nog leest wat er staat, is precies zo bruikbaar als geen strook — en dit
 *    is het enige pad terug.
 */
function Terugdraaien({
  approvalId,
  naam,
  meteen,
  onWeg,
  onTeruggedraaid,
}: {
  readonly approvalId: string;
  readonly naam: string;
  readonly meteen: boolean;
  readonly onWeg: () => void;
  readonly onTeruggedraaid: () => void;
}) {
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  async function draaiTerug() {
    setBezig(true);
    setFout(null);

    const uitkomst = await trekGoedkeuringIn(approvalId);
    setBezig(false);

    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      return;
    }

    onTeruggedraaid();
  }

  return (
    <Card nested>
      <Body>{meteen ? t('zin_terug.gezien', { naam }) : t('beoordelen.bevestigd', { naam })}</Body>
      {/*
        ⚠️ "Verkeerde buddy?" en niet "weet je het zeker?". De vergissing die dit
           opvangt is een dikke duim op een klein scherm, en die benoem je zonder
           iemand het gevoel te geven dat hij iets ergs gedaan heeft.
      */}
      <Caption>{t('beoordeling.terugdraai_venster', { minuten: INTREKVENSTER_MINUTEN })}</Caption>
      <View style={styles.acties}>
        <Button variant="secundair" busy={bezig} onPress={() => void draaiTerug()}>
          {t('beoordeling.terugdraaien')}
        </Button>
        <Button variant="stil" disabled={bezig} onPress={onWeg}>
          {t('beoordeling.klopt_zo')}
        </Button>
      </View>
      {fout === null ? null : <Caption danger>{fout}</Caption>}
    </Card>
  );
}

function BeoordeelKaart({
  item,
  approverId,
  zinTerug,
  onKlaar,
  onTypen,
}: {
  readonly item: TeBeoordelen;
  readonly approverId: string | null;
  /** Mag hier een zin terug? Niet in een groep die vindbaar is of was, en niet zolang dat niet bekend is (QS8-1065). */
  readonly zinTerug: boolean;
  readonly onKlaar: (approvalId: string, status: 'approved' | 'more_info') => void;
  readonly onTypen: (bezig: boolean) => void;
}) {
  const [vraagt, setVraagt] = useState(false);
  const [vraag, setVraag] = useState('');
  const [zin, setZin] = useState('');
  const [bezig, setBezig] = useState<'goed' | 'meer' | null>(null);
  const [fout, setFout] = useState<string | null>(null);

  // ⚠️ Een getypte zin telt ook als typen: anders neemt een realtime verversing hem mee.
  function zetVraagt(aan: boolean) {
    setVraagt(aan);
    onTypen(aan || zin !== '');
  }

  function zetZin(nieuw: string) {
    setZin(nieuw);
    onTypen(nieuw !== '');
  }

  async function verstuur(status: 'approved' | 'more_info') {
    // ⚠️ Zonder sessie helemaal niet versturen. Een lege `approverId` liep de
    //    server in en kwam terug als een weigering van RLS, waarna het scherm
    //    zei dat je misschien geen lid meer was van de groep. Dat is een
    //    beschuldiging voor iets dat gewoon een sessie is die nog laadt.
    if (approverId === null || approverId === '') {
      setFout(t('beoordelen.sessie_laadt'));
      return;
    }

    setBezig(status === 'approved' ? 'goed' : 'meer');
    setFout(null);

    const uitkomst = await beoordeel(item.completion_id, item.group_id, approverId, {
      status,
      comment: status === 'more_info' ? vraag : zinTerug ? zin : '',
    });

    setBezig(null);

    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      return;
    }

    onTypen(false);
    onKlaar(uitkomst.waarde, status);
  }

  const gehaald = item.achieved_level === 'ceiling' ? item.ceiling_text : item.floor_text;

  return (
    <Card>
      <View style={styles.kop}>
        <Avatar name={item.owner_name} url={item.owner_avatar} />
        <View style={styles.kopTekst}>
          <Subheading>{item.owner_name}</Subheading>
          <Caption>{item.goal_title}</Caption>
        </View>
      </View>

      <Body>{item.weekly_title}</Body>

      {/*
        ⚠️ "Week afgerond" voor allebei, en dat is geen slordigheid maar
           domeinregel 8. Hier stond "Volle week gehaald" tegenover "De vloer
           gehaald", en het woord "volle" doet dan al het werk: dan is die van
           jou dus niet vol. Dat is een oordeel over iemands slechtste week,
           zichtbaar voor een ander.

           Vloer gehaald betekent dat de week telt: de reeks loopt door en de
           goedkeuring verloopt identiek. Alleen de punten verschillen, en die
           zijn privé. Wát er gehaald is staat er wel bij — de beoordelaar moet
           weten waar hij ja tegen zegt — maar zonder waardeoordeel ervoor.
      */}
      <Caption muted={false}>
        {gehaald === null
          ? t('beoordelen.week_afgerond')
          : t('beoordelen.week_afgerond_met', { gehaald })}
      </Caption>

      {item.note === null ? null : (
        <Card nested>
          <Body muted>&ldquo;{item.note}&rdquo;</Body>
        </Card>
      )}

      {/*
        Het bewijs waar deze beoordeling over gaat — QS8-391.

        ⚠️ **Zonder dit was de keten af en nergens verbonden.** Er is een bucket,
           een policy, een kolom, een grant en een uploadknop, en niemand die
           ernaar kijkt. Onwrikbare regel 18 vraag 5: de variant zonder kapot
           onderdeel, en dus de variant die geen enkele test vindt.

        ⚠️ `attachment_url` is hier al een **ondertekende** URL —
           `fetchBeoordelingen()` tekent één ronde voor de hele pagina. Wat niet
           getekend kon worden is `null`, en dan toont `Foto` een zin in plaats
           van een gebroken beeld; de rest van de wachtrij blijft staan.
      */}
      {item.attachment_url === null ? null : (
        <Foto url={item.attachment_url} {...BEWIJSFOTO_TEKSTEN} />
      )}

      {/*
        ⚠️ **Alleen bij een drempel boven één** — QS8-65. In een groep die op
           "één buddy" staat is "0 van de 1" ruis: jouw bevestiging is de week,
           en dat wist je al.

           Staat er wél een meerderheid of een quorum, dan is dit het enige dat
           vertelt waarom het weekdoel na jouw bevestiging nog niet groen wordt.
           Zonder deze regel lijkt bevestigen kapot, en dat is de vorm uit
           onwrikbare regel 18 vraag 5: de keten is compleet en er is geen scherm
           waarlangs een mens het kan zien.

           ⚠️ Géén namen. Wie er al bevestigd heeft is niet van de groep — dat is
           dezelfde grens als bij De Ketting, die aantallen toont en geen namen.
      */}
      {item.approvals_required > 1 ? (
        <Caption>
          {t('goedkeuringsregel.stand', {
            gedaan: item.approvals_done,
            nodig: item.approvals_required,
          })}
        </Caption>
      ) : null}

      {vraagt ? (
        <>
          <Field
            label={t('beoordeling.vraag_titel')}
            hint={t('beoordeling.vraag_uitleg')}
            value={vraag}
            onChangeText={setVraag}
            multiline
            maxLength={1000}
            placeholder={t('beoordeling.vraag_hint')}
            knoppen={
              <>
                <Button symbool="send"
                  variant="primair"
                  busy={bezig === 'meer'}
                  onPress={() => void verstuur('more_info')}
                >
                  {t('beoordeling.vraag_versturen')}
                </Button>
                <Button variant="stil" onPress={() => zetVraagt(false)}>
                  {t('beoordeling.toch_niet')}
                </Button>
              </>
            }
          />
        </>
      ) : (
        /*
          ⚠️ Allebei `secundair`. Geen primair/secundair-verhouding, want die
             maakt van de ene knop het goede antwoord en van de andere een
             uitzondering.
        */
        <>
          {zinTerug ? <ZinTerug waarde={zin} onWijzig={zetZin} /> : null}
          <View style={styles.acties}>
            <Button variant="secundair" busy={bezig === 'goed'} onPress={() => void verstuur('approved')}>
              {t('beoordeling.goedkeuren')}
            </Button>
            {/* Niet aanklikbaar terwijl de goedkeuring onderweg is: anders klapt
                het formulier open bovenop een verzoek dat al loopt. */}
            <Button variant="secundair" disabled={bezig !== null} onPress={() => zetVraagt(true)}>
              {t('beoordeling.vertel_meer')}
            </Button>
          </View>
        </>
      )}

      {fout === null ? null : <Caption danger>{fout}</Caption>}
    </Card>
  );
}

const styles = StyleSheet.create({
  lijst: { gap: space.blokGap },
  kop: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  kopTekst: { flex: 1, gap: 2 },
  // De regel van elk knoppenblok (QS8-1024): zie `Knoppenrij`.
  acties: knoppenrij,
});
