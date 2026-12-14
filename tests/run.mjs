import assert from 'node:assert/strict'
import { Run } from '../src/run.ts'
import { World, edge } from '../src/world.ts'
import { keys, recipes, draft, entry, talentInfo } from '../src/talents.ts'
import { supplies, partCount } from '../src/data.ts'
import { play } from './balance.mjs'

let seed = 78
Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
for (const role of [0, 1]) {
  const r = new Run(role)
  r.earn(125)
  r.shop()
  const id = r.base.gear + 1
  r.offers[0] = { id, locked: false, sold: false }
  assert(r.buy(0))
  assert(!r.buy(0))
  assert(r.pair(role))
  assert.equal(r.resonanceSlow, 30)
  assert.equal(r.gold, 67)
  const old = r.offers[1]
  old.locked = true
  r.refresh()
  assert.equal(r.offers[1], old)
  assert(!r.offers.some((o) => o.id === id))
  r.swap(2, id)
  assert.equal(r.gear[2], id)
  assert.equal(r.gear.filter((i) => i >= 0).length, 2)
  const loaded = Run.restore(JSON.parse(JSON.stringify(r)))
  assert(loaded.pair(role))
  assert.equal(loaded.gold, 55)
  loaded.wave = 4
  loaded.rev = 20
  const w = new World(loaded)
  assert.equal(loaded.rev, 20)
  w.revive(70)
  assert.equal(loaded.rev, 69)
  w.action('calm')
  assert.equal(loaded.rev, 34)
  loaded.rev = 99
  w.revive(2)
  assert.equal(loaded.rev, 40)
  assert.equal(loaded.hp, loaded.max / 2)
}
// The first restock uses the same rare equipment pool as every later one.
{
  const r = new Run()
  let pieces = 0,
    matched = 0
  for (let i = 0; i < 20000; i++) {
    r.roll()
    const ids = r.offers.map((o) => o.id)
    assert.equal(new Set(ids).size, 4)
    const rare = ids.filter((id) => id < partCount)
    assert(rare.length <= 1 && !ids.includes(0))
    pieces += rare.length
    if (rare.includes(1)) matched++
  }
  assert(pieces > 6600 && pieces < 7400)
  assert(matched > 40 && matched < 140)
  const held = { id: 6, sold: false, locked: true }
  r.offers[2] = held
  for (let i = 0; i < 200; i++) {
    r.roll()
    assert.equal(r.offers[2], held)
    assert.equal(r.offers.filter((o) => o.id < partCount).length, 1)
  }
}
for (let i = 0; i < 6; i++) {
  const r = new Run()
  const [a, b, c, d] = [2 * i, 2 * i + 1, (2 * i + 2) % 12, (2 * i + 3) % 12]
  r.owned = [a, b, c, d]
  r.gear = [a, c, -1, -1]
  assert.equal(r.revivalRate, 1)
  r.swap(2, b)
  assert.equal(r.revivalRate, 0.7)
  r.swap(3, d)
  assert.equal(r.resonanceSlow, 50)
  assert.equal(r.revivalRate, d === 3 ? 0.275 : 0.5)
  r.gear = [a, b, -1, -1]
  r.swap(1, c)
  assert.equal(r.revivalRate, 1)
}
{
  const r = new Run(),
    w = new World(r)
  r.rev = 99
  w.revive(5)
  assert.equal(r.hp, r.max / 2)
  assert.equal(r.rev, 40)
  w.action('calm')
  w.action('calm')
  assert.equal(r.rev, 5)
  w.field('danger', w.p, 85, 0.18, 28)
  w.action('dash', 1, 0)
  assert.equal(w.p.x, 0)
  assert.equal(r.perfect, 1)
  w.action('dash', -1, 0)
  for (let n = 0; n < 10; n++) {
    const before = w.p.x
    w.step(1 / 60, 0, 0)
    assert(w.p.x > before && w.p.x - before < 17)
    assert(w.camera.x > 0 && w.camera.x < w.p.x)
  }
  assert.equal(w.p.x, 112)
  assert(!w.dash)
  for (let n = 0; n < 20; n++) w.step(1 / 60, 0, 0)
  assert.equal(r.hp, r.max / 2)
}
{
  const r = new Run()
  r.wave = 5
  const w = new World(r)
  w.left = 0.01
  w.step(1 / 60, 0, 0)
  assert(w.over && !w.won)
  const other = new World(r)
  other.deal(other.boss, 1e5, '#fff')
  assert(other.closing > 0 && !other.won)
  for (let i = 0; i < 160; i++) other.step(1 / 60, 0, 0)
  assert(other.over && other.won)
}
for (let slot = 0; slot < 4; slot++)
  for (let piece = 0; piece < 12; piece++) {
    const r = new Run(piece % 4)
    r.gear = [-1, -1, -1, -1]
    r.gear[slot] = piece
    const w = new World(r)
    for (let i = 0; i < 540; i++) {
      if (i % 150 === 0) w.action('dash', 0, 1)
      if (i === 250) w.take(10, 'test')
      w.step(1 / 60, 1, 0)
      assert(Number.isFinite(r.hp + r.rev + w.damage + w.p.x))
    }
  }

{
  const r = new Run(1)
  r.wave = 3
  delete r.version
  r.offers = [5, 6, 11, 14].map((id) => ({ id, locked: true, sold: false }))
  const restored = Run.restore(JSON.parse(JSON.stringify(r)))
  assert.equal(restored.version, 5)
  assert.deepEqual(restored.decisions, [-1])
  assert.deepEqual(
    restored.offers.map((o) => o.id),
    [5, 12, 17, 20],
  )
  assert.deepEqual(Run.restore(JSON.parse(JSON.stringify(restored))).offers, restored.offers)
}
{
  const r = new Run(2)
  r.wave = 2
  assert(!r.accept(0))
  r.shop()
  assert(r.prompt && r.accept(0))
  assert.equal(r.gold, 120)
  assert(!r.prompt && !r.accept(1))
  r.next()
  assert.equal(new World(r).enemies.filter((e) => e.elite).length, 3)
  r.wave = 7
  r.shop()
  assert(r.accept(1))
  assert.equal(r.max, r.base.hp - 25)
  assert.equal(r.hp, r.max)
  assert.equal(r.attack, r.base.attack * 1.25)
  assert.equal(r.interval, r.base.interval / 1.25)
  assert(!r.accept(2))
}
{
  const r = Run.restore({
    ...new Run(3),
    version: 4,
    wave: 6,
    arrival: 6,
    decisions: [-1],
    gear: [9, 8, -1, -1],
    owned: [8, 9],
    items: [0, 3, 2, 1, 1, 1, 0, 0, 1],
    rev: 85,
  })
  assert(r.pair(4) && r.arrival === 6 && r.version === 5)
  const resumed = new World(r)
  resumed.restore({
    ...resumed.snapshot(),
    freeze: 4,
    reserve: 7,
    aftershock: 2,
    text: '旧提示',
    messageTime: 1,
  })
  assert(!('freeze' in resumed.snapshot()) && resumed.messageTime === 0)
  resumed.revive(10)
  assert.equal(r.rev, 92)
  resumed.action('calm')
  assert.equal(r.rev, 57)
  r.wave = 7
  r.shop()
  r.hp = 1
  assert(r.prompt && r.accept(2))
  assert.equal(r.hp, r.max)
  r.next()
  const w = new World(r)
  assert.equal(w.shields, 4)
  assert.equal(w.friends, 2)
  w.enemies[0].born = 0
  w.action('skill')
  assert.equal(w.friends, 2)
  assert.equal(w.pursuit.id, w.enemies[0].id)
}
{
  const r = new Run(0)
  r.wave = 10
  const w = new World(r)
  const ticket = (x) => {
    w.gate = { ...w.p, x, left: 0.001, full: 3 }
    w.step(1 / 60, 0, 0)
  }
  const hit = () => w.deal(w.boss, 1e6, '#fff')
  ticket(120)
  assert.equal(w.tickets, 0)
  hit()
  assert.equal(w.boss.hp, w.boss.max / 2)
  ticket(w.p.x)
  assert.equal(w.tickets, 1)
  hit()
  assert.equal(w.boss.hp, 1)
  ticket(w.p.x)
  assert.equal(w.tickets, 2)
  hit()
  assert(w.closing > 0 && !w.won)
  for (let i = 0; i < 160; i++) w.step(1 / 60, 0, 0)
  assert(w.won)
  const timeout = new World(r)
  timeout.left = 0.001
  timeout.step(1 / 60, 0, 0)
  assert(timeout.over && !timeout.won && timeout.reason.includes('验票'))
}

{
  const r = new Run(2),
    w = new World(r)
  for (let i = 0; i < 23; i++) w.deal(w.spawn(0), 1e4, '#fff')
  assert(!w.upgrading)
  for (let i = 0; i < 47; i++) w.deal(w.spawn(1), 1e4, '#fff')
  r.advance(17.99)
  assert(!w.upgrading)
  r.advance(0.01)
  assert(w.upgrading)
  const first = w.options()
  assert.equal(new Set(first).size, 3)
  const hp = r.hp,
    gold = r.gold
  w.step(1 / 60, 1, 0)
  w.action('dash', 1, 0)
  assert.deepEqual([r.hp, r.gold, w.time, w.p.x], [hp, gold, 0, 0])
  assert(!w.choose(3))
  assert(w.redraw() && !w.redraw())
  assert(!first.some((k) => w.options().includes(k)))
  const saved = JSON.parse(JSON.stringify(w.snapshot()))
  const loaded = new World(r)
  loaded.restore(saved)
  assert.deepEqual(loaded.options(), w.options())
  assert(!loaded.redraw())
  assert(loaded.choose(1))
  assert(!loaded.choose(1))
  assert(!loaded.upgrading && r.progress === 46)
  r.advance(29.99)
  assert(!loaded.upgrading)
  r.advance(0.01)
  assert(loaded.upgrading)
  assert.equal(loaded.options().length, 3)
  assert(loaded.choose(0))
  assert.equal(r.level, 3)
  assert.equal(r.progress, 2)
  assert.equal(r.need, 64)
  assert.equal(r.nextPickAt, 81)
  assert.equal(r.gold, gold)
  assert(loaded.iframes > 0 && !loaded.upgrading)
  r.level = 19
  assert.equal(r.need, 180)
}
for (let hero = 0; hero < 4; hero++) {
  const skills = {}
  for (let level = 1; level < 48; level++) {
    const first = draft(hero, skills, level)
    const second = draft(hero, skills, level, first)
    assert.equal(new Set([...first, ...second]).size, 6)
    for (const id of [...first, ...second]) {
      const t = entry(id)
      assert((skills[id] || 0) < t.limit)
      assert(t.hero === undefined || (hero === t.hero && level >= 3))
      assert(!t.needs || t.needs.every((x) => skills[x]))
    }
    if (level === 3) assert(first.some((k) => entry(k).hero === hero))
    const pick = first[0]
    skills[pick] = (skills[pick] || 0) + 1
  }
}
for (const recipe of recipes) {
  const skills = Object.fromEntries(recipe.needs.map((k) => [k, 1]))
  const hand = draft(1, skills, 4)
  assert(hand.includes(recipe.id))
}
{
  const r = new Run(1)
  r.gold = 500
  r.hp = 10
  assert(!r.service('heal'))
  r.shop()
  assert.equal(r.hp, 10)
  assert.equal(r.price(0), 58)
  assert.equal(r.cost, 12)
  assert.equal(r.treatmentCost, 32)
  assert(r.service('heal'))
  assert.equal(r.hp, 50)
  assert.equal(r.treatmentCost, 52)
  assert(r.service('heal') && r.service('heal'))
  assert(!r.service('heal') && r.hp === r.max)
  assert(r.service('ward') && r.service('ward') && !r.service('ward'))
  assert.equal(r.gold, 500 - 32 - 52 - 72 - 56)
  r.next()
  const w = new World(r)
  assert.equal(w.shields, 2)
  r.shop()
  assert.equal(r.wards, 0)
  assert.equal(r.treatmentCost, 37)
  assert.equal(r.price(0), 70)
  assert.equal(r.cost, 14)
  r.gold = 0
  r.hp = 1
  assert(!r.service('ward') && !r.service('heal') && !r.buy(0) && !r.refresh())
  assert.equal(r.hp, 1)
  const old = Run.restore({ ...r, version: 2, items: [0, 3, 2, 1, 1, 1, 0, 0, 1], kills: 300 })
  assert.equal(old.version, 5)
  assert.equal(old.items.length, supplies.length)
  assert.equal(old.items[2], 2)
  assert(!old.ready)
  assert(Number.isFinite(old.attack + old.max))
}
{
  const r = new Run()
  r.wave = 10
  const w = new World(r)
  w.shoot(w.p, w.boss, 10, w.boss)
  w.shots[0].hits.add(44)
  const save = JSON.parse(JSON.stringify(w.snapshot()))
  const resume = new World(r)
  resume.restore(save)
  assert.equal(resume.boss, resume.enemies[0])
  assert.equal(resume.shots[0].target, resume.boss)
  assert(resume.shots[0].hits.has(44))
}
for (const hero of [0, 1, 2, 3]) {
  const r = new Run(hero)
  r.gold = 5000
  r.shop()
  for (let id = 1; id < supplies.length; id++) {
    r.offers = [{ id: id + partCount, locked: false, sold: false }]
    assert(r.buy(0))
    assert.equal(r.items[id], 1)
  }
  r.next()
  const w = new World(r)
  for (const k of keys) if (entry(k).hero == null || entry(k).hero === hero) r.skills[k] = 1
  for (let i = 0; i < 800; i++) {
    if (w.upgrading) {
      w.options()
      w.choose(0)
    }
    if (i % 120 === 0) {
      w.action('skill')
      w.action('dash', 1, 0)
    }
    w.step(1 / 60, 0, 1)
    assert(
      Number.isFinite(
        w.damage + r.hp + r.max + r.speed + r.interval + r.crit + w.skillMax + w.dashMax + w.friends,
      ),
    )
  }
  assert(w.friends >= 3 && w.seals === 4)
  assert(r.kills > 5)
}
for (const role of [0, 1, 2, 3]) {
  const r = new Run(role)
  assert.equal(r.wave, 1)
  assert.equal(r.arrival, 1)
  assert.equal(r.gold, 0)
  assert.deepEqual(r.owned, [r.base.gear])
  const wins = Array.from({ length: 10 }, (_, i) => play(role, i % 2 ? 0.65 : 1))
  console.log('Hero', role, 'consecutive waves survived per attempt:', wins)
  assert(wins.includes(10))
}

// All four special shop trade-offs are shown only from wave three, and can only be bought once.
{
  const r = new Run()
  r.gold = 9000
  r.shop()
  for (let i = 0; i < 60; i++) {
    r.roll()
    assert(r.offers.every((o) => !supplies[o.id - partCount]?.penalty && o.id !== partCount))
  }
  r.wave = 3
  for (let i = 17; i <= 20; i++) {
    const offer = { id: i + partCount, sold: false, locked: false }
    r.offers = [{ ...offer }]
    assert(r.buy(0))
    r.offers = [{ ...offer }]
    assert(!r.buy(0))
  }
  for (let i = 0; i < 50; i++) {
    r.roll()
    assert(r.offers.every((o) => o.id < partCount + 17))
  }
  r.next()
  const w = new World(r)
  assert.equal(w.friends, 3)
  assert.equal(r.armor, 14)
  assert.equal(w.skillMax, r.base.cd * 0.7)
  assert.equal(r.attack, r.base.attack * 1.35)
  assert.equal(r.speed, r.base.speed * 0.88)
  assert.equal(r.interval, r.base.interval / 0.85)
}
{
  const r = new Run()
  const w = new World(r)
  r.progress = 23
  r.advance(39.99)
  w.left = 0.001
  w.deal(w.enemies[0], 1000, '#fff')
  assert(w.upgrading)
  w.options()
  w.choose(0)
  w.step(1 / 60, 0, 0)
  assert(w.won && r.store && r.level === 2)
  r.next()
  const second = new World(r)
  assert(!second.rerolled && r.level === 2)
}
// V3 saves keep pending cards, the wave's redraw and the relative progress of unfinished drafts.
{
  const old = new Run()
  old.version = 3
  old.elapsed = 12
  old.progress = 6
  delete old.nextPickAt
  const partial = Run.restore(old)
  assert.equal(partial.progress, 12)
  assert(!partial.ready)
  old.progress = 12
  const loaded = Run.restore(old)
  const w = new World(loaded)
  const battle = JSON.parse(JSON.stringify(w.snapshot()))
  battle.cards = ['heart', 'stride', 'doll']
  battle.rerolled = true
  battle.p = { x: 123, y: 277 }
  for (const key of ['camera', 'pace', 'velocity', 'stride', 'swing', 'cast', 'landing'])
    delete battle[key]
  w.restore(battle)
  assert.deepEqual(w.camera, w.p)
  assert.deepEqual(w.options(), battle.cards)
  assert(!w.redraw() && w.choose(0))
  assert.equal(loaded.hp, loaded.max)
  assert.equal(loaded.progress, 0)
  assert.equal(loaded.nextPickAt, 42)
  const copy = Run.restore(JSON.parse(JSON.stringify(loaded)))
  assert.equal(copy.nextPickAt, loaded.nextPickAt)
  assert.deepEqual(copy.skills, loaded.skills)
  w.step(1 / 60, 1, 0)
  assert(Number.isFinite(w.p.x + w.stride + w.camera.x + w.swing))
}
// The clock advances only in combat, never while choosing. Excess kills carry across waves.
{
  const r = new Run()
  r.advance(40)
  assert(!r.ready)
  r.progress = 1000
  const w = new World(r)
  for (let i = 0; i < 10; i++) w.step(1 / 60, 0, 0)
  assert.equal(r.elapsed, 40)
  w.options()
  assert(w.choose(0) && !w.upgrading)
  r.shop()
  r.next()
  const next = new World(r)
  assert(!next.upgrading && r.progress === 976)
  r.advance(30)
  assert(next.upgrading)
  r.level = 15
  next.options()
  assert(next.choose(0))
  assert.equal(r.nextPickAt - r.elapsed, 48)
}
// The same card gains power without requiring another pick. Health gains preserve missing HP.
{
  const r = new Run()
  r.skills = { force: 1, haste: 1, focus: 1, plate: 1, heart: 2, reach: 1, stride: 1, insight: 1 }
  r.hp = r.max - 7
  const w = new World(r)
  const stats = () => [
    r.attack,
    1 / r.interval,
    r.crit,
    r.max,
    r.armor,
    r.speed,
    r.radius,
    1 / w.skillMax,
    1 / w.dashMax,
  ]
  const early = stats(),
    mob = w.enemies[0]
  assert.equal(talentInfo('force', r.bonuses), '伤害 +6% → 18%')
  r.advance(200)
  assert(stats().every((s, i) => s > early[i]))
  assert.equal(r.hp, r.max - 7)
  assert.equal(talentInfo('force', r.bonuses), '伤害 +12% → 18%')
  assert(w.spawn(mob.kind).max > mob.max && mob.max === 31)
  const direct = Run.restore({ ...new Run(2), version: 4, wave: 6, arrival: 6 })
  assert.deepEqual(direct.bonuses, r.bonuses)
  assert.equal(direct.elapsed, 0)
  const middle = stats()
  r.advance(200)
  const late = stats()
  assert(late.every((s, i) => s > middle[i]))
  assert.equal(talentInfo('force', r.bonuses), '伤害 +18%')
  assert.equal(r.hp, r.max - 7)
  r.advance(100)
  assert.deepEqual(stats(), late)
}
// The terminal can be cleared by a counter at the exact instant the red lane lands.
{
  const r = new Run()
  r.wave = 10
  r.skills.counter = 1
  const w = new World(r)
  w.tickets = 2
  w.boss.hp = 1
  w.boss.y = w.p.y - 60
  w.lane = { y: w.p.y, left: 0.001 }
  w.step(1 / 60, 0, 0)
  assert(w.closing > 0 && !w.lane)
}
// Skills never grant invulnerability. A failed aimed cast spends nothing.
for (let role = 0; role < 4; role++) {
  const r = new Run(role)
  const w = new World(r)
  if (role === 0 || role === 3) {
    w.action('skill')
    assert.equal(w.cd.skill, 0)
    assert.equal(r.rev, 0)
  }
  for (const e of w.enemies) e.born = 0
  w.action('skill')
  assert.equal(w.cd.skill, [10, 11, 13, 12][role])
  assert.equal(w.iframes, 0)
  w.action('skill')
  assert.equal(r.rev, 11)
  const resume = new World(r)
  resume.restore(JSON.parse(JSON.stringify(w.snapshot())))
  for (const k of ['scar', 'clock', 'fields', 'pursuit']) assert.deepEqual(resume[k], w[k])
  resume.take(12, 'test')
  assert(r.hp < r.max)
  r.gear[3] = 6
  r.items[18] = 1
  r.skills.insight = 3
  assert(w.skillMax >= r.base.duration + 2)
}
function arena(role) {
  const w = new World(new Run(role))
  w.enemies = []
  w.attackCD = w.spawnCD = w.paperCD = w.pulse = 50
  const add = (x, y, hp = 1000, elite = false) =>
    Object.assign(w.spawn(0, { x, y }, elite), { born: 0, hp })
  const step = (n) => {
    for (let i = 0; i < n; i++) w.step(1 / 60, 0, 0)
  }
  return { w, add, step }
}
{
  const { w, add, step } = arena(0)
  const near = add(90, 0),
    far = add(200, 0),
    side = add(180, 84),
    behind = add(-150, 0)
  w.run.skills.blood = 1
  w.action('skill')
  assert.equal(near.hp, 1000 - w.damage * 5)
  assert.equal(far.hp, near.hp)
  assert.equal(side.hp, 1000)
  w.p.y = 120
  step(38)
  assert(w.scar)
  step(1)
  assert(!w.scar)
  assert.equal(far.hp, 1000 - w.damage * 8)
  assert.equal(side.hp, 1000 - w.damage * 3)
  assert.equal(behind.hp, 1000)
}
{
  const { w, add, step } = arena(1)
  const normal = add(130, 0),
    elite = add(130, 70, 1000, true)
  w.run.skills.wildfire = 1
  w.action('skill')
  const lamp = w.fields[0]
  assert.equal(lamp.t, 6)
  w.p.x = 270
  step(1)
  assert(normal.x < 130 && elite.x > 130)
  lamp.t = 3.4
  const x = normal.x
  step(1)
  assert(normal.x > x)
  lamp.t = 0.001
  step(1)
  assert(normal.hp < 1000 && w.fields.length === 0)
}
{
  const { w, add, step } = arena(2)
  const inner = add(160, 0),
    outer = add(280, 0)
  w.run.skills.chime = 1
  w.action('skill')
  assert.equal(w.clock.left, 4)
  const x = inner.x
  step(1)
  assert(x > inner.x && x - inner.x < (280 - outer.x) * 0.5)
  assert.equal(outer.hp, 1000)
  const hp = inner.hp
  w.clock.left = 0.001
  step(1)
  assert(!w.clock && inner.hp < hp && outer.hp === 1000)
}
{
  const { w, add, step } = arena(3)
  const weak = add(120, 0),
    strong = add(0, 180, 3000)
  add(400, 0, 5000)
  w.action('skill')
  assert.equal(w.pursuit.id, strong.id)
  assert.equal(w.shots.length, 2)
  assert(w.shots.every((s) => s.target === strong))
  strong.hp = 0
  step(60)
  assert.equal(w.pursuit.id, weak.id)
  w.action('calm')
  step(60)
  assert.equal(w.shots.length, 0)
  step(300)
  assert(!w.pursuit)
}
// A bell field slows hostile shots locally. An active boss is still moving and executing mechanics.
{
  const { w, step } = arena(2)
  w.action('skill')
  w.shoot({ x: 140, y: 0 }, w.p, 10)
  w.shoot({ x: 300, y: 0 }, w.p, 10)
  step(1)
  assert(Math.abs((140 - w.shots[0].x) / (300 - w.shots[1].x) - 0.4) < 1e-6)
  const r = new Run(2)
  r.wave = 10
  const b = new World(r)
  b.boss.born = 0
  b.lane = { left: 0.001, y: b.p.y }
  const y = b.boss.y
  b.action('skill')
  b.step(1 / 60, 0, 0)
  assert(b.boss.y > y && r.hp < r.max && !b.lane)
}
// An express delivery adds exactly one shot to each of the seven volleys.
{
  const { w, add, step } = arena(3)
  add(0, 130, 1e5)
  w.run.skills.express = 1
  let letters = 0
  const shoot = w.shoot.bind(w)
  w.shoot = (...args) => {
    letters++
    shoot(...args)
  }
  w.action('skill')
  step(420)
  assert.equal(letters, 21)
}
// Calm disallows fresh attacks, but not movement or defensive dodges.
{
  const r = new Run(3)
  const w = new World(r)
  r.rev = 50
  w.action('calm')
  assert.equal(w.still, 2)
  assert.equal(r.rev, 15)
  w.action('skill')
  assert.equal(w.cd.skill, 0)
  w.action('dash', 1, 0)
  for (let i = 0; i < 119; i++) w.step(1 / 60, 0, 0)
  assert.equal(w.p.x, 112)
  assert(w.still > 0 && w.count === 0 && w.shots.length === 0)
  w.step(1 / 60, 0, 0)
  assert(w.still === 0 && w.count === 1)
  w.action('skill')
  assert(w.cd.skill > 0)
}
// Acceleration, release and turning during a dash, plus a save halfway through a path hit.
{
  const w = new World(new Run())
  w.step(1 / 60, 1, 0)
  const initial = w.velocity.x
  assert(initial > 0 && initial < w.run.speed)
  w.step(1 / 60, 1, 0)
  assert(w.velocity.x > initial)
  const speed = w.velocity.x
  w.step(1 / 60, 0, 0)
  assert(w.velocity.x > 0 && w.velocity.x < speed)
  for (let i = 0; i < 12; i++) w.step(1 / 60, 0, 0)
  assert.equal(w.velocity.x, 0)
  const from = w.p.x
  w.run.gear[2] = 1
  w.enemies = []
  w.spawnCD = w.attackCD = 10
  const enemy = w.spawn(3, { x: from + 50, y: 0 })
  w.action('dash', 1, 0)
  for (let i = 0; i < 5; i++) w.step(1 / 60, 0, 1)
  assert(Math.abs(w.p.x - from - 56) < 1e-6 && w.p.y === 0)
  assert.equal(enemy.hp, enemy.max - w.damage * 2)
  const resume = new World(Run.restore(JSON.parse(JSON.stringify(w.run))))
  resume.restore(JSON.parse(JSON.stringify(w.snapshot())))
  for (let i = 0; i < 5; i++) resume.step(1 / 60, 0, 1)
  assert.equal(resume.enemies[0].hp, enemy.hp)
  assert.equal(resume.p.x, from + 112)
  assert.equal(resume.p.y, 0)
  resume.step(1 / 60, 0, 1)
  assert(resume.p.y > 2)
}
{
  const r = new Run()
  r.gear[2] = 3
  r.hp -= 10
  const w = new World(r)
  w.p.x = edge - 12
  w.action('dash', 1, 0)
  for (let i = 0; i < 9; i++) w.step(1 / 60, 0, 0)
  assert.equal(r.hp, r.max - 10)
  assert.equal(w.fx.filter((f) => f.kind === 'ghost').length, 1)
  w.step(1 / 60, 0, 0)
  assert.equal(w.p.x, edge)
  assert.equal(r.hp, r.max - 7)
  assert.equal(w.fields.filter((f) => f.kind === 'water' && f.x === edge).length, 1)
}
console.log('Passed growth, save, motion, skill, shop, gear, combat, seal, and full run checks')
