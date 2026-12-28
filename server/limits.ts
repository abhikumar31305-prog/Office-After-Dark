/** Token bucket. `burst` actions at once, refilled at `perSecond`. */
export class Bucket {
  private tokens: number;
  private at = Date.now();
  constructor(private readonly burst: number, private readonly perSecond: number) { this.tokens = burst; }
  take(now = Date.now()): boolean {
    this.tokens = Math.min(this.burst, this.tokens + ((now - this.at) / 1000) * this.perSecond);
    this.at = now;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
  get full() { return this.tokens + ((Date.now() - this.at) / 1000) * this.perSecond >= this.burst; }
}

/** One bucket per address. A whole office may share one address, so joining is generous. */
export class AddressLimiter {
  private readonly buckets = new Map<string, Bucket>();
  constructor(private readonly burst: number, private readonly perSecond: number) {}
  take(address: string): boolean {
    let b = this.buckets.get(address);
    if (!b) this.buckets.set(address, (b = new Bucket(this.burst, this.perSecond)));
    return b.take();
  }
  sweep() { for (const [k, b] of this.buckets) if (b.full) this.buckets.delete(k); }
}
