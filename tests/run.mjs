import assert from 'node:assert/strict'
import { Run } from '../src/run.ts'
import { World } from '../src/world.ts'
import { play } from './balance.mjs'

let seed = 78
Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
for (const role of [0, 1]) {
  const r = new Run(role)
  r.earn(125)
  r.shop()
  const id = r.base.gear + 1
  assert.equal(r.offers[0].id, id)
  assert(r.buy(0))
  assert(!r.buy(0))
  assert(r.pair(role))
  assert(!r.locked)
  assert.equal(r.gold, 90)
  const old = r.offers[1]
  old.locked = true
  r.refresh()
  assert.equal(r.offers[1], old)
  assert(!r.offers.some((o) => o.id === id))
  r.swap(2, id)
  assert.equal(r.gear[2], id)
  assert.equal(r.gear.filter((i) => i >= 0).length, 2)
  const loaded = Object.assign(new Run(), JSON.parse(JSON.stringify(r)))
  assert(loaded.pair(role))
  assert.equal(loaded.gold, 84)
  loaded.wave = 4
  const w = new World(loaded)
  assert.equal(loaded.rev, 85)
  w.revive(70)
  w.action('calm')
  assert.equal(loaded.rev, 85)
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
  assert.equal(w.p.x, 112)
  assert.equal(r.perfect, 1)
  w.action('dash', 1, 0)
  assert.equal(w.p.x, 112)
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
  assert.equal(restored.version, 2)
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
  const r = new Run(3, true)
  assert(r.pair(4) && r.locked && r.arrival === 6)
  r.wave = 7
  r.shop()
  r.hp = 1
  assert(r.prompt && r.accept(2))
  assert.equal(r.hp, r.max)
  r.next()
  const w = new World(r)
  assert.equal(w.shields, 4)
  assert.equal(w.friends, 4)
  w.action('skill')
  assert.equal(w.friends, 7)
}
{
  const r = new Run(0, true)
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
for (const role of [0, 1, 2, 3]) {
  const r = new Run(role)
  r.shop()
  assert.equal(r.offers[0].id, r.base.gear + 1)

  const wins = Array.from({ length: 5 }, (_, i) => play(role, i % 2 ? 0.65 : 1))
  console.log('Hero', role, 'consecutive waves survived per attempt:', wins)
  assert(wins.includes(10))
  const short = Array.from({ length: 2 }, () => play(role, 1, false, true))
  console.log('Direct to chapter 2:', short)
  assert(short.includes(5))
}
console.log('Passed shop, save, gear, combat, seal, and full run checks')
