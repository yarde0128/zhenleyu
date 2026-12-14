import { World } from '../src/world.ts'
import { partCount } from '../src/data.ts'
import { Run } from '../src/run.ts'
export function play(role, mode = 1, verbose = false, summary) {
  const run = new Run(role)
  let wins = 0,
    log = []
  for (let wave = run.wave; wave <= 10; wave++) {
    const w = new World(run)
    for (let i = 0; i < 5700 && !w.over; i++) {
      if (w.upgrading) {
        summary?.choices.push(run.elapsed)
        const picks = w.options()
        const preferred = run.hp < run.max * 0.45 ? ['heart', 'fang'] : []
        const index = picks.findIndex((k) => preferred.includes(k))
        w.choose(index >= 0 ? index : 0)
        continue
      }
      let a = w.time * 0.7
      const b = w.boss
      if (b)
        a =
          Math.atan2(b.y - w.p.y, b.x - w.p.x) +
          Math.max(0.2, Math.min(2.3, 1.57 - (Math.hypot(w.p.x - b.x, w.p.y - b.y) - 110) / 80))
      else if (Math.hypot(w.p.x, w.p.y) > 350) a = Math.atan2(-w.p.y, -w.p.x)
      let x = Math.cos(a) * mode,
        y = Math.sin(a) * mode
      if (mode && w.gate) {
        const d = Math.hypot(w.p.x - w.gate.x, w.p.y - w.gate.y)
        if (d > 46) {
          x = (w.gate.x - w.p.x) / d
          y = (w.gate.y - w.p.y) / d
        } else {
          x = 0
          y = 0
        }
      }
      if (mode && w.lane && Math.abs(w.lane.y - w.p.y) < 64) y = w.p.y < 0 ? 1 : -1
      if (mode && w.closest(w.p, 135)) w.action('skill')
      if (mode && run.rev > 91) w.action('calm')
      if (
        mode &&
        w.fields.some(
          (f) => f.kind === 'danger' && f.t < 0.26 && Math.hypot(w.p.x - f.x, w.p.y - f.y) < f.r,
        )
      )
        w.action('dash', x, y)
      w.step(1 / 60, x, y)
    }
    if (!w.over) throw new Error('Simulation exceeded the wave limit')
    const record = [
      wave,
      Math.ceil(run.hp),
      run.kills,
      run.gold,
      run.level,
      Math.floor(w.time),
      w.reason,
    ]
    log.push(record)
    if (!w.won) break
    wins++
    if (wave === 10) break
    if (wave === 5) run.shop()
    if (summary) {
      const piece = run.offers.find((o) => o.id < partCount)
      summary.shops.push({
        wave,
        piece: piece?.id ?? null,
        match: !!piece && run.owned.includes(piece.id ^ 1),
      })
    }
    if (run.prompt) run.accept(-1)
    if (run.hp < run.max * 0.55) run.service('heal')
    if (run.owned.length < 4) run.buy(0)
    for (const n of [2, 3]) run.buy(n)
    if (run.hp < run.max * 0.8) run.service('heal')
    if (run.gold > 100) run.service('ward')
    if (summary && run.bond.length) summary.firstPair ??= wave
    run.next()
  }
  if (summary) Object.assign(summary, { wins, log })
  if (verbose) console.log(log)
  return wins
}
if (import.meta.main)
  for (const hero of [0, 1, 2, 3])
    for (const mode of [1])
      console.log(
        hero,
        mode,
        Array.from({ length: 5 }, (_, i) => play(hero, mode, i === 0)),
      )
