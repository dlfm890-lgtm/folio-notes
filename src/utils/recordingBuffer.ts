// Mono 16 kHz PCM. Keep only the unfinished ten seconds in JS while recording.
const BLOCK = 16000 * 10;
const BLOCKS_PER_PART = 30;
export const PART_SECONDS = BLOCKS_PER_PART * 10;

export class RecordingBuffer {
  private session = Date.now() + Math.random();
  private block = new Int16Array(BLOCK);
  private used = 0;
  private count = 0;
  private pending = new Set<Promise<void>>();
  private failed = new Map<number, Int16Array>();
  private constructor(private db: IDBDatabase, private onFailure: () => void) {}

  static async open(onFailure: () => void) {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('folio-mic-buffer', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('pcm');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const buffer = new RecordingBuffer(db, onFailure);
    // Expire abandoned recordings without touching another active window.
    await buffer.clear(IDBKeyRange.upperBound([Date.now() - 86400000]));
    return buffer;
  }

  get part() { return Math.floor(this.count / BLOCKS_PER_PART); }
  get parts() { return Math.ceil((this.count + Number(this.used > 0)) / BLOCKS_PER_PART); }

  append(data: Int16Array) {
    for (let i = 0; i < data.length;) {
      const n = Math.min(BLOCK - this.used, data.length - i);
      this.block.set(data.subarray(i, i + n), this.used);
      this.used += n;
      i += n;
      if (this.used === BLOCK) this.flush();
    }
  }

  private flush() {
    if (!this.used) return;
    const data = this.block.slice(0, this.used);
    const key = this.count++;
    this.used = 0;
    const write = new Promise<void>((resolve, reject) => {
      const tx = this.db.transaction('pcm', 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      tx.objectStore('pcm').put(data, [this.session, key]);
    }).catch(() => {
      this.failed.set(key, data);
      this.onFailure();
    }).finally(() => this.pending.delete(write));
    this.pending.add(write);
  }

  async read(part: number) {
    this.flush();
    await Promise.all(this.pending);
    const start = part * BLOCKS_PER_PART;
    const end = Math.min(this.count, start + BLOCKS_PER_PART);
    const store = this.db.transaction('pcm').objectStore('pcm');
    const blocks = await Promise.all(Array.from({ length: end - start }, (_, i) =>
      new Promise<Int16Array>((resolve, reject) => {
        const key = start + i;
        const backup = this.failed.get(key);
        if (backup) return resolve(backup);
        const request = store.get([this.session, key]);
        request.onsuccess = () => request.result ? resolve(request.result) : reject(new Error('녹음 조각 누락'));
        request.onerror = () => reject(request.error);
      })
    ));
    const pcm = new Int16Array(blocks.reduce((n, b) => n + b.length, 0));
    let offset = 0;
    for (const block of blocks) {
      pcm.set(block, offset);
      offset += block.length;
    }
    return pcm;
  }

  private clear(range: IDBKeyRange) {
    return new Promise<void>((resolve, reject) => {
      const tx = this.db.transaction('pcm', 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      tx.objectStore('pcm').delete(range);
    });
  }

  async dispose() {
    try { await this.clear(IDBKeyRange.bound([this.session, 0], [this.session, Infinity])); } finally { this.db.close(); }
  }
}
