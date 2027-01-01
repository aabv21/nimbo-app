// The care summary as a file, for the person's own route alone: printed to a PDF on this phone, named for the period's
// last day in the cache directory, and handed to the share sheet. Nimbo's servers never receive it.
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { removeSummaries } from '../account/deviceFiles';

interface Paper {
  /** In points, 72 to the inch, as `printToFileAsync` counts a page. */
  readonly width: number;
  readonly height: number;
}

const LETTER: Paper = { width: 612, height: 792 };
const A4: Paper = { width: 595, height: 842 };
// Where an office prints on Letter. The page fits one sheet of either size, so a wrong guess still prints whole.
const LETTER_REGIONS: readonly string[] = ['US', 'CA', 'MX', 'CO', 'VE', 'CL', 'PH', 'GT', 'SV', 'HN', 'NI', 'CR', 'PA', 'DO', 'PR'];
/** iOS takes the margins here; Android reads them from the page's own `@page` rule, which says the same. */
const MARGIN = 36;

/** The paper of the device's region; A4 for any other region and for none. */
export function paperFor(region: string | null): Paper {
  return region !== null && LETTER_REGIONS.includes(region) ? LETTER : A4;
}

/** Best effort: the cache directory is the OS's to purge, and the next summary, sign-out or deletion removes it. */
function forget(): void {
  try {
    removeSummaries();
  } catch {
    // As above.
  }
}

/**
 * Makes the PDF and opens the share sheet. On an iPhone the sheet answers when it closes, and the file goes then. On
 * Android it answers when an app is chosen, and that app may read the file after: there it stays until the summary is
 * opened again or made again, or sign-out or deletion.
 */
export async function shareSummary(html: string, to: string, region: string | null, title: string): Promise<'shared' | 'unavailable' | 'failed'> {
  // The day goes into a file name.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(to)) return 'failed';
  try {
    if (!(await Sharing.isAvailableAsync())) return 'unavailable';
    removeSummaries();
    const { uri } = await Print.printToFileAsync({ html, ...paperFor(region), margins: { top: MARGIN, right: MARGIN, bottom: MARGIN, left: MARGIN } });
    // The printer names its own file, in its own folder of the cache: it is moved, never copied.
    const file = new File(uri);
    await file.move(new File(Paths.cache, `nimbo-summary-${to}.pdf`));
    await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: title });
    if (Platform.OS === 'ios') forget();
    return 'shared';
  } catch {
    // Health data: a file nobody was shown is not left behind, the printer's own included.
    forget();
    return 'failed';
  }
}
