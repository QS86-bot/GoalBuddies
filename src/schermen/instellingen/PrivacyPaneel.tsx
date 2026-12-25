import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { updateProfiel, type Profiel as ProfielRij } from '@/modules/auth';

import { deblokkeer, fetchBlokkades, type Blokkade } from '@/modules/buddies';
import { fetchBuddyBijdrage } from '@/modules/completions';

import { opmaaktaal, t } from '@/shared/i18n';
import { toonKlokDatum, type TimeZone } from '@/shared/time';

import { Blokfout, Body, Button, Caption, Card, Choice, useAsync, Sectie, Toelichting } from '@/shared/ui';

/**
 * Of je buiten je eigen groepen te vinden bent — QS8-476.
 *
 * ⚠️⚠️ **De tekst moet allebei de helften zeggen, en dat is criterium 2
 *    letterlijk.** Wát opengaat (je naam en je profielfoto, voor iedereen die is
 *    ingelogd) én wat dicht blijft (je doelen, je reeks, je punten, je groepen,
 *    je weken). Een schakelaar die alleen het eerste noemt, laat de gebruiker
 *    zelf raden wat hij weggeeft — en dat is precies waar domeinregel 7 voor
 *    bestaat.
 *
 * ⚠️ **Geen bevestigingsstap.** `zet_groepszichtbaarheid()` eist er een omdat
 *    dát besluit met terugwerkende kracht verandert wat er over ándere leden
 *    zichtbaar wordt. Dit gaat over jezelf, is omkeerbaar, en heeft geen
 *    consequentie — domeinregel 5 raakt het niet.
 *
 * ⚠️ **Geen optimistic update.** De stand komt uit het opgeslagen profiel en
 *    verandert pas als de database het bevestigt. Een scherm dat "aan" toont
 *    terwijl de opslag mislukte, liegt over wie jou kan vinden.
 */
export function VindbaarInstelling({
  profiel,
  userId,
  onOpgeslagen,
}: {
  readonly profiel: ProfielRij;
  readonly userId: string;
  readonly onOpgeslagen: (profiel: ProfielRij) => void;
}) {
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  async function zet(aan: boolean) {
    setBezig(true);
    setFout(null);

    const uitkomst = await updateProfiel(userId, { vindbaar: aan });

    if (uitkomst.ok) onOpgeslagen(uitkomst.profiel);
    else setFout(uitkomst.melding);

    setBezig(false);
  }

  return (
    <Card>
      <Sectie kop={t('vindbaar.titel')} hulp={t('vindbaar.uitleg')} hulpNormaal>

        <Choice
          label={t('vindbaar.label')}
          opties={[
            { waarde: 'aan', label: t('profiel.aan') },
            { waarde: 'uit', label: t('profiel.uit') },
          ]}
          waarde={profiel.vindbaar === true ? 'aan' : 'uit'}
          onKies={(v) => void zet(v === 'aan')}
          disabled={bezig}
        />

        <Caption>{t('vindbaar.wat_niet')}</Caption>
        <Caption>{t('vindbaar.terugdraaien')}</Caption>
        {fout === null ? null : <Caption danger>{fout}</Caption>}
      </Sectie>
    </Card>
  );
}

/**
 * Buddy-bijdrage — QS8-67.
 *
 * ⚠️ Los van je eigen doelvoortgang, en dat is een acceptatiecriterium. Het zijn
 *    punten in hetzelfde grootboek maar zonder `goal_id`, zodat ze niet
 *    meetellen in de reeks of het totaal van een doel waar ze niets mee te maken
 *    hebben. Score en voortgang zijn twee dingen (domeinregel 10) en dit is nog
 *    een derde.
 *
 * ⚠️ Alleen van jezelf. `points_ledger` laat uitsluitend je eigen rijen door, dus
 *    dit getal kan niet per ongeluk dat van een ander zijn.
 */
export function BuddyBijdrage({ userId }: { readonly userId: string }) {
  const [aantal, setAantal] = useState<number | null>(null);
  const [mislukt, setMislukt] = useState(false);

  useEffect(() => {
    let levend = true;

    fetchBuddyBijdrage(userId)
      .then((n) => {
        if (levend) setAantal(n);
      })
      // ⚠️ Een fout is geen nul. "Je hebt nog geen week beoordeeld" tegen iemand
      //    die er veertig deed, is precies de demotivatie waar deze teller tegen
      //    is bedoeld.
      .catch(() => {
        if (levend) setMislukt(true);
      });

    return () => {
      levend = false;
    };
  }, [userId]);

  return (
    <Card>
      <Sectie kop={t('profiel.bijdrage_titel')}>
        <Body>
          {mislukt
            ? t('profiel.bijdrage_mislukt')
            : aantal === null
              ? t('profiel.bijdrage_onbekend')
              : aantal === 0
                ? t('profiel.bijdrage_geen')
                : aantal === 1
                  ? t('profiel.bijdrage_een')
                  : t('profiel.bijdrage_meer', { n: aantal })}
        </Body>
        <Toelichting onderwerp={t('profiel.bijdrage_titel')} tekst={t('profiel.bijdrage_uitleg')} />
      </Sectie>
    </Card>
  );
}

/** Eén blokkade: de naam, of zonder naam de datum (QS8-1079), en de knop om op te heffen. */
function BlokkadeRij({
  blokkade,
  tz,
  bezig,
  onHef,
}: {
  readonly blokkade: Blokkade;
  readonly tz: TimeZone;
  readonly bezig: boolean;
  readonly onHef: () => void;
}) {
  return (
    <View>
      <Body>{blokkade.naam ?? t('melden.geblokkeerd_zonder_naam')}</Body>
      {blokkade.naam === null ? (
        <Caption>{t('melden.geblokkeerd_op', { datum: toonKlokDatum(blokkade.sinds, tz, opmaaktaal()) })}</Caption>
      ) : null}
      <Button variant="stil" busy={bezig} onPress={onHef}>
        {t('melden.deblokkeer_knop')}
      </Button>
    </View>
  );
}

/**
 * Wie jij geblokkeerd hebt — QS8-232.
 *
 * ⚠️ **Zonder dit blok is blokkeren een handeling zonder weg terug**, en dan is
 *    het geen instelling maar een straf. De knop staat in de groep, de lijst
 *    staat hier: dit is de enige plek die niet aan één groep hangt, en een
 *    blokkade hangt dat ook niet.
 *
 * ⚠️ **De kaart verdwijnt als je niemand geblokkeerd hebt.** Een lege lijst
 *    "Geblokkeerd" op ieders profiel suggereert dat dit een normaal onderdeel van
 *    de app is waar je iets mee moet.
 *
 * ⚠️ De namen komen uit `mijn_blokkades()` en niet uit een join op `profiles`:
 *    die laat `display_name` alleen door voor wie een groep met je deelt, en een
 *    geblokkeerde deelt er meestal geen meer. Zie de module.
 *
 * ⚠️ **Zonder naam staat er "Iemand die je blokkeerde" met de datum** (QS8-1079, besluit Quinten): de naam
 *    komt alleen mee van wie vindbaar is of een groep met je deelt. De datum is de enige manier om zo'n rij
 *    thuis te brengen, en is in jouw tijdzone.
 */
export function Blokkades({ tz }: { readonly tz: TimeZone }) {
  const { data, loading, error, herlaad } = useAsync(() => fetchBlokkades(), []);
  const [bezig, setBezig] = useState<string | null>(null);
  const [fout, setFout] = useState<string | null>(null);

  async function hef(userId: string) {
    setBezig(userId);
    setFout(null);

    const uitkomst = await deblokkeer(userId);
    setBezig(null);

    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      return;
    }

    herlaad();
  }

  // ⚠️ Sinds QS8-754 staat dit in het onderdeel Privacy en groepen, en dat belooft "wie je geblokkeerd hebt":
  //    wegblijven bij een storing laat de gebruiker denken dat de deblokkeerknop weg is. Dus een foutstaat met
  //    opnieuw proberen, en een lege staat die zegt dat er niemand is.
  if (loading) return null;

  if (error !== null) {
    return (
      <Card>
        <Sectie kop={t('melden.geblokkeerd_titel')}>
          <Blokfout kop={t('melden.geblokkeerd_fout')} onOpnieuw={herlaad} />
        </Sectie>
      </Card>
    );
  }

  return (
    <Card>
      <Sectie kop={t('melden.geblokkeerd_titel')}>
        {data === undefined || data.length === 0 ? (
          <Body muted>{t('melden.geblokkeerd_leeg')}</Body>
        ) : null}

        {(data ?? []).map((blokkade) => (
          <BlokkadeRij
            key={blokkade.userId}
            blokkade={blokkade}
            tz={tz}
            bezig={bezig === blokkade.userId}
            onHef={() => void hef(blokkade.userId)}
          />
        ))}

        {fout === null ? null : <Caption danger>{fout}</Caption>}
      </Sectie>
    </Card>
  );
}
