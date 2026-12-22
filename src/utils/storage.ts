import { NotebookPage } from '../types/notebook';

const DB_NAME = 'inkwell_notebook_db_v1';
const DB_VERSION = 1;
const STORE_NAME = 'notebook';
const DOC_KEY = 'primary';

export interface StoredNotebook {
  pages: NotebookPage[];
  currentPageIndex: number;
  updatedAt: number;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

export async function loadNotebook(): Promise<StoredNotebook | null> {
  try {
    const db = await openDatabase();
    return await new Promise<StoredNotebook | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(DOC_KEY);
      req.onsuccess = () => {
        db.close();
        const data = req.result as StoredNotebook | undefined;
        if (data && Array.isArray(data.pages) && data.pages.length > 0) {
          resolve(data);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return null;
  }
}

export async function saveNotebook(data: StoredNotebook): Promise<{ ok: boolean; error?: string }> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(data, DOC_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error || new Error('Storage write failed'));
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error || new Error('Storage quota exceeded'));
      };
    });
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to save to browser storage';
    return { ok: false, error: msg };
  }
}

export async function clearAllNotebookStorage(): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(DOC_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // Ignore if storage unavailable
  }
}
