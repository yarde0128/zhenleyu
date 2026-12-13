import { heroes, supplies, partCount, pairs } from './data.ts'
export type Offer = { id: number; locked: boolean; sold: boolean }
export class Run {
  transfer = false
  version = 2
  arrival = 1
  decisions: number[] = []
  get signed() {
    return this.decisions.filter((i) => i >= 0)
  }
  get prompt() {
    return (this.wave === 2 || this.wave === 7) && this.decisions.length === (this.wave === 2 ? 0 : 1)
  }
  count(id: number) {
    return this.decisions.filter((i) => i === id).length
  }
  get ambush() {
    return (this.wave === 3 || this.wave === 8) && this.decisions[this.wave === 3 ? 0 : 1] === 0
  }
  accept(id: number) {
    if (!this.store || !this.prompt || id < -1 || id > 2) return false
    this.decisions.push(id)
    if (id === 0) this.earn(120)
    this.hp = Math.min(this.hp, this.max)
    if (id === 2) this.hp = this.max
    return true
  }
  static restore(data: Run) {
    const r = Object.assign(new Run(data.hero), data)
    if (!data.version) {
      // In v1 IDs 6–14 belonged to supplies. v2 inserts six new pieces.
      for (const o of r.offers) if (o.id >= 6) o.id += partCount - 6
      if (r.wave > 2) r.decisions = [-1]
    }
    return r
  }
  hero = 0
  wave = 1
  hp = 120
  gold = 0
  total = 0
  kills = 0
  perfect = 0
  rev = 0
  elapsed = 0
  store = false
  rerolls = 0
  offers: Offer[] = []
  owned: number[] = []
  gear = [-1, -1, -1, -1]
  items = supplies.map(() => 0)
  constructor(role = 0, second = false) {
    this.hero = role
    this.hp = this.base.hp
    this.owned = [this.base.gear]
    this.gear[role === 0 || role === 3 ? 1 : 0] = this.base.gear
    if (second) {
      this.arrival = this.wave = 6
      this.decisions = [-1]
      this.owned.push(this.base.gear + 1)
      this.gear[this.gear.indexOf(-1)] = this.base.gear + 1
      this.items = [0, 3, 2, 1, 1, 1, 0, 0, 1]
      this.hp = this.max
      this.gold = 65
    }
  }
  get base() {
    return heroes[this.hero]
  }
  get max() {
    return this.base.hp + 25 * (this.items[5] - this.count(1))
  }
  get armor() {
    return (this.gear[0] === 4 ? 10 : 0) + this.items[4] * 6 + (this.gear[3] === 11 ? 8 : 0)
  }
  get speed() {
    return this.base.speed * (1 + 0.08 * this.items[7])
  }
  get interval() {
    return this.base.interval / (1 + 0.18 * this.items[2] + this.count(1) * 0.25)
  }
  get attack() {
    return this.base.attack * (1 + 0.18 * this.items[1] + this.count(1) * 0.25)
  }
  get crit() {
    return 0.09 + 0.12 * this.items[8]
  }
  get radius() {
    return this.gear[0] === 0 ? 154 : 114
  }
  has(i: number) {
    return this.gear.includes(i)
  }
  pair(i: number) {
    return this.has(i * 2) && this.has(i * 2 + 1)
  }
  get bond() {
    return pairs.map((_, i) => i).filter((i) => this.pair(i))
  }
  get locked() {
    return this.wave >= 4 && pairs.some((_, i) => this.pair(i))
  }
  heal(h: number) {
    this.hp = Math.min(this.max, this.hp + h)
  }
  earn(n: number) {
    this.gold += n
    this.total += n
  }
  get cost() {
    return 6 + this.rerolls * 3
  }
  price(id: number) {
    return id < partCount
      ? 35
      : Math.round(supplies[id - partCount].price * (1 + 0.34 * (this.wave - 1)))
  }
  shop() {
    this.store = true
    this.rerolls = 0
    this.heal(this.wave === 5 ? this.max : 25)
    this.rev = Math.max(0, this.rev - 16)
    this.roll()
  }
  roll() {
    const list = Array.from({ length: 4 }, (_, i) => (this.offers[i]?.locked ? this.offers[i] : null))
    const pool = (n: number, start: number) =>
      Array.from({ length: n }, (_, i) => i + start).filter((x) => !list.some((o) => o?.id === x))
    const parts = pool(partCount, 0).filter((x) => !this.owned.includes(x)),
      other = pool(supplies.length, partCount)
    // Most visits include the counterpart of a collected piece.
    if (this.wave > 1 && Math.random() < 0.75) {
      const j = parts.findIndex((x) => this.owned.includes(x ^ 1))
      if (j > 0) parts.unshift(parts.splice(j, 1)[0])
    }
    for (let i = 0; i < 4; i++) {
      if (list[i]) continue
      const use = i < 2 && parts.length ? parts : other
      // One reachable resonance on the first visit, even on an unlucky run.
      const pair = parts.indexOf(this.base.gear + 1)
      const pos =
        this.wave === 1 && this.rerolls === 0 && i === 0 && pair >= 0
          ? pair
          : use === parts && this.owned.includes(parts[0] ^ 1)
            ? 0
            : Math.floor(Math.random() * use.length)
      list[i] = { id: use.splice(pos, 1)[0], locked: false, sold: false }
    }
    this.offers = list as Offer[]
  }
  refresh() {
    if (this.gold < this.cost || this.offers.every((o) => o.locked)) return false
    this.gold -= this.cost
    this.rerolls++
    this.roll()
    return true
  }
  buy(n: number) {
    const o = this.offers[n],
      id = o.id
    if (o.sold || this.gold < this.price(id) || (id === partCount && this.hp >= this.max)) return false
    o.sold = true
    o.locked = false
    this.gold -= this.price(id)
    if (id < partCount) {
      this.owned.push(id)
      const empty = this.gear.indexOf(-1)
      if (empty >= 0) this.gear[empty] = id
    } else {
      if (id !== partCount) this.items[id - partCount]++
      if (id === partCount) this.heal(40)
      if (id === partCount + 5) this.heal(25)
    }
    return true
  }
  swap(slot: number, id: number) {
    if (!this.owned.includes(id)) return
    const old = this.gear.indexOf(id)
    if (old >= 0) this.gear[old] = this.gear[slot]
    this.gear[slot] = id
  }
  next() {
    this.wave++
    this.store = false
  }
}
