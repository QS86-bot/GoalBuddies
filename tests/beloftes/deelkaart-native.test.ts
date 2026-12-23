/**
 * QS8-953: op de telefoon gaat precies de kaart van het scherm als PNG naar het deelvenster, en een mislukking is
 * nooit een stil succes. De native modules zijn hier nagebootst: op een toestel is dit niet gemeten.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const isAvailableAsync = vi.fn<() => Promise<boolean>>();
const shareAsync = vi.fn<(uri: string, opties: unknown) => Promise<void>>();
const captureRef = vi.fn<(ref: unknown, opties: unknown) => Promise<string>>();

vi.mock('expo-sharing', () => ({ isAvailableAsync, shareAsync }));
const releaseCapture = vi.fn<(uri: string) => void>();

vi.mock('react-native-view-shot', () => ({ captureRef, releaseCapture }));

const { deelKaart } = await import('../../src/schermen/groepbeheer/deelkaart-delen.native');

const kaart = { current: null };

describe('deelKaart op de telefoon', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    isAvailableAsync.mockResolvedValue(true);
    captureRef.mockResolvedValue('file:///tmp/kaart.png');
    shareAsync.mockResolvedValue(undefined);
  });

  it('legt de meegegeven kaart vast als PNG-bestand en deelt precies dat bestand', async () => {
    expect(await deelKaart(kaart)).toBe('gedeeld');
    expect(captureRef).toHaveBeenCalledWith(kaart, { format: 'png', result: 'tmpfile' });
    expect(shareAsync).toHaveBeenCalledWith('file:///tmp/kaart.png', { mimeType: 'image/png', UTI: 'public.png' });
  });

  it('ruimt het vorige bestand pas bij de volgende deelactie op', async () => {
    captureRef.mockResolvedValueOnce('file:///tmp/een.png').mockResolvedValueOnce('file:///tmp/twee.png');
    await deelKaart(kaart);
    releaseCapture.mockClear();
    await deelKaart(kaart);
    expect(releaseCapture.mock.calls).toEqual([['file:///tmp/een.png']]);
  });

  it('legt niets vast als het toestel niet kan delen', async () => {
    isAvailableAsync.mockResolvedValue(false);
    expect(await deelKaart(kaart)).toBe('mislukt');
    expect(captureRef).not.toHaveBeenCalled();
  });

  it('deelt niets als vastleggen mislukt', async () => {
    captureRef.mockRejectedValue(new Error('geen view'));
    expect(await deelKaart(kaart)).toBe('mislukt');
    expect(shareAsync).not.toHaveBeenCalled();
  });

  it('meldt een weigering van het deelvenster als mislukt', async () => {
    shareAsync.mockRejectedValue(new Error('bezig'));
    expect(await deelKaart(kaart)).toBe('mislukt');
  });
});
