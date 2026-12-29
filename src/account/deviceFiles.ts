// The files a signed-in account leaves on the phone outside the local store: the export and the care summary in the
// cache directory, and the reminders the phone scheduled.
import { Directory, File, Paths } from 'expo-file-system';

import { clearReminders } from '../cabinet/reminders';

const EXPORT_FILE = /^nimbo-data-.*\.json$/;
const SUMMARY_FILE = /^nimbo-summary-.*\.pdf$/;

function removeMatching(directory: Directory, name: RegExp): void {
  for (const entry of directory.list()) {
    if (entry instanceof File && name.test(entry.name)) entry.delete();
  }
}

/**
 * Removes every care summary PDF left in the cache directory (it holds health data), and what the printer left in its
 * own folder there: it names a file before the page is rendered, and only the summary prints.
 */
export function removeSummaries(): void {
  removeMatching(Paths.cache, SUMMARY_FILE);
  const printer = new Directory(Paths.cache, 'Print');
  if (printer.exists) removeMatching(printer, /\.pdf$/);
}

/** Removes every "Export my data" file and every care summary left in the cache directory (both hold health data). */
export function removeExports(): void {
  removeMatching(Paths.cache, EXPORT_FILE);
  removeSummaries();
}

/** After a confirmed deletion. Best effort, each step on its own: a failure leaves that copy but never stops the rest. */
export async function forgetDeviceFiles(): Promise<void> {
  try {
    removeExports();
  } catch {
    // The cache directory is the OS's to purge; the next export replaces whatever stayed.
  }
  // Through `then`, so a call that throws instead of rejecting is settled as well.
  await Promise.resolve()
    .then(clearReminders)
    .catch(() => undefined);
}
