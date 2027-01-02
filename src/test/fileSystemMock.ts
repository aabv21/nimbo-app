// Stands in for `expo-file-system` under Jest (mapped in `jest.setup.ts`): one in-memory cache directory with the
// `File`, `Directory` and `Paths` surface the app uses. `cacheFiles()` lists what a suite wrote; `resetFiles()` empties it.
const files = new Map<string, string>();

const CACHE_URI = 'file:///cache/';

export class Directory {
  readonly uri: string;

  /** A whole URI, or a directory and the name of a folder in it. */
  constructor(parent: Directory | string, name?: string) {
    this.uri = typeof parent === 'string' ? parent : `${parent.uri}${name ?? ''}/`;
  }

  get exists(): boolean {
    return [...files.keys()].some((uri) => uri.startsWith(this.uri));
  }

  /** What is directly in it, as the real one lists: a folder comes back as a `Directory`, never its files. */
  list(): (File | Directory)[] {
    const entries = new Map<string, File | Directory>();
    for (const uri of files.keys()) {
      if (!uri.startsWith(this.uri)) continue;
      const [first = '', ...deeper] = uri.slice(this.uri.length).split('/');
      if (!entries.has(first)) entries.set(first, deeper.length === 0 ? new File(this, first) : new Directory(this, first));
    }
    return [...entries.values()];
  }
}

export class File {
  /** Follows the file when it is moved, as the real one does. */
  uri: string;
  name: string;

  /** A directory and a name, or a whole `file://` URI. */
  constructor(parent: Directory | string, name?: string) {
    this.uri = typeof parent === 'string' ? parent : `${parent.uri}${name ?? ''}`;
    this.name = this.uri.slice(this.uri.lastIndexOf('/') + 1);
  }

  get exists(): boolean {
    return files.has(this.uri);
  }

  write(content: string): Promise<void> {
    files.set(this.uri, content);
    return Promise.resolve();
  }

  text(): Promise<string> {
    return Promise.resolve(files.get(this.uri) ?? '');
  }

  delete(): void {
    if (!files.delete(this.uri)) throw new Error('The file does not exist');
  }

  move(destination: File): Promise<void> {
    const content = files.get(this.uri);
    if (content === undefined) return Promise.reject(new Error('The file does not exist'));
    if (files.has(destination.uri)) return Promise.reject(new Error('The destination exists'));
    files.delete(this.uri);
    files.set(destination.uri, content);
    this.uri = destination.uri;
    this.name = destination.name;
    return Promise.resolve();
  }
}

export const Paths = { cache: new Directory(CACHE_URI) };

/** Every file in the cache directory by its path from there, folders included, sorted. */
export function cacheFiles(): string[] {
  return [...files.keys()].map((uri) => uri.slice(CACHE_URI.length)).sort();
}

export function cacheFileText(name: string): string | undefined {
  return files.get(`${CACHE_URI}${name}`);
}

export function resetFiles(): void {
  files.clear();
}
