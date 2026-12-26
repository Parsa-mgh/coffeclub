export type OfflineRedemption = {
  id: string;
  operator_id: string;
  phone: string;
  coffee_id: string;
  coffee_name: string;
  recorded_at: string;
};

const DB_NAME = "coffee-club-offline";
const STORE_NAME = "redemptions";
function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("ذخیره‌سازی آفلاین در دسترس نیست."));
  });
}
export async function saveOfflineRedemption(record: OfflineRedemption): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("ثبت محلی انجام نشد."));
    tx.onabort = () => reject(tx.error ?? new Error("ثبت محلی لغو شد."));
  });
  db.close();
}
export async function getOfflineRedemptions(): Promise<OfflineRedemption[]> {
  const db = await openDb();
  const rows = await new Promise<OfflineRedemption[]>((resolve, reject) => {
    const request = db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).getAll();
    request.onsuccess = () => resolve(request.result as OfflineRedemption[]);
    request.onerror = () => reject(request.error ?? new Error("خواندن صف آفلاین انجام نشد."));
  });
  db.close();
  return rows.sort((a,b) => a.recorded_at.localeCompare(b.recorded_at));
}
export async function deleteOfflineRedemption(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("حذف رکورد همگام‌شده انجام نشد."));
  });
  db.close();
}
