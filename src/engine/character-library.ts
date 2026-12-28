export type CharacterSlot = "p1" | "p2";

export type StoredCharacterArchive = {
  id: string;
  displayName: string;
  fileName: string;
  slot: CharacterSlot;
  size: number;
  savedAt: number;
  archive: Blob;
};

type CharacterArchiveRecord = StoredCharacterArchive;
const DATABASE_NAME = "fighting-web-engine-library";
const DATABASE_VERSION = 1;
const STORE_NAME = "characters";
let databasePromise: Promise<IDBDatabase> | undefined;

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("Este navegador não oferece IndexedDB."));
  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(STORE_NAME)) {
          const store = database.createObjectStore(STORE_NAME, { keyPath: "id" });
          store.createIndex("savedAt", "savedAt");
          store.createIndex("slot", "slot");
        }
      };
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => {
          database.close();
          databasePromise = undefined;
        };
        database.onclose = () => { databasePromise = undefined; };
        resolve(database);
      };
      request.onerror = () => { databasePromise = undefined; reject(request.error ?? new Error("Não foi possível abrir a biblioteca.")); };
      request.onblocked = () => { databasePromise = undefined; reject(new Error("A biblioteca está bloqueada por outra aba. Feche as outras abas do projeto e tente novamente.")); };
    });
  }
  return databasePromise;
}

function transact<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore, resolve: (value: T) => void, reject: (reason: Error) => void) => void): Promise<T> {
  return openDatabase().then(database => new Promise<T>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, mode);
    let requestFinished = false;
    let result: T;
    let settled = false;
    const fail = (reason: Error) => {
      if (settled) return;
      settled = true;
      reject(reason);
    };
    // A successful IDBRequest is not the same as a committed transaction.
    // Resolve callers only after IndexedDB confirms the transaction completed.
    const markRequestFinished = (value: T) => {
      result = value;
      requestFinished = true;
    };
    transaction.oncomplete = () => {
      if (requestFinished && !settled) {
        settled = true;
        resolve(result);
      } else if (!settled) {
        fail(new Error("A operação terminou sem confirmar o resultado."));
      }
    };
    transaction.onerror = () => fail(transaction.error ?? new Error("Falha ao acessar a biblioteca."));
    transaction.onabort = () => fail(transaction.error ?? new Error("A operação na biblioteca foi cancelada."));
    try {
      action(transaction.objectStore(STORE_NAME), markRequestFinished, fail);
    } catch (error) {
      fail(error instanceof Error ? error : new Error("Falha inesperada na biblioteca."));
      try { transaction.abort(); } catch { /* transaction may already be inactive */ }
    }
  }));
}

export async function saveCharacterArchive(file: File, displayName: string, slot: CharacterSlot): Promise<StoredCharacterArchive> {
  if (!file.name.toLowerCase().endsWith(".zip")) throw new Error("A biblioteca aceita apenas arquivos ZIP.");
  const record: CharacterArchiveRecord = {
    id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `character-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    displayName: displayName.trim() || file.name.replace(/\.zip$/i, ""),
    fileName: file.name,
    slot,
    size: file.size,
    savedAt: Date.now(),
    archive: file
  };
  await transact<void>("readwrite", (store, resolve, reject) => {
    const request = store.put(record);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error("Não foi possível salvar o personagem."));
  });
  return record;
}

export function listCharacterArchives(): Promise<StoredCharacterArchive[]> {
  return transact<StoredCharacterArchive[]>("readonly", (store, resolve, reject) => {
    const request = store.getAll();
    request.onsuccess = () => resolve((request.result as StoredCharacterArchive[]).sort((a, b) => b.savedAt - a.savedAt));
    request.onerror = () => reject(request.error ?? new Error("Não foi possível listar a biblioteca."));
  });
}

export function getCharacterArchive(id: string): Promise<StoredCharacterArchive | undefined> {
  return transact<StoredCharacterArchive | undefined>("readonly", (store, resolve, reject) => {
    const request = store.get(id);
    request.onsuccess = () => resolve(request.result as StoredCharacterArchive | undefined);
    request.onerror = () => reject(request.error ?? new Error("Não foi possível abrir o personagem."));
  });
}

export function deleteCharacterArchive(id: string): Promise<void> {
  return transact<void>("readwrite", (store, resolve, reject) => {
    const request = store.delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error("Não foi possível remover o personagem."));
  });
}
