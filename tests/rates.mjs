// Identical controller and standard fresh starts for every seed. No chapter shortcuts.
import { play } from './balance.mjs'
import { heroes } from '../src/data.ts'
import { writeFileSync } from 'node:fs'

const count = Number(process.argv[2] ?? 100)
const base = Number(process.argv[4] ?? 12000000)
if (!Number.isInteger(count) || count < 2 || count % 2 || count > 100000)
  throw new Error('Use an even sample size between 2 and 100000')
if (!Number.isInteger(base) || base < 0 || base + 400000 > 2 ** 32) throw new Error('Invalid seed range')
const rows = []
const rate = (passed, total) => `${passed} / ${total} (${((100 * passed) / total).toFixed(2)}%)`
const rand = Math.random
for (const [hero, { name }] of heroes.entries()) {
  let wins = 0
  for (let i = 0; i < count; i++) {
    const seed = base + hero * 100000 + i
    let state = seed
    Math.random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
    const mode = i % 2 === 0 ? 1 : 0.65
    const row = { name, seed, mode, choices: [], shops: [] }
    play(hero, mode, false, row)
    row.choices = row.choices.map((t) => +t.toFixed(2))
    row.pass = row.wins === 10
    if (row.pass) wins++
    rows.push(row)
  }
  console.log(name, rate(wins, count))
}
Math.random = rand
const failures = {}
for (const a of rows) {
  if (a.pass) continue
  const wave = a.log.at(-1)[0]
  failures[wave] = (failures[wave] ?? 0) + 1
}
const shops = rows.flatMap((r) => r.shops)
console.log(
  'Total:',
  rate(rows.filter((r) => r.pass).length, rows.length),
  'Failures by wave:',
  failures,
)
console.log('Shops with a piece:', rate(shops.filter((s) => s.piece !== null).length, shops.length))
console.log('Shops with a match:', rate(shops.filter((s) => s.match).length, shops.length))
console.log('Runs equipping a pair:', rate(rows.filter((r) => r.firstPair).length, rows.length))
if (process.argv[3]) writeFileSync(process.argv[3], JSON.stringify(rows))
