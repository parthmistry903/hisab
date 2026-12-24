import { useState } from 'preact/hooks';
import { saveBackup } from '../data/backup.ts';
import { forgetPhone } from '../data/db.ts';
import { forgetWorker } from '../device/install.ts';
import { Act } from '../kit/kit.tsx';
import { Sheet } from '../kit/sheet.tsx';

/** Without a server this is the end of the data, so a backup is the first thing it offers. `locked`: nobody may take a file out before Face ID. */
export const WipeSheet = ({ locked, onClose }: { locked?: true; onClose: () => void }) => {
  const [busy, setBusy] = useState(false);
  const wipe = async (): Promise<void> => {
    setBusy(true);
    await Promise.all([forgetPhone(), forgetWorker()]);
    localStorage.clear();
    location.href = '/';
  };
  return (
    <Sheet title="Delete everything here?" onClose={onClose}>
      <p class="body ink-2">Your money is only on this phone. After this, only a backup file brings it back.</p>
      <div class="sheet-acts">
        {!locked && <Act onClick={() => void saveBackup()}>Save a backup first</Act>}
        <Act kind="danger" disabled={busy} onClick={() => void wipe()}>
          Delete everything
        </Act>
        {locked && (
          <Act kind="soft" onClick={onClose}>
            Back
          </Act>
        )}
      </div>
    </Sheet>
  );
};
