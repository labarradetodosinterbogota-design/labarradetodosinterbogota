import { useState } from 'react';
import { Button } from '../atoms';
import { financeInitiativeService } from '../../services/financeInitiativeService';

export function FinanceInitiativeReceiptButton({
  storagePath,
}: Readonly<{ storagePath: string }>) {
  const [busy, setBusy] = useState(false);

  const openReceipt = () => {
    setBusy(true);
    financeInitiativeService
      .getReceiptSignedUrl(storagePath)
      .then((url) => {
        if (url) {
          globalThis.open(url, '_blank', 'noopener,noreferrer');
        }
      })
      .catch(() => {})
      .finally(() => {
        setBusy(false);
      });
  };

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={() => {
        openReceipt();
      }}
      disabled={busy}
    >
      {busy ? '…' : 'Ver factura'}
    </Button>
  );
}
