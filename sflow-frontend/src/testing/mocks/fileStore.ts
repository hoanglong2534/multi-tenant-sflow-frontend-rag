/**
 * Kho nội dung tệp đính kèm của mock — lưu ở IndexedDB của trình duyệt (khoá → Blob), vì tệp tới vài MB vượt sức chứa
 * localStorage. Vùng dữ liệu chỉ giữ thông tin tệp kèm khoá kho; bản sao lưu vì thế không phình theo tệp.
 * Chỉ chạy ở chế độ mock. Kho hỏng hoặc bị trình duyệt chặn → tải về nhận một tệp chữ báo nội dung không còn.
 */

const DATABASE_NAME = 'sflow-mock-files';
const STORE_NAME = 'files';
const DATABASE_VERSION = 1;

/** Mở cơ sở dữ liệu IndexedDB của kho tệp, tạo kho ở lần mở đầu. */
function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error(`Không mở được kho tệp ${DATABASE_NAME}`));
  });
}

/** Chạy một thao tác trên kho tệp trong một giao dịch, trả kết quả của thao tác. */
async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, mode);
      const request = run(transaction.objectStore(STORE_NAME));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error(`Thao tác trên kho tệp ${DATABASE_NAME} lỗi`));
    });
  } finally {
    database.close();
  }
}

/** Lưu nội dung một tệp theo khoá. */
export async function storeFile(key: string, content: Blob): Promise<void> {
  await withStore('readwrite', (store) => store.put(content, key));
}

/**
 * Đọc nội dung một tệp theo khoá.
 * @returns nội dung tệp; `null` khi khoá không còn trong kho hoặc kho không mở được.
 */
export async function readFile(key: string): Promise<Blob | null> {
  try {
    const content = await withStore<Blob | undefined>('readonly', (store) => store.get(key) as IDBRequest<Blob | undefined>);
    return content ?? null;
  } catch {
    // Trình duyệt chặn IndexedDB (cửa sổ ẩn danh…) — trả `null` để người gọi đưa tệp chữ báo nội dung không còn
    return null;
  }
}

/** Xoá nội dung một tệp; khoá không có thì bỏ qua. */
export async function removeFile(key: string): Promise<void> {
  try {
    await withStore('readwrite', (store) => store.delete(key));
  } catch {
    // Không xoá được thì tệp chỉ nằm thừa trong kho của trình duyệt — không ảnh hưởng dữ liệu mock
  }
}
