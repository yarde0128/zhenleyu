import { World } from '../src/world.ts'
import { Run } from '../src/run.ts'
export function play(role, mode = 1, verbose = false, second = false) {
  const run = new Run(role, second)
  let wins = 0,
    log = []
  for (let wave = run.wave; wave <= 10; wave++) {
    const w = new World(run)
    for (let i = 0; i < 5700 && !w.over; i++) {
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
    const record = [wave, Math.ceil(run.hp), run.kills, run.gold, Math.floor(w.time), w.reason]
    log.push(record)
    if (!w.won) break
    wins++
    if (wave === 10) break
    if (wave === 5) run.shop()
    if (run.prompt) run.accept(-1)
    for (const n of [0, 2, 3, 1]) run.buy(n)
    run.next()
  }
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
