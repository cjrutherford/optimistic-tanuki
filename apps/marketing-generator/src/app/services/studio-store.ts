import type { Project, Piece } from './studio';
export type Brand = Pick<
  Piece,
  | 'name'
  | 'style'
  | 'paper'
  | 'ink'
  | 'accent'
  | 'logo'
  | 'font'
  | 'action'
  | 'link'
>;
export class StudioStore {
  private connection?: Promise<IDBDatabase>;
  private open() {
    return (this.connection ??= new Promise((resolve, reject) => {
      const req = indexedDB.open('signal-foundry-studio', 1);
      req.onupgradeneeded = () => {
        for (const key of ['projects', 'brands'])
          req.result.createObjectStore(key);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }));
  }
  async list<T extends 'projects' | 'brands'>(
    table: T
  ): Promise<(T extends 'projects' ? Project : Brand)[]> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const r = db.transaction(table).objectStore(table).getAll();
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  }
  async put(table: 'projects' | 'brands', key: string, value: Project | Brand) {
    const db = await this.open();
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction(table, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      tx.objectStore(table).put(value, key);
    });
  }
}
