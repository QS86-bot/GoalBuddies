import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { useSession } from '@/modules/auth';
import {
  huddledagLabel,
  isHuddledagVandaag,
  type Lijstgroep,
} from '@/modules/buddies';
import { useTeBeoordelen } from '@/modules/completions';
import { GroepUitlegKaart, laadGroepenlijst, type Groepsectie } from '@/schermen/groep';
import { KaartSignalen, signaallabels } from '@/schermen/groep/KaartSignalen';
import { useKaartsignalen, type Kaartsignaal } from '@/schermen/groep/useKaartsignalen';
import { AlleKlassementenKnop } from '@/schermen/klassementen';
import { MijnUitnodigingen } from '@/schermen/uitnodigen';
import { t } from '@/shared/i18n';
import { space } from '@/shared/theme';
import {
  AsyncView,
  Body,
  Button,
  Pictogramknop,
  Caption,
  Card,
  Paginakop,
  Screen,
  Sectiekop,
  Kaartkop,
  TeBeoordelenKaart,
  useAsync,
  Knoppenrij,
} from '@/shared/ui';
import { useVolgTaal } from '@/shared/i18n/react';

/**
 * Groep — de ingang naar je buddy-groepen.
 *
 * ⚠️ Het gevaarlijkste scherm van de app voor domeinregel 7. Alles achter dit
 *    tabblad is zichtbaar over iemand ánders. Bij elk ding dat erbij komt: kan
 *    hieruit iemands gemiste week worden afgeleid? Zo ja, dan is het fout, ook
 *    als het technisch werkt.
 *
 *    Er zijn precies twee routes waarlangs tegenslag dit tabblad mag bereiken, en
 *    beide lopen via de gebruiker zelf: vraag 2 van de weekafsluiting, en de knop
 *    "vraag je groep om hulp" van de Risico-radar.
 *
 * ⚠️ Deze lijst toont per groep de naam en de huddledag, en sinds QS8-1065 (K35 A,
 *    besluit Quinten 24-12, rij 101 van beslisdocument 002) als benoemde
 *    verruiming de gezichten van de leden, "Nieuw in de chat" en "Applaus voor
 *    jou". Alleen positief en alleen over wat je zelf nog niet zag. Nog altijd geen
 *    ledenaantal met een "3 van 5"-gevoel erbij en niets over een stille groep of
 *    wie nog niet bezig is: dat is een uitspraak over die paar mensen.
 */
export default function GroepTab() {
  useVolgTaal();
  const router = useRouter();
  const { userId } = useSession();
  const teBeoordelen = useTeBeoordelen(userId);

  const { data, loading, error, herlaad } = useAsync(() => laadGroepenlijst(), []);
  const groepen = data?.groepen;
  const signalen = useKaartsignalen(groepen?.map((g) => g.id) ?? []);

  return (
    <Screen title={t('groepen.titel')} kop={<Paginakop titel={t('groepen.titel')} acties={<Kopacties toonAanmaken={groepen?.length !== 0} toonKlassementen={(groepen?.length ?? 0) > 0} />} />}>
      {/* Eenmalig (QS8-1063). Tijdens laden en na een mislukte eerste beurt is `groepen` er niet, dus dan staat hij er niet. */}
      {groepen?.length === 0 ? <GroepUitlegKaart /> : null}

      {/*
        ⚠️ Sinds QS8-148 staat deze kaart óók op het hoofdscherm, uit één
           component met één hook. Twee kopieën zouden na de eerste wijziging
           uiteenlopen — de fout van 0032/0034 in schermvorm.
      */}
      <TeBeoordelenKaart stand={teBeoordelen} onOpen={() => router.push('/beoordelen')} />
      <MijnUitnodigingen onAangenomen={herlaad} />

      <AsyncView
        loading={loading}
        error={error}
        data={data ?? undefined}
        isEmpty={(d) => d.groepen.length === 0}
        onRetry={herlaad}
        empty={{
          symbool: 'mensen', title: t('groepen.leeg_titel'),
          body: t('groepen.leeg_tekst'),
          // QS8-705: de lege staat draagt zelf de stap die erbij hoort. Zonder
          // deze knop stond "groep maken" onderaan, onder een lege vlakte.
          action: { symbool: 'plus', label: t('groepen.aanmaken'), onPress: () => router.push('/groep/nieuw') },
          // K05 (QS8-1068): de tweede weg naar binnen als stille knop, in de lege staat zelf.
          stilleActie: { label: t('groepen.heb_link'), onPress: () => router.push('/groep/deelnemen') },
        }}
      >
        {(lijst) => (
          <>
            {lijst.secties === null ? (
            <Kaarten groepen={lijst.groepen} signalen={signalen} />
          ) : (
            <View style={styles.secties}>
              {lijst.secties.map((sectie) => (
                <Sectie key={sectie.sleutel} sectie={sectie} signalen={signalen} />
              ))}
            </View>
            )}
          </>
        )}
      </AsyncView>

      <Groepsacties metCode={groepen?.length !== 0} />
    </Screen>
  );
}

/** Zonder teamgroep: precies de lijst van vóór QS8-775, zonder koppen. */
type Signalen = ReadonlyMap<string, Kaartsignaal>;

function Kaarten({ groepen, signalen }: { readonly groepen: readonly Lijstgroep[]; readonly signalen: Signalen }) {
  const router = useRouter();
  return (
    <View style={styles.lijst}>
      {groepen.map((groep) => (
        <GroepKaart
          key={groep.id}
          groep={groep}
          signaal={signalen.get(groep.id)}
          onOpen={() => router.push(`/groep/${groep.id}`)}
        />
      ))}
    </View>
  );
}

/**
 * Eén sectie van variant A: een kop en daaronder de kaarten, ongewijzigd (besluit 22-11: geen teambalk, geen tag, geen
 * beheerkaart). De kop noemt alleen de naam van je eigen organisatie; er komt niets over een ander lid bij.
 */
function Sectie({ sectie, signalen }: { readonly sectie: Groepsectie; readonly signalen: Signalen }) {
  const kop =
    sectie.soort === 'prive'
      ? t('groepen.sectie_prive')
      : sectie.organisatienaam === null
        ? t('groepen.sectie_werk')
        : t('groepen.sectie_werk_naam', { naam: sectie.organisatienaam });
  return (
    <View style={styles.lijst}>
      <Sectiekop>{kop}</Sectiekop>
      <Kaarten groepen={sectie.groepen} signalen={signalen} />
    </View>
  );
}

/**
 * De symboolknoppen naast de paginatitel — QS8-1000.
 *
 * ⚠️ **"Nieuwe groep" is de gevulde hoofdknop van dit scherm** (QS8-1081, besluit Quinten 24-12-2026; K02 één per
 *    scherm, K54 met "plus"). Hij was hier al als plus-symbool en is dezelfde actie gebleven, nu gevuld en met tekst.
 *    Hij is weg alleen als de lijst geladen is en leeg: dan draagt de lege staat de gevulde knop "Groep aanmaken"
 *    (K05), en twee gevulde knoppen op één scherm is wat K02 verbiedt. Tijdens laden en bij een fout blijft hij staan. De klassementen staan er alleen als er een groep is; of er klassementen zijn bepaalt de
 *    database, niet dit scherm. Mensen zoeken (QS8-231) blijft de derde weg naar binnen.
 */
function Kopacties({ toonAanmaken, toonKlassementen }: { readonly toonAanmaken: boolean; readonly toonKlassementen: boolean }) {
  const router = useRouter();
  return (
    <Knoppenrij>
      {toonKlassementen ? <AlleKlassementenKnop /> : null}
      <Pictogramknop glyph="magnify" accessibilityLabel={t('groepen.mensen_zoeken')} onPress={() => router.push('/mensen/zoek')} />
      {toonAanmaken ? (
        <Button variant="primair" symbool="plus" onPress={() => router.push('/groep/nieuw')}>
          {t('groepen.nieuw')}
        </Button>
      ) : null}
    </Knoppenrij>
  );
}

/**
 * De knoppen onder de lijst. Los van `GroepTab`, want dat scherm zat op de
 * grens van regel 15 en QS8-705 voegde er regels aan toe.
 */
/** `metCode`: onwaar bij een lege lijst, want dan draagt de lege staat die knop al (K05). */
function Groepsacties({ metCode }: { readonly metCode: boolean }) {
  const router = useRouter();

  return (
    <Knoppenrij>
      {metCode ? (
        <Button variant="secundair" onPress={() => router.push('/groep/deelnemen')}>
          {t('groepen.heb_code')}
        </Button>
      ) : null}
      <Button variant="stil" onPress={() => router.push('/groep/ontdek')}>
        {t('groepen.ontdekken')}
      </Button>
    </Knoppenrij>
  );
}

// ⚠️ `Lijstgroep` en niet `Groep`: dit is precies wat `fetchMijnGroepen()`
//    oplevert (QS8-387). Vroeg deze kaart om een volledige rij, dan zou hij
//    kolommen kunnen lezen die de query niet ophaalt — en dat was tot 09-09-2026
//    een `undefined` waar het type een `string` beloofde.
function GroepKaart({
  groep,
  signaal,
  onOpen,
}: {
  readonly groep: Lijstgroep;
  readonly signaal: Kaartsignaal | undefined;
  readonly onOpen: () => void;
}) {
  return (
    <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={[groep.name, ...signaallabels(signaal)].join(', ')}>
      <Card>
        <Kaartkop symbool="groep">{groep.name}</Kaartkop>

        {/*
          ⚠️ "Slaapt" is een eigenschap van de groep en niet van een lid. Het
             beschuldigt niemand en het is de enige manier om uit te leggen waarom
             de herinneringen gestopt zijn (5.9).
        */}
        {groep.status === 'sleeping' ? (
          <Body muted>{t('groepen.slaapt')}</Body>
        ) : null}

        {/*
          ⚠️ **Op de dag zelf staat er "vandaag" en geen dagnaam (QS8-199).** In
             een lijst met meer groepen is dit de plek waar het opvalt: de ene
             regel zegt "zondag" en de andere "vandaag". De vraag wordt gesteld
             aan de klok van de gróep — `isHuddledagVandaag()` — en niet met
             `getDay()` in de tijdzone van het toestel, want dat is een
             tijdberekening buiten `shared/time` (correctheidsregel 7).
        */}
        <Caption>
          {isHuddledagVandaag(groep)
            ? t('groepen.huddledag_vandaag')
            : t('groepen.huddledag', { dag: huddledagLabel(groep.huddle_day) })}
        </Caption>
        <KaartSignalen signaal={signaal} />
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  lijst: { gap: space.blokGap },
  secties: { gap: space.blokGap * 2 },
});

// ⚠️ QS8-705: een renderfout op dit tabblad is een foutstaat met herstelknop en
//    geen wit scherm. Zie `src/shared/ui/TabFout.tsx`.
export { TabFout as ErrorBoundary } from '@/shared/ui';
