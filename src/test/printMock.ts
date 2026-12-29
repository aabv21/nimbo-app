// Stands in for `expo-print` under Jest (mapped in `jest.setup.ts`): "printing" writes the HTML to a file in the cache's
// `Print` folder, where the Android module puts its PDF, and answers its URI.
import { File, Paths } from './fileSystemMock';

let printed = 0;

export const printToFileAsync = jest.fn(async (options: { html?: string }): Promise<{ uri: string; numberOfPages: number }> => {
  printed += 1;
  const file = new File(Paths.cache, `Print/${String(printed)}.pdf`);
  await file.write(options.html ?? '');
  return { uri: file.uri, numberOfPages: 1 };
});
