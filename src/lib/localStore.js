// Small key-value store on the device (IndexedDB). When the browser refuses
// it, for example in some private windows, data lasts until the page closes.
const DB_NAME = "opus35";
const STORE_NAME = "catalog";

const memory = new Map();
let dbPromise = null;

function openDb() {
  dbPromise ||= new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () =>
        request.result.createObjectStore(STORE_NAME);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

function run(mode, action) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_NAME, mode);
        const request = action(transaction.objectStore(STORE_NAME));
        transaction.oncomplete = () => resolve(request?.result);
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
      }),
  );
}

export async function readLocal(key) {
  if (memory.has(key)) {
    return memory.get(key);
  }

  return (await openDb()) ? run("readonly", (store) => store.get(key)) : undefined;
}

export async function readAllLocal(prefix) {
  const range = [prefix, `${prefix}\uffff`];
  const fromMemory = [...memory]
    .filter(([key]) => key.startsWith(prefix))
    .map(([, value]) => value);

  if (!(await openDb())) {
    return fromMemory;
  }

  const stored = await run("readonly", (store) =>
    store.getAll(IDBKeyRange.bound(...range)),
  );
  return [...stored, ...fromMemory];
}

// entries: [[key, value], ...]
export async function writeLocal(entries) {
  try {
    if (!(await openDb())) {
      throw new DOMException("IndexedDB unavailable", "InvalidStateError");
    }

    await run("readwrite", (store) => {
      entries.forEach(([key, value]) => store.put(value, key));
    });
    entries.forEach(([key]) => memory.delete(key));
  } catch (storageError) {
    console.warn("Keeping the catalog in memory only", storageError);
    entries.forEach(([key, value]) => memory.set(key, value));
  }
}

export async function clearLocal() {
  memory.clear();

  if (await openDb()) {
    await run("readwrite", (store) => store.clear());
  }
}
