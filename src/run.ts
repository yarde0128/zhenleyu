import { growth, type Skills, type Talent } from './talents.ts'
import { heroes, supplies, partCount, pairs } from './data.ts'
export const pieceChance = 0.35
const matchWeight = 0.125
export const pairSlow = [0, 30, 50] as const
export type Offer = { id: number; locked: boolean; sold: boolean }
export class Run {
  transfer = false
  version = 5
  skills: Skills = {}
  level = 1
  progress = 0
  nextPickAt = 18
  treatments = 0
  wards = 0
  drained = 0
  rank(id: Talent) {
    return this.skills[id] ?? 0
  }
  get need() {
    return Math.min(180, 24 + (this.level - 1) * 20)
  }
  get wait() {
    return Math.max(0, this.nextPickAt - this.elapsed - 1e-8)
  }
  get ready() {
    return this.progress >= this.need && !this.wait
  }
  learn(k: Talent) {
    this.progress -= this.need
    this.nextPickAt = this.elapsed + Math.min(48, 30 + (this.level - 1) * 3)
    this.level++
    this.skills[k] = this.rank(k) + 1
    if (k === 'heart') this.heal(this.bonuses.heart)
  }
  // Only legacy saves made via the old chapter shortcut have a midgame offset.
  get pressure() {
    return Math.min(1, (this.elapsed + (this.arrival === 6 ? 200 : 0)) / 400)
  }
  get bonuses() {
    return growth[Math.floor(this.pressure * 100 + 1e-8)]
  }
  advance(dt: number) {
    const heart = this.bonuses.heart
    this.elapsed += dt
    const increase = this.bonuses.heart - heart
    if (increase && this.skills.heart) this.heal(increase * this.skills.heart)
  }
  get treatmentCost() {
    return supplies[0].price + (this.wave - 1) * 5 + 20 * this.treatments
  }
  get wardCost() {
    return 28 + (this.wave - 1) * 4
  }
  service(type: 'heal' | 'ward') {
    const heal = type === 'heal'
    const fee = heal ? this.treatmentCost : this.wardCost
    if (
      !this.store ||
      this.prompt ||
      this.transfer ||
      this.gold < fee ||
      (heal ? this.hp >= this.max : this.wards >= 2)
    )
      return false
    this.gold -= fee
    if (heal) {
      this.treatments++
      this.heal(40)
    } else this.wards++
    return true
  }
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
    r.items = supplies.map((_, i) => r.items[i] ?? 0)
    // Old kills stay in the report, but never flood a resumed run with missed upgrades.
    if (data.version === 3) {
      // Preserve pending drafts (including rerolls) and partial progress from the old quota.
      const oldNeed = Math.min(90, 12 + (r.level - 1) * 10)
      r.progress = Math.floor((r.progress * r.need) / oldNeed)
      if (r.progress >= r.need) r.nextPickAt = r.elapsed
    }
    r.hp = Math.min(r.hp, r.max)
    r.version = 5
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
  constructor(role = 0) {
    this.hero = role
    this.hp = this.base.hp
    this.owned = [this.base.gear]
    this.gear[role === 0 || role === 3 ? 1 : 0] = this.base.gear
  }
  get base() {
    return heroes[this.hero]
  }
  get max() {
    return this.base.hp + this.bonuses.heart * this.rank('heart') + 25 * (this.items[5] - this.count(1))
  }
  get armor() {
    return (
      this.items[19] * 14 +
      this.rank('plate') * this.bonuses.plate +
      (this.gear[0] === 4 ? 10 : 0) +
      this.items[4] * 6 +
      (this.gear[3] === 11 ? 8 : 0)
    )
  }
  get speed() {
    return (
      this.base.speed *
      (1 - 0.12 * this.items[19]) *
      (1 + 0.08 * this.items[7] + (this.rank('stride') * this.bonuses.stride) / 100)
    )
  }
  get interval() {
    return (
      this.base.interval /
      (1 - 0.15 * this.items[18]) /
      (1 + (this.bonuses.haste / 100) * this.rank('haste') + 0.18 * this.items[2] + this.count(1) * 0.25)
    )
  }
  get savings() {
    return Math.min(6, Math.floor(this.gold / 50)) * 0.05 * this.items[15]
  }
  get attack() {
    return (
      this.base.attack *
      (1 +
        0.35 * this.items[17] +
        (this.bonuses.force / 100) * this.rank('force') +
        this.savings +
        0.18 * this.items[1] +
        this.count(1) * 0.25)
    )
  }
  get crit() {
    return (this.bonuses.focus / 100) * this.rank('focus') + 0.09 + 0.12 * this.items[8]
  }
  get radius() {
    return (this.gear[0] === 0 ? 154 : 114) + this.bonuses.reach * this.rank('reach')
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
  get resonanceSlow() {
    // Count each equipped pair once. A piece in the inventory alone has no effect.
    let count = 0
    for (const id of this.gear) if (id >= 0 && id % 2 === 0 && this.has(id + 1)) count++
    return pairSlow[count]
  }
  get revivalRate() {
    return (1 - this.resonanceSlow / 100) * (this.gear[3] === 3 ? 0.55 : 1)
  }
  heal(h: number) {
    this.hp = Math.min(this.max, this.hp + h)
  }
  earn(n: number) {
    this.gold += n
    this.total += n
  }
  get cost() {
    return 12 + 2 * (this.wave - 1) + this.rerolls * 7
  }
  price(id: number) {
    return id < partCount
      ? 58 + 12 * (this.wave - 1)
      : id === partCount
        ? this.treatmentCost
        : Math.round(supplies[id - partCount].price * (1 + 0.19 * (this.wave - 1)))
  }
  shop() {
    this.store = true
    this.rerolls = 0
    this.treatments = 0
    this.wards = 0
    if (this.wave === 5) this.heal(this.max)
    this.rev = Math.max(0, this.rev - 16)
    this.roll()
  }
  roll() {
    const list = Array.from({ length: 4 }, (_, i) => (this.offers[i]?.locked ? this.offers[i] : null))
    const pool = (n: number, start: number) =>
      Array.from({ length: n }, (_, i) => i + start).filter((x) => !list.some((o) => o?.id === x))
    const parts = pool(partCount, 0).filter((x) => !this.owned.includes(x)),
      other = pool(supplies.length - 1, partCount + 1).filter(
        (id) => !supplies[id - partCount].penalty || (this.wave >= 3 && !this.items[id - partCount]),
      )
    // One chance per restock. A held piece already occupies the rare slot.
    const slot = list.indexOf(null)
    if (
      slot >= 0 &&
      parts.length &&
      !list.some((o) => o && o.id < partCount) &&
      Math.random() < pieceChance
    ) {
      const weight = (id: number) => (this.owned.includes(id ^ 1) ? matchWeight : 1)
      let draw = Math.random() * parts.reduce((sum, id) => sum + weight(id), 0)
      const id = parts.find((id) => (draw -= weight(id)) < 0) ?? parts[parts.length - 1]
      list[slot] = { id, locked: false, sold: false }
    }
    for (let i = 0; i < list.length; i++) {
      if (list[i]) continue
      const pos = Math.floor(Math.random() * other.length)
      list[i] = { id: other.splice(pos, 1)[0], locked: false, sold: false }
    }
    this.offers = list as Offer[]
  }
  refresh() {
    if (
      !this.store ||
      this.prompt ||
      this.transfer ||
      this.gold < this.cost ||
      this.offers.every((o) => o.locked)
    )
      return false
    this.gold -= this.cost
    this.rerolls++
    this.roll()
    return true
  }
  buy(n: number) {
    if (!this.store || this.prompt || this.transfer || !this.offers[n]) return false
    const o = this.offers[n],
      id = o.id
    if (supplies[id - partCount]?.penalty && this.items[id - partCount]) return false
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
      if (id === partCount) {
        this.treatments++
        this.heal(40)
      }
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
