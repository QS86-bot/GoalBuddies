import { useState } from 'react';
import { View } from 'react-native';

import { fetchAfgevinktOp, fetchAfvinkingenPerWeekdoel, vinkDagAf } from '@/modules/completions';
import type { Weekdoel } from '@/modules/goals';
import { opmaaktaal, t } from '@/shared/i18n';
import { nachtuilVenster, now, toonDatumLang } from '@/shared/time';
import { Body, Button, Caption, Card, Sectie, useAsync, useNachtuilWeg } from '@/shared/ui';

import { nachtuilVraag, type NachtuilVraag } from './nachtuil-vorm';
import { styles } from './stijlen';
import type { useVandaag } from './useVandaag';

type Gegevens = ReturnType<typeof useVandaag>;

/**
 * De nachtuilvraag op Vandaag — QS8-930, functie 1 van QS8-923, variant (c).
 *
 * Open je de app vóór 08:00 en heb je gisteren nog niets afgevinkt, dan vraagt
 * deze kaart of je gisteren nog iets gedaan hebt. Net na het weekeinde vraagt hij
 * hetzelfde voor de vorige week.
 *
 * ⚠️ **Hij vinkt af en verder niets.** De knop roept `vinkDagAf()` aan, dezelfde
 *    route als de dagknop op de weekdoelkaart; de trigger in 0140 toetst dat de
 *    datum in de week van het weekdoel valt. Er boekt hier geen punt en er gaat
 *    geen voltooiing de deur uit: punten komen pas bij afronden en goedkeuren.
 *
 * ⚠️ **Privé.** Alleen de eigenaar ziet deze kaart, er komt geen bericht en geen
 *    melding bij, en `day_checkins` heeft geen groepstak (rij 27 en 69 in
 *    `docs/decisions/002-domeinregel7-oppervlakken.md`).
 *
 * ⚠️ **Stil bij laden, fout en leeg.** Het is een aanvulling op het scherm en geen
 *    stand van je week; een kaart die "laden" zegt over een vraag die misschien
 *    niet komt, is ruis.
 */
export function NachtuilKaart({ v }: { readonly v: Gegevens }) {
  const n = useNachtuil(v);
  if (n.vraag === null) return null;
  return <NachtuilWeergave n={n} vraag={n.vraag} />;
}

/** Wat de weergave nodig heeft. Los van de hook, zodat een harnas hem kan tonen. */
export interface NachtuilStand {
  readonly geopend: boolean;
  readonly bezig: string | null;
  readonly melding: string | null;
  readonly afgevinkt: ReadonlySet<string>;
  readonly afvinken: (id: string) => void;
  readonly verberg: () => void;
}

/** De kaart zelf, zonder gegevens ophalen. */
export function NachtuilWeergave({ n, vraag }: { readonly n: NachtuilStand; readonly vraag: NachtuilVraag }) {
  return (
    <Card>
      <Sectie
        kop={vraag.soort === 'gisteren' ? t('nachtuil.vraag_gisteren') : t('nachtuil.vraag_vorige_week')}
        toelichting={t('nachtuil.toelichting', { datum: toonDatumLang(vraag.gisteren, opmaaktaal()) })}
      >
        <Afvinkrijen n={n} vraag={vraag} />
        <AfrondVerwijzing doelen={vraag.afTeRonden} />
        {n.melding === null ? null : <Caption>{n.melding}</Caption>}
        <Button variant="stil" block onPress={n.verberg}>
          {n.geopend ? t('nachtuil.klaar') : t('nachtuil.nee')}
        </Button>
      </Sectie>
    </Card>
  );
}

function Afvinkrijen({ n, vraag }: { readonly n: NachtuilStand; readonly vraag: NachtuilVraag }) {
  if (vraag.afvinkbaar.length === 0) return null;
  return (
    <View style={styles.lijst}>
      {vraag.afvinkbaar.map((w) => (
        <View key={w.id}>
          <Body>{w.title}</Body>
          {n.afgevinkt.has(w.id) ? (
            <Caption>{t('nachtuil.afgevinkt')}</Caption>
          ) : (
            <Button symbool="check"
              variant="primair"
              block
              busy={n.bezig === w.id}
              onPress={() => n.afvinken(w.id)}
              accessibilityLabel={t('nachtuil.ja_afvinken_label', { doel: w.title })}
            >
              {t('nachtuil.ja_afvinken')}
            </Button>
          )}
        </View>
      ))}
    </View>
  );
}

function AfrondVerwijzing({ doelen }: { readonly doelen: readonly Weekdoel[] }) {
  if (doelen.length === 0) return null;
  return (
    <View style={styles.lijst}>
      <Body muted>{t('nachtuil.afronden')}</Body>
      {doelen.map((w) => (
        <Body key={w.id}>{w.title}</Body>
      ))}
    </View>
  );
}

/** De gegevens van de kaart: het venster, wat er gisteren al staat, en de knoppen. */
function useNachtuil(v: Gegevens) {
  const venster = v.klok ? nachtuilVenster(v.klok, now()) : null;
  const gisteren = venster?.gisteren ?? null;
  const [ronde, setRonde] = useState(0);
  const [geopend, setGeopend] = useState(false);
  const [bezig, setBezig] = useState<string | null>(null);
  const [melding, setMelding] = useState<string | null>(null);
  const weg = useNachtuilWeg(v.userId ?? null, gisteren);

  const op = useAsync(gisteren === null ? null : () => fetchAfgevinktOp(gisteren), [gisteren, ronde]);
  const dagen = useAsync(
    venster === null ? null : () => fetchAfvinkingenPerWeekdoel(venster.cyclusVanGisteren),
    [venster?.cyclusVanGisteren.startDate ?? null, ronde],
  );

  async function vinkAf(id: string) {
    if (gisteren === null) return;
    setBezig(id);
    const uit = await vinkDagAf(id, gisteren);
    setBezig(null);
    if (!uit.ok) return setMelding(uit.melding);
    setMelding(null);
    setGeopend(true);
    setRonde((r) => r + 1);
    v.herlaad();
  }

  const vraag = nachtuilVraag({
    venster,
    weekdoelen: v.weekdoelen,
    afgevinktGisteren: op.data ?? null,
    dagenInDieWeek: dagen.data ?? null,
    weg: weg.weg,
    geladen: weg.geladen && !v.loading,
    geopend,
  });

  return { vraag, geopend, bezig, melding, afgevinkt: op.data ?? new Set<string>(), afvinken: (id: string) => void vinkAf(id), verberg: weg.verberg };
}
