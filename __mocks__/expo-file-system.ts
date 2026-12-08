/**
 * An in-memory stand-in for expo-file-system's File, Directory and Paths, used by every Jest
 * test (Jest picks up mocks of node modules from this folder by itself).
 */
const files = new Set<string>();
const folders = new Set<string>();

type Part = string | { uri: string };

function join(parts: Part[]) {
  const raw = parts.map((part) => (typeof part === 'string' ? part : part.uri)).join('/');
  // Keep the scheme's slashes ("file:///"); collapse doubled ones after it.
  const [, scheme = '', rest] = /^([a-z]+:\/\/\/?)?(.*)$/s.exec(raw)!;
  return scheme + rest.replace(/\/{2,}/g, '/');
}

export class Directory {
  uri: string;
  constructor(...parts: Part[]) {
    this.uri = join(parts).replace(/\/?$/, '/');
  }
  get exists() {
    return folders.has(this.uri);
  }
  create(options?: { intermediates?: boolean; idempotent?: boolean }) {
    if (folders.has(this.uri) && !options?.idempotent) throw new Error(`Already exists: ${this.uri}`);
    folders.add(this.uri);
  }
  /** The files and folders directly inside. */
  list(): (File | Directory)[] {
    const inside = (uri: string) => uri.startsWith(this.uri) && uri !== this.uri && !uri.slice(this.uri.length).replace(/\/$/, '').includes('/');
    return [
      ...[...folders].filter(inside).map((uri) => new Directory(uri)),
      ...[...files].filter(inside).map((uri) => new File(uri)),
    ];
  }
}

export class File {
  uri: string;
  constructor(...parts: Part[]) {
    this.uri = join(parts);
  }
  get exists() {
    return files.has(this.uri);
  }
  get name() {
    return this.uri.slice(this.uri.lastIndexOf('/') + 1);
  }
  create() {
    files.add(this.uri);
  }
  /** Like the real one, copy() is async and rejects; copySync() throws. */
  async copy(destination: File) {
    this.copySync(destination);
  }
  copySync(destination: File) {
    if (!files.has(this.uri)) throw new Error(`No such file: ${this.uri}`);
    files.add(destination.uri);
  }
  delete() {
    if (!files.has(this.uri)) throw new Error(`No such file: ${this.uri}`);
    files.delete(this.uri);
  }
}

export const Paths = {
  get document() {
    return new Directory('file:///documents');
  },
};
