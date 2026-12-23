/**
 * Eén aanroep naar Anthropic met een vast antwoordformaat — QS8-902.
 *
 * ⚠️ Met de hand geschreven, geen kopie uit `src/`.
 *
 * ⚠️ **`doelcoach` heeft vandaag zijn eigen versie** en gaat hier in een vervolgissue op over: twee andere takken
 *    verbouwen dat bestand nu (QS8-973, QS8-1004). Tot dan houdt `tests/beloftes/todo-voorstellen-edge.test.ts` model
 *    en prijs van de twee gelijk.
 *
 * ⚠️ **Een fout draagt een code en nooit de tekst van het antwoord.** Een foutmelding gaat naar `ai_jobs.error` en naar
 *    Sentry, en een stuk van het antwoord is een stuk van wat de gebruiker zei.
 */
const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_VERSION = '2023-06-01';

/** Lijstprijs in dollarcent per miljoen tokens. Meting en bron: `tests/beloftes/doelcoach-prijs.test.ts`. */
const PRIJS_PER_MTOK_CENT = {
  'claude-sonnet-5': { invoer: 200, uitvoer: 1000 },
};
export const MODEL: keyof typeof PRIJS_PER_MTOK_CENT = 'claude-sonnet-5';
const PRIJS = PRIJS_PER_MTOK_CENT[MODEL];

/** Zelfde plafond als `doelcoach`: het bedrag dat een job hooguit kan kosten hangt eraan. */
const MAX_TOKENS = 8000;
const TIMEOUT_MS = 30_000;

export interface Verbruik {
  readonly input_tokens: number;
  readonly output_tokens: number;
}

export function kostenInCent(verbruik: Verbruik): number {
  const cent = (verbruik.input_tokens * PRIJS.invoer + verbruik.output_tokens * PRIJS.uitvoer) / 1_000_000;
  return Math.round(cent * 10_000) / 10_000;
}

/** `verbruik` is gevuld als het antwoord al betaald was toen het misging. */
export class AntwoordFout extends Error {
  constructor(readonly code: string, readonly verbruik: Verbruik | null = null) {
    super(code);
    this.name = 'AntwoordFout';
  }
}

interface Ruw {
  readonly stop_reason?: string;
  readonly content?: readonly { readonly type: string; readonly text?: string }[];
  readonly usage?: { readonly input_tokens?: number; readonly output_tokens?: number };
}

export async function vraagClaude(
  apiKey: string,
  prompt: string,
  schema: unknown,
): Promise<{ antwoord: unknown; verbruik: Verbruik }> {
  const data = await haalOp(apiKey, prompt, schema);
  const verbruik = {
    input_tokens: data.usage?.input_tokens ?? 0,
    output_tokens: data.usage?.output_tokens ?? 0,
  };

  if (data.stop_reason === 'refusal') throw new AntwoordFout('geweigerd', verbruik);
  if (data.stop_reason === 'max_tokens') throw new AntwoordFout('afgekapt', verbruik);

  const tekst = data.content?.find((blok) => blok.type === 'text')?.text;
  if (!tekst) throw new AntwoordFout('leeg_antwoord', verbruik);
  try {
    return { antwoord: JSON.parse(tekst), verbruik };
  } catch {
    // ⚠️ De melding van `JSON.parse` citeert de tekst; die gaat dus niet mee.
    throw new AntwoordFout('onleesbaar_antwoord', verbruik);
  }
}

async function haalOp(apiKey: string, prompt: string, schema: unknown): Promise<Ruw> {
  let antwoord: Response;
  try {
    antwoord = await fetch(ANTHROPIC_URL, {
      method: 'POST',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': ANTHROPIC_VERSION,
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        output_config: { effort: 'low', format: { type: 'json_schema', schema } },
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    if (antwoord.ok) return (await antwoord.json()) as Ruw;
  } catch {
    // Geen antwoord of een afgebroken antwoord. De oorzaak zegt niets over de gebruiker en alles over het netwerk.
    throw new AntwoordFout('geen_antwoord');
  }
  throw new AntwoordFout(`anthropic_${antwoord.status}`);
}
