// Run the regular balance bot without editing the run or skipping any wave.
// Each attempt has its own seed, independent of the number or order of other runs.
import { play } from './balance.mjs'
import { heroes } from '../src/data.ts'
import { writeFileSync } from 'node:fs'

const count = Number(process.argv[2] ?? 100)
if (!Number.isInteger(count) || count < 2 || count % 2) throw new Error('Use an even sample size >= 2')
const rows = []
const rate = (passed, total) => `${passed} / ${total} (${((100 * passed) / total).toFixed(2)}%)`
const rand = Math.random
for (const second of [false, true]) {
  const n = second ? count / 2 : count
  for (const [hero, { name }] of heroes.entries()) {
    const attempts = []
    for (let i = 0; i < n; i++) {
      const seed = 12000000 + Number(second) * 1000000 + hero * 100000 + i
      let state = seed
      Math.random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
      const mode = i % 2 === 0 ? 1 : 0.65
      const row = { name, second, seed, mode, choices: [] }
      play(hero, mode, false, second, row)
      row.choices = row.choices.map((t) => +t.toFixed(2))
      row.pass = row.wins === (second ? 5 : 10)
      attempts.push(row)
      rows.push(row)
    }
    console.log(second ? '6–10' : '1–10', name, rate(attempts.filter((a) => a.pass).length, n))
  }
  const route = rows.filter((a) => a.second === second)
  const passed = route.filter((a) => a.pass)
  const failures = {}
  for (const a of route) {
    if (a.pass) continue
    const wave = a.log.at(-1)[0]
    failures[wave] = (failures[wave] ?? 0) + 1
  }
  console.log('Total:', rate(passed.length, route.length), 'Failures by wave:', failures)
  if (passed.length)
    console.log('Mean picks per win:', passed.reduce((s, a) => s + a.choices.length, 0) / passed.length)
}
Math.random = rand
if (process.argv[3]) writeFileSync(process.argv[3], JSON.stringify(rows))
