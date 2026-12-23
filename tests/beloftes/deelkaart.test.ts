/**
 * De belofte van QS8-931: **de staande deelkaart draagt de groepsnaam, een QR naar de bestaande uitnodigingslink en
 * "Doe mee" — en niets dat de gewone uitnodiging niet ook draagt.**
 *
 * ⚠️ Dit is de naad en niet het onderdeel: dat de encoder klopt staat in `src/shared/qr/qr.test.ts`. Hier gaat het erom
 *    dat (1) de link uit één bron komt die een gesloten link niet uitgeeft, (2) geen ledennaam of stand de kaart kan
 *    bereiken, (3) scherm en afbeelding dezelfde matrix tekenen, en (4) de afbeelding een naam met emoji niet stukbreekt.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';
import { breekNaam, kapMetBeletsel } from '../../src/schermen/groepbeheer/deelkaart-web';
import { proefCode } from '../rls/proefid';
import { deelbareKaart, deelbareUitnodiging } from '../../src/modules/buddies/samen';
import { en } from '../../src/shared/i18n/en';
import { nl } from '../../src/shared/i18n/nl';

const APP = 'https://goalbuddies.q-projects.tech';
const WORTEL = fileURLToPath(new URL('../..', import.meta.url));
const bron = (pad: string) => zonderCommentaar(readFileSync(`${WORTEL}${pad}`, 'utf8')) as string;

const OPEN = { name: 'Hardlopers', invite_code: proefCode('deelkaart', 1), invite_revoked: false };

describe('deelbareKaart', () => {
  it('geeft de groepsnaam en precies de link van de gewone uitnodiging', () => {
    expect(deelbareKaart(OPEN, APP)).toEqual({ groepsnaam: 'Hardlopers', link: deelbareUitnodiging(OPEN, APP) });
  });

  it('geeft geen kaart bij een gesloten of lege link, of een lege naam', () => {
    expect(deelbareKaart({ ...OPEN, invite_revoked: true }, APP)).toBeNull();
    expect(deelbareKaart({ ...OPEN, invite_code: '  ' }, APP)).toBeNull();
    expect(deelbareKaart({ ...OPEN, invite_code: null }, APP)).toBeNull();
    expect(deelbareKaart({ ...OPEN, name: '   ' }, APP)).toBeNull();
  });

  it('geeft geen kaart voor een gearchiveerde groep', () => {
    expect(deelbareKaart({ ...OPEN, status: 'archived' }, APP)).toBeNull();
    expect(deelbareKaart({ ...OPEN, status: 'active' }, APP)).not.toBeNull();
  });

  it('draagt niets mee wat de groep verder heeft: leden, aantallen, standen', () => {
    const rijk = { ...OPEN, members: ['Anna'], member_count: 3, zichtbaarheid: 'open', stand: { anna: 'gemist' } };
    const kaart = deelbareKaart(rijk, APP);
    expect(Object.keys(kaart ?? {}).sort()).toEqual(['groepsnaam', 'link']);
    expect(JSON.stringify(kaart)).not.toMatch(/Anna|gemist|member/u);
  });
});

describe('de kaart bouwt zijn link nooit zelf', () => {
  for (const pad of ['src/schermen/groepbeheer/Deelkaart.tsx', 'src/schermen/groepbeheer/deelkaart-web.ts']) {
    it(`${pad} roept geen uitnodigingsLink of deelbareUitnodiging aan`, () => {
      expect(bron(pad)).not.toMatch(/uitnodigingsLink\s*\(|deelbareUitnodiging\s*\(/u);
    });
  }

  it('het scherm vraagt de kaart via deelbareKaart en tekent via QrCode', () => {
    const scherm = bron('src/schermen/groepbeheer/Deelkaart.tsx');
    expect(scherm).toMatch(/deelbareKaart\s*\(/u);
    expect(scherm).toMatch(/<QrCode/u);
  });

  it('scherm en afbeelding halen de matrix uit dezelfde functie, zonder eigen kopie', () => {
    expect(bron('src/shared/ui/QrCode.tsx')).toMatch(/maakQr\s*\(/u);
    expect(bron('src/schermen/groepbeheer/deelkaart-web.ts')).toMatch(/maakQr\s*\(/u);
  });

  it('de kaart staat alleen in het beheer van de groep, achter de bestaande linkkaart', () => {
    expect(bron('src/schermen/groepbeheer/LinkKaart.tsx')).toMatch(/<Deelkaart\s+ctx=/u);
  });
});

describe('op de telefoon gaat de kaart van het scherm mee (QS8-953)', () => {
  const scherm = bron('src/schermen/groepbeheer/Deelkaart.tsx');

  it('de vastgelegde ref hangt aan de kaartview zelf, en Android haalt die niet weg', () => {
    expect(scherm).toMatch(/<View ref=\{ref\} collapsable=\{false\} style=\{styles\.kaart\}>/u);
    expect(scherm).toMatch(/<Kaart kaart=\{kaart\} ref=\{weergave\} \/>/u);
    expect(scherm).toMatch(/deelKaart\(weergave\)/u);
  });

  it('de webhelft haalt de native pakketten niet binnen', () => {
    for (const pad of ['src/schermen/groepbeheer/deelkaart-delen.ts', 'src/schermen/groepbeheer/Deelkaart.tsx']) {
      expect(bron(pad)).not.toMatch(/react-native-view-shot|expo-sharing|delen\.native/u);
    }
  });
});

describe('de afbeelding breekt een naam met emoji niet stuk', () => {
  const naam = 'Ochtendploeg 👨‍👩‍👧‍👦 en de allerlangstegroepsnaamzonderspatiesdiemoetbreken a🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃';
  const regels = breekNaam(naam, (t) => [...t].length <= 12);

  it('verliest en verdraait niets', () => {
    expect(regels.join(' ').replace(/\s+/gu, '')).toBe(naam.replace(/\s+/gu, ''));
    expect(regels.join('')).not.toContain('\uFFFD');
  });

  it('knipt geen teken doormidden: elke regel is geldige tekst', () => {
    expect(regels.every((r) => r.isWellFormed())).toBe(true);
  });

  it('breekt een woord vol emoji tussen tekens en nooit erin', () => {
    const lijn = breekNaam('a' + '🏃'.repeat(12), (t) => t.length <= 6);
    expect(lijn.length).toBeGreaterThan(1);
    expect(lijn.every((r) => r.isWellFormed())).toBe(true);
    expect(lijn.join('')).toBe('a' + '🏃'.repeat(12));
  });

  it('knipt het gezinsteken niet doormidden', () => {
    expect(regels.some((r) => r.includes('👨‍👩‍👧‍👦'))).toBe(true);
  });
});

describe('een te lange naam wordt nooit stil afgesneden', () => {
  it('sluit met een beletselteken en knipt geen teken door', () => {
    const uit = kapMetBeletsel('Ochtend🏃🏃🏃🏃🏃🏃🏃🏃', (x) => x.length <= 8);
    expect(uit.endsWith('\u2026')).toBe(true);
    expect(uit.isWellFormed()).toBe(true);
  });
});

describe('de teksten', () => {
  it('bestaan in beide talen, zonder emoji, en de QR-label noemt de groep', () => {
    for (const cat of [nl, en] as Record<string, string>[]) {
      const sleutels = Object.keys(cat).filter((k) => k.startsWith('deelkaart.'));
      expect(sleutels.length).toBe(10);
      sleutels.forEach((k) => expect(cat[k]).not.toMatch(/\p{Extended_Pictographic}/u));
      expect(cat['deelkaart.qr_label']).toContain('{groep}');
    }
  });
});
