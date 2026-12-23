import { maakTaak, zetDetails, zetOmschrijving } from '@/modules/todos';
import { t } from '@/shared/i18n';
import type { TodoVoorstel } from '@/shared/todovoorstel';

/** Een voorstel op het scherm. `gekozen` begint altijd op `false`: er komt niets op de lijst zonder een keuze. */
export interface Voorstelregel extends Omit<TodoVoorstel, 'datum'> {
  readonly id: number;
  readonly gekozen: boolean;
  /** `YYYY-MM-DD`, of leeg. Zo wil `DatumKeuze` hem. */
  readonly datum: string;
}

export function alsRegels(voorstellen: readonly TodoVoorstel[]): readonly Voorstelregel[] {
  return voorstellen.map((v, id) => ({ ...v, id, gekozen: false, datum: v.datum ?? '' }));
}

export interface Toevoeguitkomst {
  /** Wat nog op het scherm hoort te staan: de gekozen regels die niet gelukt zijn, en alles wat erna kwam. */
  readonly over: readonly Voorstelregel[];
  readonly toegevoegd: number;
  readonly melding: string | null;
}

/**
 * Zet de gekozen voorstellen op de lijst — QS8-902.
 *
 * ⚠️ **Eén voor één.** `maakTaak()` leest de laatste plek en schrijft daarna; tegelijk krijgen ze allemaal dezelfde plek.
 *
 * ⚠️ **Wat op de lijst staat, gaat van het scherm**, ook als de datum of de omschrijving daarna niet lukte. Anders maakt
 *    een tweede tik dezelfde taak nog een keer. De melding noemt dan welke het is.
 *
 * ⚠️ Mislukt een taak, dan stopt het daar: de volgende loopt bijna zeker tegen hetzelfde aan, zoals het dagplafond.
 */
export async function voegVoorstellenToe(
  userId: string,
  regels: readonly Voorstelregel[],
): Promise<Toevoeguitkomst> {
  let over = regels;
  let toegevoegd = 0;
  let melding: string | null = null;

  for (const regel of regels.filter((r) => r.gekozen)) {
    const taak = await maakTaak(userId, { body: regel.titel });
    if (!taak.ok) return { over, toegevoegd, melding: taak.melding };

    over = over.filter((r) => r.id !== regel.id);
    toegevoegd += 1;
    if (!(await bewaarVelden(userId, taak.waarde.id, regel))) {
      melding = t('todovoorstel.half_bewaard', { titel: regel.titel });
    }
  }
  return { over, toegevoegd, melding };
}

async function bewaarVelden(userId: string, taakId: string, regel: Voorstelregel): Promise<boolean> {
  const datum = regel.datum === '' || (await zetDetails(userId, taakId, regel.datum)).ok;
  const tekst = regel.omschrijving?.trim() ?? '';
  const omschrijving = tekst === '' || (await zetOmschrijving(userId, taakId, tekst, null)).ok;
  return datum && omschrijving;
}
