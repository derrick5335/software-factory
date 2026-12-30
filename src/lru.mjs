export class Lru {
  constructor(capacity) {
    this.capacity = capacity
    this.map = new Map()
  }

  get size() {
    return this.map.size
  }

  get(key) {
    if (!this.map.has(key)) return undefined
    const value = this.map.get(key)
    // refresh recency: move to most recently used position
    this.map.delete(key)
    this.map.set(key, value)
    return value
  }

  set(key, value) {
    if (this.map.has(key)) {
      this.map.delete(key)
    } else if (this.size >= this.capacity) {
      // evict least recently used (first inserted key)
      this.map.delete(this.map.keys().next().value)
    }
    this.map.set(key, value)
  }
}
