// These IDs are saved in the player's run. Keep the IDs stable across releases.
// One row per four seconds of combat. Card text and combat use the same rounded bonuses.
export const growth = Array.from({ length: 101 }, (_, stage) => {
  const scale = 0.5 + stage / 100
  const percent = (n: number) => Math.round(n * scale * 10) / 10
  return {
    force: percent(12),
    haste: percent(15),
    focus: percent(9),
    heart: Math.round(16 * scale),
    plate: Math.round(4 * scale),
    stride: percent(9),
    dash: percent(10),
    reach: Math.round(20 * scale),
    domain: percent(8),
    insight: percent(12),
  }
})
type Bonuses = (typeof growth)[number]
function describe(b: Bonuses, cap = growth[100]) {
  const gain = (n: number, max: number, unit = '%') => n + unit + (n < max ? ' → ' + max + unit : '')
  return {
    force: '伤害 +' + gain(b.force, cap.force),
    haste: '攻速 +' + gain(b.haste, cap.haste),
    focus: '普攻暴击率 +' + gain(b.focus, cap.focus),
    heart: '生命上限 +' + gain(b.heart, cap.heart, '') + '，同量回血',
    plate: '护甲 +' + gain(b.plate, cap.plate, ''),
    stride: '移速 +' + gain(b.stride, cap.stride) + '，瞬身冷却缩短 ' + gain(b.dash, cap.dash),
    reach: '鬼域半径 +' + gain(b.reach, cap.reach, '') + '，域内增伤 ' + gain(b.domain, cap.domain),
    insight: '技能冷却缩短 ' + gain(b.insight, cap.insight),
  }
}
const initial = describe(growth[0])
export type Art = {
  name: string
  art: number
  info: string
  limit: number
  hero?: number
  needs?: readonly string[]
}
export const talents = {
  force: { name: '血印', art: 0, info: initial.force, limit: Infinity },
  haste: { name: '疾袭', art: 1, info: initial.haste, limit: Infinity },
  focus: { name: '洞察', art: 15, info: initial.focus, limit: Infinity },
  heart: { name: '养魂', art: 4, info: initial.heart, limit: Infinity },
  plate: { name: '金身', art: 5, info: initial.plate, limit: Infinity },
  stride: { name: '缩地', art: 14, info: initial.stride, limit: 3 },
  reach: { name: '扩域', art: 11, info: initial.reach, limit: Infinity },
  insight: { name: '回响', art: 2, info: initial.insight, limit: 3 },
  lightning: {
    name: '引雷',
    art: 3,
    info: '每 4 次普攻引雷，连击最多 4 个目标，每个受到 130% 伤害',
    limit: 1,
  },
  seal: { name: '巡夜符', art: 10, info: '召出 2 枚绕身飞符，触碰敌人造成 90% 伤害', limit: 1 },
  frost: { name: '寒潮', art: 9, info: '施术时冻住身边的敌人 2 秒，造成 240% 伤害', limit: 1 },
  flame: { name: '引魂灯', art: 8, info: '瞬身后在原地留下鬼火，持续灼烧 4 秒', limit: 1 },
  doll: { name: '纸傀', art: 12, info: '额外召出 2 名常驻纸人，自动追敌', limit: 1 },
  mail: { name: '索命信', art: 13, info: '每 3 秒寄出 3 封追踪鬼信，每封造成 90% 伤害', limit: 1 },
  fang: { name: '饮血', art: 6, info: '每击溃 12 只鬼奴，回复 3 点生命', limit: 1 },
  counter: {
    name: '反照',
    art: 11,
    info: '受到攻击时震退周围敌人，造成 300% 伤害。护盾抵挡也生效',
    limit: 1,
  },
  thunder: {
    name: '五雷正法',
    art: 3,
    info: '普攻暴击也会引雷，冷却 0.8 秒。雷击伤害升至 200%',
    limit: 1,
    needs: ['lightning', 'focus'],
  },
  lotus: {
    name: '业火冰莲',
    art: 9,
    info: '瞬身也能触发寒潮，被冻住的目标受到双倍火焰伤害',
    limit: 1,
    needs: ['frost', 'flame'],
  },
  retinue: {
    name: '百鬼送信',
    art: 13,
    info: '索命信齐射时，每名纸人再寄一封双倍伤害的鬼信',
    limit: 1,
    needs: ['doll', 'mail'],
  },
  aegis: {
    name: '金符护体',
    art: 10,
    info: '飞符增加至 4 枚，每 9 秒补一层护盾，最多补至 3 层',
    limit: 1,
    needs: ['seal', 'counter'],
  },
  blood: {
    name: '重瞳',
    art: 0,
    info: '每 3 次普攻，向目标两侧额外射出两道贯穿血光',
    limit: 1,
    hero: 0,
  },
  wildfire: {
    name: '双生鬼火',
    art: 8,
    info: '引火时在脚下再点燃一片鬼火，两片火海伤害可叠加',
    limit: 1,
    hero: 1,
  },
  chime: {
    name: '丧钟二响',
    art: 2,
    info: '停摆 4 秒后，再次震击全场，造成 600% 伤害',
    limit: 1,
    hero: 2,
  },
  express: {
    name: '加急投递',
    art: 12,
    info: '寄信期间，每秒额外发出 3 封双倍伤害的鬼信',
    limit: 1,
    hero: 3,
  },
} as const satisfies Record<string, Art>
export type Talent = keyof typeof talents
export const keys = Object.keys(talents) as Talent[]
export const entry = (id: Talent): Art => talents[id]
export function talentInfo(id: Talent, bonuses: Bonuses) {
  return id in initial ? describe(bonuses)[id as keyof typeof initial] : entry(id).info
}
export const recipes = keys
  .filter((k) => entry(k).needs)
  .map((k) => ({ id: k, needs: entry(k).needs as readonly Talent[] }))
export const category = (id: Talent) =>
  entry(id).needs ? '融合' : entry(id).hero != null ? '专属' : entry(id).limit === 1 ? '异能' : '强化'
export const tones = { 融合: '#ffbd55', 专属: '#ff9081', 异能: '#cbb1ff', 强化: '#75dcc8' }
export type Skills = Partial<Record<Talent, number>>
const sample = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)]
// One offer per completed recipe, then guide builds toward missing components.
// The three new cards never overlap the cards just discarded.
export function draft(hero: number, skills: Skills, level: number, previous: Talent[] = []) {
  const result: Talent[] = []
  const allowed = (k: Talent) => {
    const t = entry(k)
    if (previous.includes(k) || result.includes(k)) return false
    if (t.hero != null && (t.hero !== hero || level < 3)) return false
    if (t.needs && !t.needs.every((x) => skills[x as Talent])) return false
    return (skills[k] ?? 0) < t.limit
  }
  const add = (pool: readonly Talent[]) => {
    const choices = pool.filter(allowed)
    if (choices.length && result.length < 3) result.push(sample(choices))
  }
  add(recipes.map((r) => r.id))
  if (level === 3 || Math.random() < 0.24) add(keys.filter((k) => entry(k).hero === hero))
  const partners = recipes.flatMap((r) =>
    r.needs.some((k) => skills[k]) ? r.needs.filter((k) => !skills[k]) : [],
  )
  if (Math.random() < 0.7) add(partners)
  if (!result.length) add(keys.filter((k) => category(k) === '异能'))
  if (
    !result.some((k) =>
      [
        'force',
        'haste',
        'lightning',
        'doll',
        'mail',
        'blood',
        'wildfire',
        'express',
        'chime',
        'thunder',
        'retinue',
        'seal',
      ].includes(k),
    )
  )
    add(['force', 'haste', 'lightning', 'doll', 'mail', 'seal'])
  if (level === 1) add(['heart', 'stride', 'plate'])
  else if (result.length < 2) add(['plate', 'heart', 'stride', 'counter', 'fang'])
  for (let j = 0; j < 3; j++) add(keys)
  return result
}
