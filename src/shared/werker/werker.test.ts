import { describe, expect, it } from 'vitest';

import { magBijwerken, registratieBesluit, UUR_MS } from './werker';

describe('registratieBesluit — QS8-916', () => {
  const basis = { productie: true, veilig: true, ondersteund: true };

  it('registreert alleen in productie, op een beveiligde verbinding, in een browser die het kan', () => {
    expect(registratieBesluit(basis)).toBe('registreren');
    expect(registratieBesluit({ ...basis, productie: false })).toBe('ontwikkeling');
    expect(registratieBesluit({ ...basis, veilig: false })).toBe('onveilig');
    expect(registratieBesluit({ ...basis, ondersteund: false })).toBe('niet_ondersteund');
  });

  it('ontwikkeling wint van alles: in `npm run dev` komt er nooit een worker', () => {
    expect(registratieBesluit({ productie: false, veilig: false, ondersteund: false })).toBe('ontwikkeling');
  });
});

describe('magBijwerken', () => {
  it('hoogstens één keer per uur, en altijd bij de eerste keer of een klok die terugloopt', () => {
    expect(magBijwerken(null, 0)).toBe(true);
    expect(magBijwerken(1_000, 1_000 + UUR_MS - 1)).toBe(false);
    expect(magBijwerken(1_000, 1_000 + UUR_MS)).toBe(true);
    expect(magBijwerken(5_000, 1_000)).toBe(true);
  });
});
