// Shared by both model routes in this server process. No brief or client identifiers retained.
export class ModelLimit {
  private starts: number[] = [];
  private active = 0;
  acquire(now = Date.now()): (() => void) | undefined {
    this.starts = this.starts.filter((start) => start > now - 60000);
    if (this.active >= 2 || this.starts.length >= 6) return undefined;
    this.starts.push(now);
    this.active++;
    return () => {
      this.active--;
    };
  }
}
