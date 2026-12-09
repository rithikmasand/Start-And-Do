const DATABASE = "start-and-do-appearance";
const STORE = "settings";
const VIDEO_KEY = "background-video";
export const MAX_VIDEO_SIZE = 64 * 1024 * 1024;
export const DEFAULT_DARKNESS = 74;
export const MIN_DARKNESS = 66;
export const MAX_DARKNESS = 92;
const DARKNESS_KEY = "start-and-do-background-darkness";

type BackgroundVideo = { blob: Blob; name: string };

export function loadBackground(): Promise<BackgroundVideo | undefined> {
  return transact("readonly", (store) => store.get(VIDEO_KEY));
}

export function saveBackground(blob: Blob, name: string): Promise<unknown> {
  return transact("readwrite", (store) => store.put({ blob, name }, VIDEO_KEY));
}

export function removeBackground(): Promise<unknown> {
  return transact("readwrite", (store) => store.delete(VIDEO_KEY));
}

export function loadDarkness(): number {
  const value = window.localStorage.getItem(DARKNESS_KEY);
  const parsed = Number(value);
  if (value === null || !Number.isFinite(parsed)) return DEFAULT_DARKNESS;
  return Math.max(MIN_DARKNESS, Math.min(MAX_DARKNESS, parsed));
}

export function saveDarkness(value: number): void {
  window.localStorage.setItem(DARKNESS_KEY, String(value));
}

export function videoFormat(file: File): string | null {
  for (const [extension, mime] of [[".mp4", "video/mp4"], [".webm", "video/webm"]]) {
    if (file.name.toLowerCase().endsWith(extension) && (!file.type || file.type === mime)) return mime;
  }
  return null;
}

export async function checkPlayback(file: File, mime: string): Promise<void> {
  const source = URL.createObjectURL(file.type ? file : new Blob([file], { type: mime }));
  const video = document.createElement("video");
  video.preload = "metadata";
  try {
    await new Promise<void>((resolve, reject) => {
      const fail = () => reject(new Error("This video couldn’t be played in this browser. Try another MP4 or WebM."));
      const timeout = window.setTimeout(fail, 8_000);
      video.onloadedmetadata = () => {
        window.clearTimeout(timeout);
        if (video.videoWidth > 0) resolve();
        else fail();
      };
      video.onerror = () => {
        window.clearTimeout(timeout);
        fail();
      };
      video.src = source;
    });
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(source);
  }
}

async function transact<T>(
  mode: IDBTransactionMode,
  query: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = window.indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode);
      const request = query(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error ?? request.error ?? new Error("Browser storage was interrupted."));
    });
  } finally {
    database.close();
  }
}
