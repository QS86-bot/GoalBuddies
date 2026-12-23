import { useEffect, useState } from 'react';

import { fetchGroep, fetchMijnLidmaatschap, type Groep } from '@/modules/buddies';

export interface BeheerGroep {
  readonly groep: Groep | null;
  readonly beheerder: boolean;
  readonly loading: boolean;
  readonly error: unknown;
  readonly bijwerken: (deel: Partial<Groep>) => void;
  readonly vervang: (groep: Groep) => void;
}

/**
 * Laadt de groep en of de gebruiker er beheerder van is.
 *
 * ⚠️ `levend` voorkomt dat een antwoord van een vorige groep op de state van de volgende landt. Zonder id of gebruiker
 *    blijft `loading` waar: er valt niets te laden, en een leeg scherm zou iets anders beweren.
 */
export function useBeheerGroep(id: string | undefined, userId: string | null | undefined): BeheerGroep {
  const [groep, setGroep] = useState<Groep | null>(null);
  const [beheerder, setBeheerder] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    if (!id || !userId) return;
    let levend = true;
    Promise.all([fetchGroep(id), fetchMijnLidmaatschap(id, userId)])
      .then(([gevonden, lidmaatschap]) => {
        if (!levend) return;
        setGroep(gevonden);
        setBeheerder(lidmaatschap?.role === 'admin');
        setError(null);
      })
      .catch((f: unknown) => {
        if (levend) setError(f);
      })
      .finally(() => {
        if (levend) setLoading(false);
      });
    return () => {
      levend = false;
    };
  }, [id, userId]);

  return {
    groep,
    beheerder,
    loading,
    error,
    bijwerken: (deel) => setGroep((huidig) => (huidig === null ? huidig : { ...huidig, ...deel })),
    vervang: setGroep,
  };
}
