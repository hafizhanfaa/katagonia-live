/**
 * Mengirim satu per satu sesuai urutan dan mengulang kalau internet putus,
 * supaya tidak ada kalimat yang hilang atau tertukar.
 */
export class SendQueue<T> {
  private items: T[] = [];
  private running = false;
  private failing = false;
  private waiters: Array<() => void> = [];

  constructor(
    private readonly send: (item: T) => Promise<"ok" | "retry" | "drop">,
    private readonly onChange: (pending: number, failing: boolean) => void = () => {},
    private readonly retryMs = 2000,
  ) {}

  /** Yang belum terkirim, termasuk yang sedang dikirim. */
  get size() {
    return this.items.length;
  }

  push(item: T) {
    this.items.push(item);
    this.onChange(this.items.length, this.failing);
    void this.run();
  }

  /** Selesai saat antrean kosong. `false` kalau belum kosong sampai batas waktu. */
  drained(timeoutMs: number): Promise<boolean> {
    if (!this.items.length) return Promise.resolve(true);
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(false), timeoutMs);
      this.waiters.push(() => {
        clearTimeout(timer);
        resolve(true);
      });
    });
  }

  private async run() {
    if (this.running) return;
    this.running = true;
    while (this.items.length) {
      const result = await this.send(this.items[0]).catch(() => "retry" as const);
      if (result === "retry") {
        this.failing = true;
        this.onChange(this.items.length, true);
        await new Promise((r) => setTimeout(r, this.retryMs));
        continue;
      }
      this.items.shift();
      this.failing = false;
      this.onChange(this.items.length, false);
    }
    this.running = false;
    this.waiters.splice(0).forEach((done) => done());
  }
}
