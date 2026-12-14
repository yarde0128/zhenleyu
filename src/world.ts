import { draft, talents, type Talent } from './talents.ts'
import { Run } from './run.ts'
import { foes, durations, gold, ice, cyan, red, violet } from './data.ts'
export const edge = 510
export const calmDuration = 2
export const dashDuration = 10 / 60
export const scarLength = 350
const dashDistance = 112
const trailSpacing = dashDistance / 8
export const clamp = (v: number, l: number, h: number) => Math.max(l, Math.min(h, v))
const rand = (n: number) => Math.random() * n
const tau = Math.PI * 2
export type Point = { x: number; y: number }
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const within = (p: Point, d = edge) => {
  p.x = clamp(p.x, -d, d)
  p.y = clamp(p.y, -d, d)
}
const angle = (a: Point, b: Point) => Math.atan2(b.y - a.y, b.x - a.x)
export const offset = (p: Point, a: number, d: number) => ({
  x: p.x + Math.cos(a) * d,
  y: p.y + Math.sin(a) * d,
})
export type Enemy = Point & {
  id: number
  kind: number
  hp: number
  max: number
  v: number
  r: number
  face: number
  stopped: number
  sigilAt: number
  wet: number
  burn: number
  mark: boolean
  cool: number
  flash: number
  born: number
  elite: boolean
}
type Shot = Point & {
  target?: Enemy
  a: number
  v: number
  power: number
  time: number
  bad: boolean
  hits: Set<number>
  paper: boolean
}
type Field = Point & {
  t: number
  full: number
  r: number
  kind: 'fire' | 'water' | 'decoy' | 'danger' | 'ritual'
  power: number
}
type FxType =
  'arc' | 'frost' | 'beam' | 'spark' | 'ring' | 'number' | 'slash' | 'ghost' | 'burst' | 'seal'
export type Fx = Point & {
  kind: FxType
  t: number
  full: number
  color: string
  r: number
  a: number
  text: string
}
export type Command = 'dash' | 'skill' | 'calm'
export type Sound =
  | 'hit'
  | 'kill'
  | 'cut'
  | 'knock'
  | 'ouch'
  | 'skill'
  | 'dash'
  | 'coin'
  | 'seal'
  | 'calm'
  | 'bell'
  | 'fail'
  | 'tap'
  | 'buy'
  | 'bus'
  | 'phone'
  | 'level'
export class World {
  run: Run
  p = { x: 0, y: 0 }
  dir = { x: 0, y: 1 }
  velocity = { x: 0, y: 0 }
  camera = { x: 0, y: 0 }
  stride = 0
  pace = 0
  dash?: { from: Point; t: number; distance: number; sample: number; sliced: number[]; perfect: boolean }
  landing = 0
  swing = 0
  cast = 0
  face = 1
  aim = 0
  enemies: Enemy[] = []
  shots: Shot[] = []
  loot: (Point & { value: number; t: number })[] = []
  fields: Field[] = []
  fx: Fx[] = []
  boss?: Enemy
  time = 0
  scar?: Point & { a: number; left: number; width: number }
  clock?: Point & { r: number; left: number }
  pursuit?: { id: number; left: number; next: number }
  mirror = false
  gate?: Point & { left: number; full: number }
  lane?: { y: number; left: number }
  tickets = 0
  nextGate = 5
  nextLane = 10
  rerolled = false
  cards: Talent[] = []
  thunderCD = 0
  get upgrading() {
    return this.run.ready && !this.over && (!this.closing || this.run.wave === 5)
  }
  options() {
    if (!this.upgrading) return []
    if (!this.cards.length) this.cards = draft(this.run.hero, this.run.skills, this.run.level)
    return this.cards
  }
  redraw() {
    if (!this.upgrading || this.rerolled || !this.cards.length) return false
    this.cards = draft(this.run.hero, this.run.skills, this.run.level, this.cards)
    this.rerolled = true
    return true
  }
  choose(index: number) {
    const k = this.cards[index],
      r = this.run
    if (!this.upgrading || !k) return false
    r.learn(k)
    this.cards = []
    this.iframes = Math.max(this.iframes, 0.6)
    this.effect('ring', this.p, gold, 135, 0.5)
    this.say('获得 · ' + talents[k].name, 1.25)
    return true
  }
  get skillMax() {
    // Leave a recovery window even with a complete cooldown build.
    return Math.max(
      this.run.base.duration + 2,
      this.run.base.cd *
        (1 - 0.3 * this.run.items[18]) *
        (1 - (this.run.rank('insight') * this.run.bonuses.insight) / 100) *
        (this.g[3] === 6 ? 0.75 : 1),
    )
  }
  get atStop() {
    return !!this.gate && dist(this.gate, this.p) <= 72
  }
  get required() {
    return this.run.wave === 10 && this.tickets < 2
  }

  left = 0
  cd = { dash: 0, skill: 0, calm: 0 }
  iframes = 0
  still = 0
  perfect = 0
  hurt = 0
  shake = 0
  stop = 0
  shields = 0
  extra = 0
  attackCD = 0.15
  spawnCD = 0
  pulse = 0.4
  paperCD = 0
  count = 0
  tick = 0
  serial = 0
  ambush = 0
  knock = 2.3
  knocks = 0
  phase2 = false
  closing = 0
  won = false
  over = false
  reason = ''
  reward = 0
  text = ''
  messageTime = 0
  sound: (id: Sound) => void = () => {}
  constructor(r: Run) {
    this.run = r
    this.left = durations[r.wave - 1]
    this.shields = r.wards + 2 * (r.items[3] + r.count(2))
    if (r.wave >= 6) this.p.y = -214
    this.camera = { ...this.p }
    if (r.wave % 5 === 0)
      this.boss = this.spawn(r.wave === 5 ? 5 : 10, offset(this.p, -Math.PI / 2, 176))
    else
      for (let i = 0; i < 5; i++)
        this.spawn(r.wave >= 6 ? 6 : 0, offset(this.p, (i * tau) / 5 + 0.44, 145 + i * 18))
    if (r.ambush) for (let i = 0; i < 3; i++) this.spawn(r.wave === 3 ? 3 : 8, undefined, true)
  }
  // Capture gameplay only. Reconnect target references after JSON round trips.
  snapshot() {
    const { run, sound, fx, boss, shots, ...state } = this
    return {
      ...state,
      bossId: boss?.id,
      shots: shots.map(({ target, hits, ...s }) => ({ ...s, targetId: target?.id, hits: [...hits] })),
    }
  }
  restore(snapshot: ReturnType<World['snapshot']>) {
    const { bossId, shots, ...state } = snapshot
    // Drop v4-only timers and their lingering on-screen prompts when resuming a battle.
    if ('freeze' in state) {
      for (const key of ['freeze', 'reserve', 'aftershock', 'expressCD', 'steam'])
        Reflect.deleteProperty(state, key)
      state.messageTime = 0
      state.text = ''
    }
    Object.assign(this, state)
    if (!state.camera) this.camera = { ...this.p }
    const enemies = new Map(this.enemies.map((e) => [e.id, e]))
    this.boss = bossId == null ? undefined : enemies.get(bossId)
    this.shots = shots.map(({ targetId, hits, ...s }) => ({
      ...s,
      target: targetId == null ? undefined : enemies.get(targetId),
      hits: new Set(hits),
    }))
    if (this.closing && this.boss) this.effect('seal', this.boss, gold, 160, this.closing)
  }
  get g() {
    return this.run.gear
  }
  get dashMax() {
    return (
      (this.g[2] === 0 ? 1.4 : 2) *
      (1 - (this.run.rank('stride') * this.run.bonuses.dash) / 100) *
      0.82 ** this.run.items[16]
    )
  }
  get friends() {
    return (
      this.extra +
      3 * this.run.items[20] +
      this.run.items[11] +
      2 * this.run.rank('doll') +
      (this.run.hero === 3 ? 2 : 0) +
      (this.g[0] === 5 ? 1 : 0) +
      (this.g[3] === 5 ? 2 : 0)
    )
  }
  get damage() {
    const r = this.run
    const scale = r.rev >= 70 ? 2.1 : r.rev >= 30 ? 1.3 + (r.rev - 30) * 0.0075 : 1
    const bonus = (this.g[1] === 4 ? 1 - r.hp / r.max : 0) + (this.g[0] === 5 ? this.friends * 0.08 : 0)
    return r.attack * scale * (1 + bonus)
  }
  say(s: string, t = 1.55) {
    this.text = s
    this.messageTime = t
  }
  effect(kind: FxType, p: Point, color: string, r: number, t: number, a = 0, text = '') {
    if (this.fx.length >= 370) this.fx.splice(0, 30)
    this.fx.push({ kind, x: p.x, y: p.y, color, r, t, full: t, a, text })
  }
  sparks(p: Point, color: string, n = 7) {
    for (let i = 0; i < n; i++)
      this.effect('spark', p, color, 10 + rand(45), 0.18 + rand(0.28), rand(tau))
  }
  field(kind: Field['kind'], p: Point, r: number, t: number, power = 0) {
    this.fields.push({ kind, x: p.x, y: p.y, r, t, full: t, power })
  }
  spawn(kind: number, pos?: Point, elite = false) {
    const r = this.run,
      f = foes[kind]
    let q = pos
    if (!q) {
      for (let i = 0; i < 16; i++) {
        q = offset(this.p, rand(tau), 238 + rand(129))
        within(q)
        if (dist(this.p, q) > 215) break
      }
      if (!q || dist(this.p, q) < 182) q = { x: 0, y: this.p.y > 0 ? -300 : 300 }
    }
    // Lock health at spawn, so a rising threat never restores a wounded enemy.
    const hp = f.hp * (1 + r.pressure * (kind === 5 || kind === 10 ? 0.26 : 2.7)) * (elite ? 2.8 : 1)
    const e = {
      ...q,
      id: ++this.serial,
      kind,
      hp,
      max: hp,
      v: f.v * (1 + rand(0.16)),
      r: f.r * (elite ? 1.25 : 1),
      face: 1,
      stopped: 0,
      sigilAt: 0,
      wet: 0,
      burn: 0,
      mark: false,
      cool: 1 + rand(0.8),
      flash: 0,
      born: 0.32,
      elite,
    }
    this.enemies.push(e)
    return e
  }
  closest(p: Point, range = 345) {
    let best: Enemy | undefined
    for (const e of this.enemies) {
      if (e.hp <= 0 || e.born > 0) continue
      const d = dist(e, p)
      if (d <= range) {
        range = d
        best = e
      }
    }
    return best
  }
  shoot(from: Point, to: Point, power: number, target?: Enemy, paper = false) {
    const bad = !target
    this.shots.push({
      x: from.x,
      y: from.y,
      target,
      v: bad ? 134 : paper ? 385 : 495,
      a: angle(from, to),
      time: bad ? 4 : 0.88,
      power,
      bad,
      hits: new Set(),
      paper,
    })
  }
  beam(a: number, mult: number) {
    const p = this.p
    this.effect('beam', p, red, 752, 0.28, a)
    for (const e of this.enemies) {
      const dir = angle(p, e) - a
      if (Math.cos(dir) > 0 && Math.abs(Math.sin(dir) * dist(p, e)) < e.r + 12) {
        this.deal(e, this.damage * mult, red)
      }
    }
  }
  deal(e: Enemy, n: number, c: string, crit = false) {
    if (e.hp <= 0 || this.closing) return
    const r = this.run
    if (e.wet > 0 && this.g[1] === 3) n *= 1.25
    if (this.g[0] === 4 && dist(e, this.p) < r.radius) n *= 1.15
    if (this.g[0] === 8 && dist(e, this.p) < r.radius) n *= 1.2
    if (e.elite || e === this.boss) n *= 1 + 0.25 * r.items[12]
    if ((r.skills.reach || r.items[13]) && dist(e, this.p) < r.radius)
      n *= 1 + (r.bonuses.domain / 100) * r.rank('reach') + 0.2 * r.items[13]
    if (crit) {
      n *= 2 + 0.5 * r.items[10] + Math.max(0, r.crit + (r.rev >= 70 ? 0.25 : 0) - 1)
      this.stop = Math.max(0.022, this.stop)
    }
    // Two completed ticket checks are required even with a high damage build.
    if (e.kind === 10 && this.required) {
      n = Math.min(n, e.hp - (this.tickets === 0 ? e.max * 0.5 : 1))
      if (n <= 0) return
    }
    e.hp -= n
    e.flash = 0.08
    // Aggregate simultaneous burns, familiar hits and blade damage per target.
    let joined = false
    for (let j = this.fx.length - 1; j >= 0; j--) {
      const f = this.fx[j]
      if (f.kind === 'number' && f.a === e.id && f.t > 0.32) {
        f.text = (crit || f.r > 15 ? '✦' : '') + (Number(f.text.replace('✦', '')) + Math.ceil(n))
        if (crit) {
          f.color = gold
          f.r = 21
        }
        joined = true
        break
      }
    }
    if (!joined)
      this.effect(
        'number',
        { x: e.x + rand(28) - 14, y: e.y - foes[e.kind].size * 0.7 },
        crit ? gold : c,
        crit ? 21 : 15,
        0.52,
        e.id,
        (crit ? '✦' : '') + Math.ceil(n),
      )
    this.sparks(e, c, crit ? 7 : 3)
    if (e.hp > 0) {
      this.sound('hit')
      return
    }
    r.kills++
    if (e === this.boss) {
      this.closing = 2.5
      this.shake = 12
      this.stop = 0.12
      this.sound('seal')
      this.effect('seal', e, gold, 160, 2.5)
      this.shots.length = 0
      this.fields.length = 0
      this.sparks(e, gold, 65)
      this.say('黄金关押 · ' + foes[e.kind].name, 2.5)
      this.gate = undefined
      this.lane = undefined
      for (const l of this.loot) r.earn(l.value)
      this.loot = []
      r.earn(150)
      return
    }
    r.progress++
    if (r.skills.fang && ++r.drained >= 12) {
      r.heal(3)
      r.drained = 0
    }
    if (this.g[3] === 9 && r.kills % 10 === 0) {
      r.earn(4)
      r.heal(3)
    }
    this.sound('kill')
    this.sparks(e, '#b4c9cd', 10)
    this.loot.push({
      x: e.x,
      y: e.y,
      value: (e.elite ? 5 : e.kind === 3 ? 2 : 1) + Math.floor(Math.random() + 0.35 * r.items[6]),
      t: 0,
    })
    if (this.g[3] === 2 && Math.random() < 0.3) this.field('fire', e, 62, 2.5, 0.68)
    if (this.g[1] === 5 && r.kills % 5 === 0) this.extra = Math.min(4, this.extra + 1)
  }
  private fireBonus(e: Enemy) {
    return this.run.skills.lotus && e.stopped > 0 ? 2 : 1
  }
  area(p: Point, r: number, mult: number, c: string, knock = 0, fire = false) {
    this.effect('ring', p, c, r, 0.37)
    for (const e of this.enemies)
      if (e.hp > 0 && dist(p, e) < r + e.r) {
        this.deal(e, this.damage * mult * (fire ? this.fireBonus(e) : 1), c)
        if (knock && e !== this.boss) {
          Object.assign(e, offset(e, angle(p, e), knock))
          within(e)
        }
      }
  }
  hit(e: Enemy, s: Shot) {
    const r = this.run
    if (s.paper) {
      this.deal(e, s.power, gold)
      return
    }
    const crit = Math.random() < r.crit + (r.rev >= 70 ? 0.25 : 0)
    if (this.g[1] === 3) e.wet = 2
    if (this.g[1] === 11) e.stopped = Math.max(e.stopped, 0.3)
    if (this.g[1] === 9 && Math.random() < 0.3) this.deal(e, s.power * 2, violet)
    if (this.g[1] === 1) e.mark = true
    this.deal(e, s.power * (1 - 0.35 * r.items[20]), r.hero ? cyan : '#fff6db', crit)
    if (crit && r.skills.thunder && this.thunderCD <= 0) {
      this.thunderCD = 0.8
      this.lightning()
    }
    if (this.g[1] === 1 && e !== this.boss && e.hp < e.max * 0.25) this.deal(e, e.max, red)
    if (this.g[1] === 2 && ++e.burn >= 3) {
      e.burn = 0
      this.area(e, 85, 1.8, cyan, 0, true)
    }
  }
  revive(n: number) {
    const r = this.run
    if (this.closing) return
    r.rev += n * r.revivalRate
    if (r.rev >= 100) {
      r.rev = 40
      r.hp = Math.max(1, r.hp * 0.5)
      this.shake = 12
      this.hurt = 0.7
      this.say('复苏失控 · 当前生命减半')
      this.sound('skill')
      this.area(this.p, 950, 9, red, 62)
    }
  }
  take(n: number, source: string) {
    if (this.iframes > 0 || this.closing || this.over) return
    const r = this.run
    this.iframes = 0.72
    if (this.shields > 0) {
      this.shields--
      if (r.skills.counter) this.area(this.p, 140, 3, violet, 42)
      this.effect('ring', this.p, gold, 59, 0.32)
      this.sound('calm')
      return
    }
    this.hurt = 0.4
    this.shake = 5
    this.sound('ouch')
    const loss = ((n * 25) / (25 + r.armor)) * (1 + 0.2 * r.items[17]) * (r.rev >= 70 ? 1.3 : 1)
    r.hp -= loss
    this.effect('number', this.p, red, 21, 0.55, 0, '−' + Math.ceil(loss))
    if (r.hp <= 0 && this.g[3] === 7 && !this.mirror) {
      this.mirror = true
      r.hp = r.max / 2
      this.iframes = 2
      this.say('鬼镜碎裂 · 死亡已替换')
      this.sound('bell')
      return
    }
    if (r.hp <= 0) {
      r.hp = 0
      this.end(false, source)
      return
    }
    if (r.skills.counter) this.area(this.p, 140, 3, violet, 42)
    if (this.g[3] === 4) {
      this.cd.dash = 0
      this.area(this.p, 176, 2.6, violet, 41)
    }
    if (this.g[3] === 11) this.area(this.p, 125, 0.8, violet, 80)
    this.revive(4)
  }
  end(success: boolean, cause = '') {
    this.over = true
    this.won = success
    this.reason = cause
    this.sound(success ? 'bell' : 'fail')
  }
  action(key: Command, x = 0, y = 0) {
    if (this.upgrading || this.cd[key] > 0 || this.closing || this.over) return
    if ((key === 'dash' && this.dash) || (key === 'skill' && this.still > 0)) return
    const r = this.run,
      p = this.p
    if (key === 'calm') {
      if (r.rev < 1) return
      this.cd.calm = 12
      r.rev = Math.max(0, r.rev - 35)
      this.still = calmDuration
      this.sound('calm')
      this.effect('ring', p, ice, 120, 0.66)
      this.say('压制复苏 · 停攻 ' + calmDuration + ' 秒', calmDuration)
      return
    }
    if (key === 'skill') {
      const target =
        r.hero === 0 ? this.closest(p, scarLength) : r.hero === 3 ? this.priority() : undefined
      if ((r.hero === 0 || r.hero === 3) && !target) {
        this.say('附近没有目标', 0.65)
        return
      }
      this.cd.skill = this.skillMax
      this.cast = 0.52
      const duration = r.base.duration
      this.sound(r.hero === 2 ? 'bell' : 'skill')
      this.shake = 4
      if (r.hero === 0) {
        this.scar = { ...p, a: angle(p, target!), left: duration, width: r.skills.blood ? 78 : 42 }
        this.strikeLine(this.scar, 42, 5)
      } else if (r.hero === 1) {
        this.field('ritual', p, 116, duration, 1.2)
        this.effect('ring', p, cyan, 230, 0.55)
      } else if (r.hero === 2) {
        this.clock = { ...p, r: 190, left: duration }
        this.area(p, this.clock.r, 4, gold, 26)
      } else {
        this.pursuit = { id: target!.id, left: duration, next: 0 }
        this.deliver(target!)
      }
      if (r.skills.frost) this.chill()
      this.revive(11)
      return
    }
    const danger =
      this.fields.some((f) => f.kind === 'danger' && f.t < 0.32 && dist(f, p) < f.r) ||
      this.shots.some((s) => s.bad && dist(s, p) < 48) ||
      this.enemies.some((e) => e.hp > 0 && dist(e, p) < e.r + 24)
    const v = Math.hypot(x, y)
    if (v > 0.1) this.dir = { x: x / v, y: y / v }
    else if (
      Math.abs(p.x + this.dir.x * dashDistance) > edge ||
      Math.abs(p.y + this.dir.y * dashDistance) > edge
    )
      this.dir = { x: -this.dir.x, y: -this.dir.y }
    if (Math.abs(this.dir.x) > 0.1) this.face = Math.sign(this.dir.x)
    this.dash = { from: { ...p }, t: 0, distance: 0, sample: 0, sliced: [], perfect: danger }
    this.cd.dash = this.dashMax * (danger ? 0.45 : 1)
    this.iframes = Math.max(this.iframes, danger ? 0.52 : 0.38)
    if (danger) {
      r.perfect++
      this.perfect = 0.38
      this.say('完美瞬身', 0.85)
    }
    this.sound('dash')
    if (r.skills.flame) this.field('fire', p, 96, 4, 0.75)
    if (r.skills.lotus) this.chill()
    if (this.g[2] === 5) this.field('decoy', p, 36, 3)
    if (this.g[2] === 7) {
      this.field('decoy', p, 33, 2.4)
      this.area(p, 104, 2.3, ice)
    }
    this.revive(2.5)
  }
  private dashStep(dt: number) {
    const d = this.dash!,
      p = this.p
    d.t = Math.min(1, d.t + dt / dashDuration)
    if (d.t > 1 - 1e-8) d.t = 1
    const travel = dashDistance * d.t ** 2 * (3 - 2 * d.t)
    const start = { ...p }
    p.x = d.from.x + this.dir.x * travel
    p.y = d.from.y + this.dir.y * travel
    within(p)
    // Sample by distance, even when several trail points fall within one physics step.
    const segment = dist(start, p)
    while (d.sample < 8 && d.sample * trailSpacing <= d.distance + segment) {
      const i = d.sample++
      const fraction = segment ? (i * trailSpacing - d.distance) / segment : 0
      const q = { x: start.x + (p.x - start.x) * fraction, y: start.y + (p.y - start.y) * fraction }
      this.effect('ghost', q, ice, this.face, 0.19, angle(start, p))
      if (this.g[2] === 2 && i % 2 === 0) this.field('fire', q, 38, 4, 0.45)
      if (this.g[2] === 1)
        for (const e of this.enemies)
          if (e.hp > 0 && !d.sliced.includes(e.id) && dist(q, e) < 38) {
            d.sliced.push(e.id)
            e.mark = true
            this.deal(e, this.damage * 2, gold)
          }
    }
    d.distance += segment
    if (d.t < 1) return
    this.dash = undefined
    this.landing = 0.15
    this.land(d.perfect)
  }
  private land(perfect: boolean) {
    const r = this.run,
      p = this.p
    if (this.g[2] === 0) this.area(p, 105, 1.5, red, 72)
    if (this.g[2] === 3) {
      this.field('water', p, 92, 3)
      r.heal(3)
    }
    if (this.g[2] === 4) this.shields = Math.max(this.shields, Math.min(2, this.shields + 1))
    if (this.g[2] === 6) {
      for (const e of this.enemies) if (dist(e, p) < 150) e.stopped = 1.6
      this.effect('ring', p, gold, 150, 0.4)
    }
    if (this.g[2] === 8) this.letters(6)
    if (this.g[2] === 9) this.area(p, 121, 1.8, violet, 45)
    if (this.g[2] === 11) {
      this.clearShots(154)
      r.heal(4)
    }
    this.sparks(p, ice, 12)
    if (perfect) {
      if (this.g[2] === 10) this.area(p, 1500, 3, violet)
      this.area(p, 169, 1.9, ice, 20)
      this.sound('bell')
    }
  }
  paper(i: number) {
    return offset(this.p, this.time * 2 + (i * tau) / this.friends, 51)
  }
  private clearShots(radius: number) {
    this.shots = this.shots.filter((s) => !s.bad || dist(s, this.p) > radius)
    this.effect('ring', this.p, ice, radius, 0.42)
  }
  private letters(n: number, mult = 1) {
    const targets = this.enemies
      .filter((e) => e.hp > 0 && dist(e, this.p) < 360)
      .sort((a, b) => dist(a, this.p) - dist(b, this.p))
    if (!targets.length) return
    for (let i = 0; i < n; i++)
      this.shoot(
        offset(this.p, (tau * i) / n, 36),
        targets[i % targets.length],
        this.damage * mult,
        targets[i % targets.length],
        true,
      )
  }
  private lightning() {
    const used = new Set<Enemy>()
    let from = this.p
    for (let i = 0; i < 4; i++) {
      let target: Enemy | undefined,
        range = i ? 174 : 345
      for (const e of this.enemies) {
        if (e.hp <= 0 || e.born > 0 || used.has(e)) continue
        const d = dist(from, e)
        if (d < range) {
          range = d
          target = e
        }
      }
      if (!target) break
      used.add(target)
      this.effect('arc', from, ice, range, 0.28, angle(from, target))
      this.deal(target, this.damage * (this.run.skills.thunder ? 2 : 1.3), ice)
      from = target
    }
  }
  private chill() {
    for (const e of this.enemies) if (dist(this.p, e) < 175 + e.r) e.stopped = Math.max(2, e.stopped)
    this.area(this.p, 175, 2.4, ice)
    this.effect('frost', this.p, ice, 175, 0.7)
  }
  get seals() {
    return this.run.skills.aegis ? 4 : this.run.skills.seal ? 2 : 0
  }
  talisman(i: number) {
    return offset(this.p, this.time * 3.1 + (tau * i) / this.seals, 84)
  }
  private strikeLine(origin: Point & { a: number }, width: number, power: number) {
    const x = Math.cos(origin.a),
      y = Math.sin(origin.a)
    this.effect('beam', origin, red, scarLength, 0.26, origin.a)
    for (const e of this.enemies) {
      const dx = e.x - origin.x,
        dy = e.y - origin.y
      const along = x * dx + y * dy
      if (e.born <= 0 && along >= 0 && along <= scarLength && Math.abs(x * dy - y * dx) < width + e.r) {
        this.deal(e, this.damage * power, red)
      }
    }
  }
  private inClock(p: Point) {
    return this.clock && dist(p, this.clock) <= this.clock.r
  }
  private priority() {
    let target: Enemy | undefined
    for (const e of this.enemies) {
      if (e.hp > (target?.hp ?? 0) && e.born <= 0 && dist(this.p, e) <= 345) target = e
    }
    return target
  }
  private deliver(target: Enemy) {
    const cast = this.pursuit!
    cast.id = target.id
    cast.next = 1
    for (const side of [-1, 1])
      this.shoot(offset(this.p, (side * Math.PI) / 2, 32), target, this.damage * 1.7, target, true)
    if (this.run.skills.express) this.shoot(this.p, target, this.damage * 1.7, target, true)
    this.effect('ring', target, violet, 42, 0.32)
  }
  private triggers(dt: number) {
    const r = this.run
    this.thunderCD -= dt
    if (this.scar && (this.scar.left -= dt) <= 1e-8) {
      this.strikeLine(this.scar, this.scar.width, 3)
      this.sound('cut')
      this.scar = undefined
    }
    if (this.clock && (this.clock.left -= dt) <= 1e-8) {
      if (r.skills.chime) {
        this.area(this.clock, this.clock.r, 4, gold)
        this.sound('bell')
      }
      this.clock = undefined
    }
    const cast = this.pursuit
    if (cast) {
      if ((cast.left -= dt) <= 1e-8) this.pursuit = undefined
      else if ((cast.next -= dt) <= 1e-8) {
        cast.next = 1
        const target =
          this.enemies.find((e) => e.id === cast.id && e.hp > 0 && dist(this.p, e) <= 345) ??
          this.priority()
        if (target && this.still <= 0) this.deliver(target)
      }
    }
    for (let j = 0; j < this.seals; j++) {
      const at = this.talisman(j)
      for (const e of this.enemies) {
        if (e.hp > 0 && e.born <= 0 && this.time >= e.sigilAt && dist(e, at) < e.r + 16) {
          e.sigilAt = this.time + 0.32
          this.deal(e, this.damage * 0.9, gold)
        }
      }
    }
  }
  private periodic() {
    const r = this.run,
      p = this.p
    this.tick++
    if (r.items[14] && this.tick % 16 === 0) r.heal(3 * r.items[14])
    if (this.still <= 0 && r.skills.mail && this.tick % 6 === 0) {
      this.letters(3, 0.9)
      if (r.skills.retinue) this.letters(this.friends, 2)
    }
    if (r.skills.aegis && this.tick % 18 === 0 && this.shields < 3) this.shields++
    if (this.g[0] === 7 && this.tick % 8 === 0) {
      this.clearShots(r.radius)
      r.heal(3)
    }
    if (this.g[0] === 9 && this.tick % 4 === 0) this.area(p, r.radius, 1.6, violet)
    if (this.g[0] === 11 && this.tick % 2 === 0) {
      let target: Enemy | undefined
      for (const e of this.enemies)
        if (e.hp > 0 && dist(p, e) < r.radius && e.hp > (target?.hp ?? 0)) target = e
      if (target) this.deal(target, this.damage * 2, violet)
    }
    if (this.g[3] === 10 && this.tick % 12 === 0) this.field('decoy', p, 33, 3)
    if (this.g[3] === 3 && this.tick % 10 === 0) r.heal(3)
    if (r.rev >= 70 && this.tick % 6 === 0) this.area(p, 172, 1.65, red, 12)
    for (const e of this.enemies) {
      if (e.hp <= 0) continue
      if (dist(e, p) < r.radius) {
        if (this.g[0] === 6 && this.tick % 6 === 0) e.stopped = 1
        if (this.g[0] === 2) this.deal(e, this.damage * 0.58 * this.fireBonus(e), cyan)
        if (this.g[0] === 1 && this.tick % 4 === 0) e.mark = true
        if (this.g[0] === 3) e.wet = 1
      }
      if (e.mark && this.g[3] === 1 && this.tick % 8 === 0) {
        e.mark = false
        this.effect('slash', e, red, 52, 0.25)
        this.deal(e, this.damage * 5, red)
      }
      for (const f of this.fields)
        if (dist(e, f) < f.r + e.r) {
          if (f.kind === 'water') e.wet = 1
          if (f.kind === 'fire' || f.kind === 'ritual')
            this.deal(e, f.power * this.damage * this.fireBonus(e), cyan)
        }
    }
  }
  private terminal(dt: number) {
    const r = this.run,
      b = this.boss
    if (b && b.hp <= b.max / 2 && !this.phase2) {
      this.phase2 = true
      b.v *= 1.34
      this.spawn(8, undefined, true)
      this.nextLane = Math.min(this.nextLane, 2)
    }
    if (!this.gate && (this.nextGate -= dt) <= 0 && this.left > 3) {
      let q = offset(this.p, rand(tau), 132)
      if (Math.abs(q.x) > 465 || Math.abs(q.y) > 465)
        q = offset(this.p, angle(this.p, { x: 0, y: 0 }), 132)
      const duration = this.phase2 ? 2.45 : 3
      this.gate = { ...q, left: duration, full: duration }
      this.nextGate = b ? 6 : 10
      this.sound('bus')
      if (b) this.spawn(8, offset(b, 0, 26))
    }
    if (this.gate && (this.gate.left -= dt) <= 0) {
      if (this.atStop) {
        this.tickets++
        r.earn(12)
        r.heal(7)
        this.sound('bell')
        this.say(this.tickets === 2 && b ? '已验两票 · 可以关押' : '验票通过 · 黄金 +12')
        this.area(this.gate, 171, 3, cyan, 46)
      } else {
        this.take(22, '错过末班车')
        this.say('未能验票 · 等待下次停车')
      }
      this.gate = undefined
    }
    if (this.over || this.closing) return
    if (
      (r.wave === 7 || r.wave === 9 || this.phase2) &&
      !this.gate &&
      !this.lane &&
      this.nextGate > 2.2 &&
      (this.nextLane -= dt) <= 0
    ) {
      this.lane = { y: this.p.y, left: 1.45 }
      this.nextLane = b ? 2.6 : 5
      this.sound('knock')
    }
    if (this.lane && (this.lane.left -= dt) <= 0) {
      // A counter triggered by taking damage can seal the boss and clear this.lane.
      const y = this.lane.y
      this.lane = undefined
      if (Math.abs(y - this.p.y) < 56) this.take(20, '鬼域车道')
      this.effect('beam', { x: -600, y }, red, 1250, 0.31)
    }
  }
  private director(dt: number) {
    const r = this.run,
      w = r.wave
    // Brief flanking groups teach movement before damage scales up.
    if (w === 1 && this.time >= [10, 22, 33][this.ambush]) {
      const n = ++this.ambush
      if (n === 1) this.say('鬼奴逼近 · 使用技能')
      for (let i = 0; i < n + 1; i++) this.spawn(1)
    }
    if ((this.spawnCD -= dt) <= 0 && this.enemies.length < 160) {
      const pool = [
        [0, 0, 0, 0, 4],
        [0, 0, 1, 4, 0],
        [0, 0, 1, 2, 4],
        [0, 1, 2, 3, 0, 4],
        [0, 1, 2, 0, 4],
        [6, 6, 0, 1, 6, 4],
        [6, 6, 7, 6, 1, 4],
        [6, 7, 8, 0, 6, 9],
        [6, 9, 1, 8, 7, 6, 4],
        [6, 7, 0, 6, 1, 9],
      ][w - 1]
      const group =
        w % 5 === 0 ? 2 : w === 1 && this.time < 12 ? 1 : 2 + Number(w >= 3 && Math.random() < 0.65)
      for (let i = 0; i < group; i++)
        this.spawn(
          pool[Math.floor(rand(pool.length))],
          undefined,
          w >= 2 && Math.random() < 0.022 * Math.min(4, w),
        )
      this.spawnCD =
        (w % 5 === 0
          ? this.phase2
            ? 1.45
            : 2.15
          : (w >= 6 ? 1.13 - (w - 6) * 0.05 : 1.23 - 0.077 * w) -
            (0.22 * this.time) / durations[w - 1]) /
        (1 + 0.2 * r.items[6] + r.count(2) * 0.25)
    }
    if (w >= 6) {
      this.terminal(dt)
      return
    }
    const b = this.boss
    if (!b) return
    if (!this.phase2 && b.hp <= b.max / 2) {
      this.phase2 = true
      b.v *= 1.55
      this.say('灯灭 · 叩门加急')
      this.spawn(3, undefined, true)
    }
    if ((this.knock -= dt) <= 0) {
      this.sound('knock')
      this.knocks++
      this.knock = this.phase2 ? 0.8 : 1.08
      this.effect('ring', b, red, 90, 0.53)
      if (this.knocks % 3 === 0) {
        this.field('danger', this.p, 85, 0.92, 28)
        this.say('叩门三响 · 离开红圈', 0.92)
        if (this.phase2)
          for (let i = 0; i < 4; i++)
            this.field('danger', offset(this.p, (i * tau) / 4 + this.time, 145), 61, 1.32, 21)
        this.knock = this.phase2 ? 2.15 : 3.25
      } else this.say(this.knocks % 3 === 1 ? '咚 · 一响' : '咚 · 二响', 0.7)
    }
  }
  private fight(dt: number) {
    const r = this.run,
      p = this.p
    this.attackCD -= dt
    this.paperCD -= dt
    if (this.attackCD <= 0 && this.still <= 0) {
      const e = this.closest(p)
      if (e) {
        this.attackCD = r.interval
        this.aim = angle(p, e)
        this.swing = 0.21
        if (!this.dash && this.pace < 0.12) this.face = e.x < p.x ? -1 : 1
        this.shoot(p, e, this.damage, e)
        this.count++
        if (r.skills.lightning && this.count % 4 === 0) this.lightning()
        if (this.g[1] === 6 && this.count % 4 === 0) {
          this.area(e, 100, 2, gold)
          for (const v of this.enemies) if (dist(v, e) < 100) v.stopped = 1
        }
        if (this.g[1] === 7 && this.count % 2 === 0) this.beam(angle(p, e), 1.35)
        if (this.g[1] === 8 && this.count % 3 === 0)
          this.shoot(offset(p, this.aim + 1, 31), e, this.damage * 2.2, e, true)
        if (this.g[1] === 10) this.shoot(offset(p, this.aim + 1, 31), e, this.damage * 0.6, e, true)
        this.sound('cut')
        if (this.count % 3 === 0) {
          if (this.g[1] === 0) this.beam(angle(p, e), 1.25)
          if (this.g[3] === 0)
            for (let i = 0; i < Math.floor(r.rev / 25); i++)
              this.beam(angle(p, e) + (i === 0 ? 0 : i % 2 === 1 ? 0.29 : -0.29), 1)
        }
      }
    }
    if (this.still <= 0 && this.paperCD <= 0 && this.friends) {
      this.paperCD = this.g[3] === 8 ? 0.702 : 1.08
      for (let i = 0; i < this.friends; i++) {
        const q = this.paper(i),
          e = this.closest(q, 242)
        if (e)
          this.shoot(
            q,
            e,
            this.damage * (this.g[3] === 5 ? 0.9 : 0.6) * (1 + 0.3 * r.items[11]),
            e,
            true,
          )
      }
    }
    for (const s of this.shots) {
      s.time -= dt
      if (s.target && s.target.hp > 0 && !s.hits.size) s.a = angle(s, s.target)
      const travel = dt * s.v * (s.bad && this.inClock(s) ? 0.4 : 1)
      s.x += Math.cos(s.a) * travel
      s.y += Math.sin(s.a) * travel
      if (s.bad) {
        if (dist(s, p) < 16) {
          this.take(s.power * this.enemyDamage, s.power === 11 ? '蒙面乘客的鬼雾' : '引雾尸的鬼雾')
          s.time = 0
        }
        continue
      }
      for (const e of this.enemies)
        if (e.hp > 0 && !s.hits.has(e.id) && dist(s, e) < e.r + 6) {
          s.hits.add(e.id)
          this.hit(e, s)
          if (s.paper || s.hits.size >= (r.hero === 0 ? 3 : 1) + r.items[9]) {
            s.time = 0
            break
          }
        }
    }
    this.shots = this.shots.filter((s) => s.time > 0)
  }
  private get enemyDamage() {
    return 1 + 0.2 * this.run.pressure
  }
  private moveEnemies(dt: number) {
    const p = this.p,
      r = this.run
    const bait = this.fields.find((f) => f.kind === 'decoy')
    const lamp = this.fields.find((f) => f.kind === 'ritual' && f.full - f.t < 2.5)
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i]
      e.flash -= dt
      e.wet -= dt
      e.born -= dt
      e.stopped -= dt
      if (e.born > 0 || e.hp <= 0 || e.stopped > 0) continue
      const lure = lamp && !e.elite && dist(e, lamp) < 230 ? lamp : undefined
      const q = e === this.boss ? p : (bait ?? lure ?? p),
        d = dist(e, q),
        a = angle(e, q)
      const slow =
        dist(p, e) < r.radius && this.g[0] === 10
          ? 0.55
          : e.wet > 0
            ? 0.68
            : dist(p, e) < r.radius
              ? this.g[0] === 0
                ? 0.8
                : r.rev >= 30
                  ? 0.85
                  : 1
              : 1
      e.face = e.x < q.x ? 1 : -1
      if (e.kind === 7 && d < 215 && (e.cool -= dt) <= 0) {
        e.stopped = 0.55
        this.field('danger', p, 58, 1.25, 16)
        e.cool = 4.45
        continue
      }
      if (e.kind === 9 && d < 245 && (e.cool -= dt) <= 0) {
        this.shoot(e, offset(p, a + Math.PI / 2, 27), 11)
        this.shoot(e, offset(p, a - Math.PI / 2, 27), 11)
        e.cool = 3.4
      }
      if (e.kind === 2 && d < 258) {
        if ((e.cool -= dt * slow) < 0) {
          this.shoot(e, p, 12)
          e.cool = 2.65
        }
      }
      if (((e.kind !== 2 && e.kind !== 9) || d > 175) && d > e.r + 5) {
        const clockRate = this.inClock(e) ? (e === this.boss ? 0.75 : 0.4) : 1
        const step =
          dt * e.v * slow * clockRate * (1 + 0.14 * r.pressure) * (e.kind === 6 && d < 105 ? 1.57 : 1)
        e.x += Math.cos(a) * step
        e.y += Math.sin(a) * step
      }
      if (e.kind === 4 && d < 55) {
        e.hp = 0
        this.field('danger', e, 75, 0.84, foes[4].hit)
        continue
      }
      if (dist(p, e) < e.r + 9)
        this.take(foes[e.kind].hit * this.enemyDamage * (e.elite ? 1.4 : 1), foes[e.kind].name)
      // Symmetric separation, capped crowd size and early axis rejection.
      for (let j = 0; j < i; j++) {
        const b = this.enemies[j],
          dx = e.x - b.x,
          dy = e.y - b.y,
          min = e.r + b.r
        if (Math.abs(dx) >= min || Math.abs(dy) >= min) continue
        const len = Math.sqrt(dx * dx + dy * dy) || 0.01
        if (len >= min) continue
        const f = ((min - len) * 0.28) / len
        b.x -= (dx || 0.01) * f
        b.y -= dy * f
        e.x += (dx || 0.01) * f
        e.y += dy * f
      }
      within(e)
    }
    this.enemies = this.enemies.filter((e) => e.hp > 0)
  }
  private movePlayer(dt: number, x: number, y: number) {
    const p = this.p,
      v = this.velocity,
      input = Math.hypot(x, y)
    const moving = input > 0.07
    const target = moving ? (this.run.speed * (this.still > 0 ? 0.6 : 1)) / Math.max(1, input) : 0
    const blend = 1 - Math.exp(-dt * (moving ? 21 : 32))
    // Keep tracking the stick during the dash. The new direction takes over at touchdown.
    v.x += (x * target - v.x) * blend
    v.y += (y * target - v.y) * blend
    if (!moving && Math.hypot(v.x, v.y) < 1) v.x = v.y = 0
    if (this.dash) this.dashStep(dt)
    else {
      if (moving) {
        this.dir.x = x / input
        this.dir.y = y / input
        if (Math.abs(v.x) > 14) this.face = Math.sign(v.x)
      }
      const dx = v.x * dt,
        dy = v.y * dt
      if (Math.abs(p.x + dx) > edge) v.x = 0
      if (Math.abs(p.y + dy) > edge) v.y = 0
      p.x += dx
      p.y += dy
      within(p)
      const speed = Math.hypot(v.x, v.y)
      this.pace = Math.min(1, speed / this.run.speed)
      this.stride += speed * dt * 0.1
    }
    const follow = 1 - Math.exp(-dt * 17)
    this.camera.x += (p.x - this.camera.x) * follow
    this.camera.y += (p.y - this.camera.y) * follow
  }
  private clearWave() {
    const r = this.run
    for (const l of this.loot) r.earn(l.value)
    this.loot = []
    this.reward = 20
    r.earn(this.reward)
    r.shop()
    this.end(true)
  }
  step(dt: number, x: number, y: number) {
    if (this.over || this.upgrading) return
    if (!this.boss && this.left <= 0) {
      this.clearWave()
      return
    }
    for (const f of this.fx) f.t -= dt
    this.fx = this.fx.filter((f) => f.t > 0)
    this.shake *= 0.86
    this.messageTime -= dt
    if (this.closing > 0) {
      if ((this.closing -= dt) <= 0) this.end(true)
      return
    }
    const p = this.p,
      r = this.run
    this.time += dt
    r.advance(dt)
    this.left -= dt
    this.cd.dash -= dt
    this.cd.calm -= dt
    this.cd.skill -= dt
    this.iframes -= dt
    this.hurt -= dt
    this.perfect -= dt
    this.still = this.still - dt < 1e-8 ? 0 : this.still - dt
    this.swing = Math.max(0, this.swing - dt)
    this.cast = Math.max(0, this.cast - dt)
    this.landing = Math.max(0, this.landing - dt)
    this.movePlayer(dt, x, y)
    this.revive(dt * 1.08)
    if (this.closing) return
    this.director(dt)
    if (this.over || this.closing) return
    for (const f of this.fields) {
      f.t -= dt
      if (f.kind === 'ritual' && f.t <= 0 && r.skills.wildfire) {
        this.area(f, f.r + 20, 3.5, cyan, 36, true)
        this.sparks(f, cyan, 14)
      }
      if (f.kind === 'danger' && f.t <= 0) {
        if (dist(f, p) < f.r)
          this.take(
            f.power * this.enemyDamage,
            f.power === 13 ? '腐囊爆裂' : f.power === 16 ? '红衣乘客' : '借声鬼的敲门声',
          )
        this.effect('burst', f, red, f.r, 0.35)
        this.sparks(f, red, 16)
        this.sound('ouch')
      }
    }
    if (this.over || this.closing) return
    this.fields = this.fields.filter((f) => f.t > 0)
    if ((this.pulse -= dt) <= 0) {
      this.periodic()
      this.pulse = 0.5
    }
    if (this.closing) return
    this.triggers(dt)
    if (this.closing) return
    this.moveEnemies(dt)
    if (this.over || this.closing) return
    this.fight(dt)
    this.loot = this.loot.filter((l) => {
      l.t += dt
      const d = dist(l, p)
      if (d < 15) {
        r.earn(l.value)
        this.sound('coin')
        return false
      }
      if (d < 131 * (1 + 0.65 * r.items[7]) || l.t > 6) {
        const f = Math.min(1, (dt * 385) / d)
        l.x += (p.x - l.x) * f
        l.y += (p.y - l.y) * f
      }
      return true
    })
    if (this.left <= 0 && !this.closing && !this.upgrading && !this.over) {
      if (this.boss)
        this.end(
          false,
          this.required
            ? '验票不足两次，报站鬼逃离了站台'
            : '超时，未能关押' + foes[this.boss.kind].name,
        )
      else this.clearWave()
    }
  }
}
