/**
 * A bounded least-recently-used map ("Cache keying for non-identical
 * inputs" in docs-dev/v3-specs/v3-implementation-notes.md).
 *
 * Domain-free on purpose: the compile cache's content layer is one
 * consumer, and the result cache's built-in store is the other — which is
 * why the shape is a superset of `CacheStore` (get/set/delete/clear), so
 * an instance can be handed straight to the result cache as its store.
 *
 * `Map` iterates in insertion order, so the least-recently-used entry is
 * simply the first key, and promoting an entry is a delete followed by a
 * set. That makes the whole structure a few lines over a built-in, with
 * constant-time promotion. A weight function makes the bound apply to the
 * total weight instead of the entry count.
 *
 * A bound below one would evict what it just stored. Keeping it a positive
 * integer is the callers' part: compile and result cache options are
 * validated before either cache is built.
 */
export class Lru<K, V> {
  private readonly entries = new Map<K, V>()

  private totalWeight = 0

  constructor(
    private max: number,
    private readonly weight?: (key: K, value: V) => number
  ) {}

  get size(): number {
    return this.entries.size
  }

  get(key: K): V | undefined {
    if (!this.entries.has(key)) return undefined
    const value = this.entries.get(key) as V
    this.entries.delete(key)
    this.entries.set(key, value)
    return value
  }

  /** Stores, promoting an existing key; evicts the oldest past the bound. */
  set(key: K, value: V): void {
    this.delete(key)
    this.entries.set(key, value)
    if (this.weight !== undefined) this.totalWeight += this.weight(key, value)
    this.trim()
  }

  delete(key: K): void {
    if (this.weight !== undefined && this.entries.has(key))
      this.totalWeight -= this.weight(key, this.entries.get(key) as V)
    this.entries.delete(key)
  }

  clear(): void {
    this.entries.clear()
    this.totalWeight = 0
  }

  /** Changes the bound, evicting least-recently-used entries past a shrink. */
  resize(max: number): void {
    this.max = max
    this.trim()
  }

  private trim(): void {
    while ((this.weight === undefined ? this.entries.size : this.totalWeight) > this.max) {
      const oldest = this.entries.keys().next()
      if (oldest.done === true) break
      this.delete(oldest.value)
    }
  }
}
