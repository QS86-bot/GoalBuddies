import { describe, expect, it, vi } from 'vitest';

import { freezeNow } from '../../shared/time';
import { bewijsfotoPad } from './bewijsfoto';

vi.mock('../../lib/supabase', () => ({ supabase: () => ({}) }));
vi.mock('../../lib/observability', () => ({ reportError: vi.fn() }));

describe('bewijsfotoPad', () => {
  it('verklapt de beoordelaar niet wanneer er ingediend is (QS8-969)', () => {
    const moment = new Date('2026-12-22T13:41:25Z');
    const ontdooi = freezeNow(moment);
    const pad = bewijsfotoPad('week', 'eigenaar', 'image/png');

    expect(pad).toMatch(/^week\/eigenaar\/[a-z0-9]{8}-[a-z0-9]{8}\.png$/);
    // Dezelfde vorm als vroeger zou hier de klok teruggeven.
    expect(pad).not.toContain(moment.getTime().toString(36));
    expect(bewijsfotoPad('week', 'eigenaar', 'image/png')).not.toBe(pad);
    ontdooi();
  });
});
