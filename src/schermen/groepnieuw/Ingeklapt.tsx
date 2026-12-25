import { useState } from 'react';

import { Button, Card } from '@/shared/ui';

/**
 * "De rest ingeklapt" op /groep/nieuw — QS8-1066 (K37). Eén knop die het blok opent; daarna is het blok gewoon zichtbaar.
 *
 * ⚠️ Niet voor de toestemmingsuitleg. `legStandaardVast()` legt bij het aanmaken een ja vast, en een uitleg die
 *    ingeklapt boven die knop staat, maakt van niet-openen een stille ja (QS8-925). Die blijft dus open.
 */
export function Ingeklapt({ label, children }: { readonly label: string; readonly children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  if (open) return <>{children}</>;
  return (
    <Card nested>
      <Button variant="stil" onPress={() => setOpen(true)}>
        {label}
      </Button>
    </Card>
  );
}
