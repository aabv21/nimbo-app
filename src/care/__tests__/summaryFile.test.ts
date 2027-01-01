// The summary's file: printed to a PDF on the phone, named for its last day, handed to the share sheet, never left behind
// after a failure, and removed with the export file.
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { removeExports, removeSummaries } from '../../account/deviceFiles';
import { cacheFiles, cacheFileText, resetFiles } from '../../test/fileSystemMock';
import { paperFor, shareSummary } from '../summaryFile';

const HTML = '<!DOCTYPE html><html><body>counts</body></html>';
const NAME = 'nimbo-summary-2026-12-10.pdf';

beforeEach(async () => {
  jest.clearAllMocks();
  resetFiles();
  jest.mocked(Sharing.isAvailableAsync).mockResolvedValue(true);
  jest.mocked(Sharing.shareAsync).mockResolvedValue(undefined);
  // An unrelated cache file that always stays.
  await new File(Paths.cache, 'image-cache.bin').write('x');
  // Android: the share sheet answers when an app is chosen, so the file stays for that app to read.
  jest.replaceProperty(Platform, 'OS', 'android');
});
afterEach(() => {
  jest.restoreAllMocks();
});

test('on an iPhone, where the share sheet answers when it closes, the file goes then', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  expect(await shareSummary(HTML, '2026-12-10', 'US', 'Care summary')).toBe('shared');
  expect(Sharing.shareAsync).toHaveBeenCalledWith(`${Paths.cache.uri}${NAME}`, expect.anything());
  expect(cacheFiles()).toEqual(['image-cache.bin']);
});

test("a print that fails after the printer made its file leaves none: Android's writes it before it renders", async () => {
  jest.mocked(Print.printToFileAsync).mockImplementationOnce(async () => {
    await new File(Paths.cache, 'Print/half.pdf').write('half a page');
    throw new Error('render failed');
  });
  expect(await shareSummary(HTML, '2026-12-10', 'US', 'Care summary')).toBe('failed');
  expect(cacheFiles()).toEqual(['image-cache.bin']);
});

test("the cleanup also empties the printer's own folder, and no other folder", async () => {
  await new File(Paths.cache, 'Print/left.pdf').write('pdf');
  await new File(Paths.cache, 'images/photo.pdf').write('not ours');
  removeExports();
  expect(cacheFiles()).toEqual(['image-cache.bin', 'images/photo.pdf']);
  await new File(Paths.cache, 'Print/again.pdf').write('pdf');
  removeSummaries();
  expect(cacheFiles()).toEqual(['image-cache.bin', 'images/photo.pdf']);
});

test('prints the page, keeps one file named for the last day of the period, and shares it as a PDF', async () => {
  await new File(Paths.cache, 'nimbo-summary-2026-12-01.pdf').write('an earlier one');
  expect(await shareSummary(HTML, '2026-12-10', 'US', 'Care summary')).toBe('shared');

  expect(Print.printToFileAsync).toHaveBeenCalledTimes(1);
  expect(Print.printToFileAsync).toHaveBeenCalledWith(expect.objectContaining({ html: HTML, width: 612, height: 792 }));
  expect(Sharing.shareAsync).toHaveBeenCalledWith(`${Paths.cache.uri}${NAME}`, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Care summary' });
  // The printer's own file was moved, not copied, and the earlier summary is gone.
  expect(cacheFiles()).toEqual(['image-cache.bin', NAME]);
  expect(cacheFileText(NAME)).toBe(HTML);
  expect(NAME).toMatch(/^nimbo-summary-\d{4}-\d{2}-\d{2}\.pdf$/);
});

test('a second share replaces the first file', async () => {
  await shareSummary(HTML, '2026-12-10', 'US', 'Care summary');
  expect(await shareSummary('<!DOCTYPE html>again', '2026-12-10', 'US', 'Care summary')).toBe('shared');
  expect(cacheFiles()).toEqual(['image-cache.bin', NAME]);
  expect(cacheFileText(NAME)).toBe('<!DOCTYPE html>again');
});

test('a phone that cannot share makes no file', async () => {
  jest.mocked(Sharing.isAvailableAsync).mockResolvedValue(false);
  expect(await shareSummary(HTML, '2026-12-10', 'US', 'Care summary')).toBe('unavailable');
  expect(Print.printToFileAsync).not.toHaveBeenCalled();
  expect(cacheFiles()).toEqual(['image-cache.bin']);
});

test('a print that fails leaves no file', async () => {
  jest.mocked(Print.printToFileAsync).mockRejectedValueOnce(new Error('no printer'));
  expect(await shareSummary(HTML, '2026-12-10', 'US', 'Care summary')).toBe('failed');
  expect(Sharing.shareAsync).not.toHaveBeenCalled();
  expect(cacheFiles()).toEqual(['image-cache.bin']);
});

test('a share sheet that fails leaves no file', async () => {
  jest.mocked(Sharing.shareAsync).mockRejectedValueOnce(new Error('no sheet'));
  expect(await shareSummary(HTML, '2026-12-10', 'US', 'Care summary')).toBe('failed');
  expect(cacheFiles()).toEqual(['image-cache.bin']);
});

test('a last day that is not a date makes no file', async () => {
  expect(await shareSummary(HTML, '../../profile', 'US', 'Care summary')).toBe('failed');
  expect(Print.printToFileAsync).not.toHaveBeenCalled();
  expect(cacheFiles()).toEqual(['image-cache.bin']);
});

test('the paper is Letter where Letter is what offices print on, and A4 everywhere else', () => {
  expect(paperFor('US')).toEqual({ width: 612, height: 792 });
  expect(paperFor('MX')).toEqual({ width: 612, height: 792 });
  expect(paperFor('CO')).toEqual({ width: 612, height: 792 });
  expect(paperFor('BR')).toEqual({ width: 595, height: 842 });
  expect(paperFor('ES')).toEqual({ width: 595, height: 842 });
  expect(paperFor(null)).toEqual({ width: 595, height: 842 });
  expect(Print.printToFileAsync).not.toHaveBeenCalled();
});

test('the cleanup at sign-out and deletion removes a leftover summary with the export, and nothing else', async () => {
  await new File(Paths.cache, NAME).write('pdf');
  await new File(Paths.cache, 'nimbo-data-2026-12-10.json').write('{}');
  await new File(Paths.cache, 'nimbo-summary-notes.txt').write('not ours');
  removeExports();
  expect(cacheFiles()).toEqual(['image-cache.bin', 'nimbo-summary-notes.txt']);
});

test('removing the summaries leaves the export', async () => {
  await new File(Paths.cache, NAME).write('pdf');
  await new File(Paths.cache, 'nimbo-data-2026-12-10.json').write('{}');
  removeSummaries();
  expect(cacheFiles()).toEqual(['image-cache.bin', 'nimbo-data-2026-12-10.json']);
});
