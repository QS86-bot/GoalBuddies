import { describe, expect, it, vi } from 'vitest';

import { maakInstallatiebron } from './installatiebron';

/** Een `beforeinstallprompt`-event zoals Chrome hem geeft: `prompt()` en `userChoice`. */
function aanbodEvent(uitkomst: 'accepted' | 'dismissed' = 'accepted') {
  const e = new Event('beforeinstallprompt', { cancelable: true });
  const prompt = vi.fn(() => Promise.resolve());
  Object.assign(e, { prompt, userChoice: Promise.resolve({ outcome: uitkomst }) });
  return { e, prompt };
}

describe('de installatiebron', () => {
  it('heeft geen aanbod zolang er geen beforeinstallprompt is geweest', () => {
    const bron = maakInstallatiebron(new EventTarget());
    bron.start();
    expect(bron.momentopname()).toEqual({ aanbod: false, geinstalleerd: false });
  });

  it('het aanbod verschijnt alleen bij het event, en preventDefault houdt Chrome zijn eigen balk af', () => {
    const doel = new EventTarget();
    const bron = maakInstallatiebron(doel);
    bron.start();
    const { e } = aanbodEvent();
    doel.dispatchEvent(e);
    expect(bron.momentopname().aanbod).toBe(true);
    expect(e.defaultPrevented).toBe(true);
  });

  it('luistert niet voor start() en niet meer na het stoppen', () => {
    const doel = new EventTarget();
    const bron = maakInstallatiebron(doel);
    doel.dispatchEvent(aanbodEvent().e);
    expect(bron.momentopname().aanbod).toBe(false);
    const stop = bron.start();
    stop();
    doel.dispatchEvent(aanbodEvent().e);
    expect(bron.momentopname().aanbod).toBe(false);
  });

  it('installeer() roept prompt() aan en verbruikt het aanbod', async () => {
    const doel = new EventTarget();
    const bron = maakInstallatiebron(doel);
    bron.start();
    const { e, prompt } = aanbodEvent('accepted');
    doel.dispatchEvent(e);
    expect(await bron.installeer()).toBe('geaccepteerd');
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(bron.momentopname()).toEqual({ aanbod: false, geinstalleerd: true });
    // Een tweede tik doet niets: het event is verbruikt.
    expect(await bron.installeer()).toBe('geen-aanbod');
    expect(prompt).toHaveBeenCalledTimes(1);
  });

  it('afbreken laat de knop verdwijnen maar telt niet als geïnstalleerd', async () => {
    const doel = new EventTarget();
    const bron = maakInstallatiebron(doel);
    bron.start();
    doel.dispatchEvent(aanbodEvent('dismissed').e);
    expect(await bron.installeer()).toBe('afgebroken');
    expect(bron.momentopname()).toEqual({ aanbod: false, geinstalleerd: false });
  });

  it('appinstalled haalt het aanbod weg', () => {
    const doel = new EventTarget();
    const bron = maakInstallatiebron(doel);
    bron.start();
    doel.dispatchEvent(aanbodEvent().e);
    doel.dispatchEvent(new Event('appinstalled'));
    expect(bron.momentopname()).toEqual({ aanbod: false, geinstalleerd: true });
  });

  it('een prompt die werpt is "mislukt" en geen onafgehandelde fout', async () => {
    const doel = new EventTarget();
    const bron = maakInstallatiebron(doel);
    bron.start();
    const e = new Event('beforeinstallprompt', { cancelable: true });
    Object.assign(e, { prompt: () => Promise.reject(new Error('x')), userChoice: new Promise(() => undefined) });
    doel.dispatchEvent(e);
    expect(await bron.installeer()).toBe('mislukt');
  });

  it('meldt abonnees alleen bij een echte verandering', () => {
    const doel = new EventTarget();
    const bron = maakInstallatiebron(doel);
    bron.start();
    const luister = vi.fn();
    bron.abonneer(luister);
    doel.dispatchEvent(aanbodEvent().e);
    doel.dispatchEvent(aanbodEvent().e);
    expect(luister).toHaveBeenCalledTimes(1);
  });
});
