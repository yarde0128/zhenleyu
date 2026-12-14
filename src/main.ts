import {
  keys as talentIds,
  talents,
  talentInfo,
  entry,
  category,
  recipes,
  tones,
  type Talent,
} from './talents.ts'
import './style.css'
import {
  partCount,
  pieceArt,
  heroes,
  foes,
  pieces,
  pairs,
  slots,
  slotFull,
  supplies,
  waves,
  chapter,
} from './data.ts'
import { files, notes, records, bargains, debrief, inscription } from './case.ts'
import { Run } from './run.ts'
import { World, calmDuration, type Command } from './world.ts'
import { capturePose, draw, resize, ready } from './render.ts'
import { audio } from './audio.ts'
import { icon } from './icons.ts'
import logo from '../assets/logo.webp'
const el = (id: string) => document.getElementById(id)!
const app = el('app'),
  overlay = el('overlay'),
  stage = el('stage')
let route = 0
type Scene = 'dossier' | 'title' | 'select' | 'play' | 'shop' | 'result'
let scene: Scene = 'title',
  modal = '',
  selection = 0,
  world: World,
  run: Run
let notify = 0,
  selectionBusy = false
function toast(s: string) {
  clearTimeout(notify)
  el('toast').textContent = s
  el('toast').className = 'show'
  notify = window.setTimeout(() => (el('toast').className = ''), 1800)
}
let lastRun: string | null = null
function get(key: string) {
  try {
    const raw = localStorage.getItem('zy1:' + key)
    if (key === 'run') lastRun = raw
    return JSON.parse(raw || 'null')
  } catch {
    return null
  }
}
function save(key: string, val: unknown) {
  try {
    // Do not let a late blur event overwrite another tab's more recent save.
    if (key === 'run' && localStorage.getItem('zy1:run') !== lastRun) {
      toast('存档已更新，请从主界面继续')
      return false
    }
    const raw = JSON.stringify(val)
    localStorage.setItem('zy1:' + key, raw)
    if (key === 'run') lastRun = raw
    return true
  } catch {
    if (key === 'run') toast('无法写入本地存档')
    return false
  }
}
const settings = get('settings') ?? { fx: true, music: true, shake: true, muted: false, swap: false }
const intel: number[] = get('intel') ?? []
const endings: number[] = get('endings') ?? []
const stats = get('stats') ?? { wins: 0, best: 0, kills: 0 }
function apply() {
  audio.music = settings.music && !settings.muted
  audio.fx = settings.fx && !settings.muted
  save('settings', settings)
  if (el('sound')) {
    el('sound').innerHTML = icon(settings.muted ? 'mute' : 'sound')
    el('sound').setAttribute('aria-label', settings.muted ? '开启声音' : '静音')
  }
  stage.classList.toggle('swap', settings.swap)
}
function btn(act: string, label: string, cls = '', aria = '') {
  return `<button data-a="${act}" class="${cls}" ${aria ? 'aria-label="' + aria + '"' : ''}>${label}</button>`
}
const primary = (a: string, label: string) => btn(a, `<i></i><span>${label}</span><i></i>`, 'primary')
const round = (a: string, s: string, id = a) => btn(a, icon(id), 'round', s)
const decor = (s: string) => `<div class="decor"><i></i>${s}<i></i></div>`
const stamp = (s: string) => `<span class="stamp">${s}</span>`
const coin = (s: number) => `<span class="gold">${icon('coin')}${s}</span>`
const pad = (s: number) => ('0' + s).slice(-2)
const clock = (n: number) => pad(Math.floor(n / 60)) + ':' + pad(Math.floor(n % 60))
const portrait = (i: number) =>
  `<div class="portrait ${i >= 9 ? 'urban' : ''}" style="background-position:${(i % 3) * 50}% ${Math.floor((i % 9) / 3) * 50}%"></div>`
const art = (n: number) =>
  `<span class="relic" style="background-position:${((n % 4) * 100) / 3}% ${(Math.floor(n / 4) * 100) / 3}%"></span>`
const badge = (i: number) =>
  `<span class="badge">${art(i < partCount ? pieceArt[i] : supplies[i - partCount].art)}</span>`
const specks = Array.from(
  { length: 43 },
  (_, i) =>
    `<b style="left:${(i * 479) % 100}%;bottom:${(i * 137) % 85}%;animation-delay:-${i * 1.77}s;animation-duration:${7 + (i % 11)}s"></b>`,
).join('')
function sceneTo(s: Scene, body: string) {
  closeModal()
  scene = s
  stage.dataset.scene = s
  app.innerHTML = body
  app.scrollTop = 0
  el('toast').className = ''
  audio.mode = s === 'play' ? (run.wave % 5 === 0 ? 2 : 1) : 0
}
function title() {
  const resume = get('run')
  sceneTo(
    'title',
    `<div class="dust">${specks}</div>
 <div class="tools"><button class="round" id="sound" data-a="sound" aria-label="静音">${icon('sound')}</button>${round('settings', '设置')}</div>
 <div class="mainmenu">
 <div class="titlegroup"><div class="titleart"><img src="${logo}" alt="镇夜录">${stamp('大昌市')}</div>
 <div class="saga">${decor('神秘复苏 · 第七通来电')}</div></div>
 <div class="startgroup">
 ${primary(resume ? 'resume' : 'new', resume ? '继续游戏' : '开始游戏')}
 <div class="links">${resume ? btn('new', icon('roll') + '新游戏') : ''}${btn('guide', icon('scroll') + '玩法指引')}${btn('book', icon('book') + '总部档案')}</div>
 </div></div>
 <div class="version">V 0.4.0　·　非官方同人</div>`,
  )
  apply()
}

function dossier(i = 0) {
  route = i
  const d = files[i]
  sceneTo(
    'dossier',
    `<section class="page casepage">
 <header class="row">${round('title', '返回', 'back')}<span>驭鬼者总部　/　事件档案</span>${round('guide', '玩法指引', 'scroll')}</header>
 <div class="d-tabs">${files.map((item, j) => btn('file' + j, '<b>0' + (j + 1) + '　' + item.title + '</b><small>' + item.waves + '</small>', j === i ? 'current' : '')).join('')}</div>
 <article class="filecard">
 <div class="filemeta"><span>${d.number}</span><span>${d.time}</span></div>
 <h2>${d.place}</h2>
 ${d.brief.map((line) => '<p>' + line + '</p>').join('')}
 <aside><b>行动指令</b>${d.order}</aside>
 </article>
 <div class="casefoot"><small>${i ? '直接从第六波出发，配发成套拼图及补给' : '第五波后可返回总部，或携带装备继续调查'}</small>
 ${primary('select', '选择驭鬼者')}</div></section>`,
  )
  audio.sound('phone')
}
function select() {
  sceneTo(
    'select',
    `<section class="choose page">
 <div class="row">${round('file' + route, '返回', 'back')}${decor('驭鬼者档案')}${round('guide', '玩法指引', 'scroll')}</div>
 <div class="agent">
 <div class="roles">${heroes.map((h, i) => btn('role' + i, portrait(i + 9) + '<b>' + h.name + '</b>', 'role')).join('')}</div>
 <div class="agent-art" id="preview"></div></div>
 <div id="roleinfo"></div>${primary('start', files[route].start)}</section>`,
  )
  role(selection)
}
function role(i: number) {
  selection = i
  const h = heroes[i]
  app.querySelectorAll('.role').forEach((b, j) => b.classList.toggle('selected', i === j))
  el('preview').innerHTML =
    `<div class="agent-ring"></div>${portrait(i + 9)}<aside>${h.name}<small>${h.role}</small></aside>`
  el('preview').style.setProperty('--t', h.color)
  el('roleinfo').innerHTML =
    `<h3>${h.style}</h3><p class="bio">${h.bio}</p><p class="skilltext"><b>${icon(h.icon)} ${h.skill}</b>　冷却 ${h.cd} 秒。${h.ability}</p><div class="row"><span>${icon('heart')} 生命 ${h.hp}</span><span>${icon('blade')} 攻击 ${h.attack}</span><span>${icon(pieces[h.gear].icon)} ${pieces[h.gear].name}</span></div>`
}
function dialog(key: string, name: string, html: string, footer = '') {
  resetInput()
  modal = key
  app.inert = true
  overlay.innerHTML = `<section class="panel" aria-modal="true" role="dialog" aria-label="${name}">${['paper', 'handover'].includes(key) ? '' : round('close', '关闭', 'close')}${decor(name)}<div class="content">${html}</div>${footer}</section>`
}
function closeModal() {
  resetInput()
  modal = ''
  app.inert = false
  overlay.innerHTML = ''
}
function back() {
  if (modal === 'upgrade') return
  if (modal === 'build' && scene === 'play' && world.upgrading) {
    showCards()
    return
  }
  if (modal === 'paper' || modal === 'handover') return
  if (scene === 'play' && modal && modal !== 'pause') {
    pause()
    return
  }
  if (modal) {
    closeModal()
    return
  }
  if (scene === 'play') pause()
  else if (scene === 'select') dossier(route)
  else if (scene === 'dossier' || scene === 'result') title()
}
function options() {
  const opts = [
    ['music', '背景乐'],
    ['fx', '战斗与界面音效'],
    ['shake', '画面震动'],
    ['swap', '左手施术 · 右手移动'],
  ]
  dialog(
    'settings',
    '游戏设置',
    opts
      .map(([k, n]) => btn('toggle:' + k, n + '<i></i>', 'switch ' + (settings[k] ? 'on' : '')))
      .join('') +
      (document.fullscreenEnabled
        ? btn(
            'screen',
            icon('expand') + (document.fullscreenElement ? '退出全屏' : '进入全屏'),
            'outline',
          )
        : '') +
      `<p class="note">${settings.muted ? '当前已静音，开启音效或音乐后解除。' : '进度保存在当前浏览器，暂停、升级或休整时自动存档。'}</p>`,
  )
}
function guide() {
  dialog(
    'guide',
    '玩法指引',
    `
 <h3>一 · 调查大昌市</h3><p>拖动${settings.swap ? '右' : '左'}侧屏幕移动，自动攻击最近敌人。共两章十波。普通波撑到倒计时结束，收集黄金购买补给。每次休整降低 16 点复苏，受伤后可付费治疗。第五波限时 75 秒，关押借声鬼后回满生命，可带着构筑继续调查或提前结案。</p>
 <h3>击溃升级</h3><p>战斗满 18 秒且击溃 24 只鬼奴后首次升级。之后每级多需 20 只，最多 180 只。两次选卡至少间隔 30 秒，以后每级再多 3 秒，最长 48 秒。超额击溃与等待时间跨波保留。战斗暂停时从三项中免费选一项，每波可以免费换一批。达到 3 级后，下一次升级会出现本角色的专属能力。集齐两项指定能力，后续升级可选融合技。键盘可按 1、2、3 选择。</p>
 <h3>属性成长</h3><p>战斗越久，鬼奴的生命、移速和伤害越高。八项基础强化也会逐渐增强，已选的每层都能成长。箭头左侧为当前每层效果，右侧为上限。战斗满 400 秒达到上限，直接进入第二章从一半强度开始。暂停、选卡和休整时不计时。</p>
 <h3>总部补给</h3><p>急救包一次恢复 40 生命，同场再次治疗多花 20 金。护身符每次提供下一波 1 层护盾，每场限购 2 次。商品价格随波次上涨，锁定可保留商品，不能锁定价格。点商品查看详情，刷新只更换未锁定商品。第三波起可能出现红框禁物，每种本局限购一次，红字是代价。</p>
 <h3>二 · 瞬身与技能</h3><p>沿移动方向瞬身，短暂无敌。贴近敌人或在红圈爆发前瞬身可触发反击，返还部分冷却。技能会增加 11 点复苏。听到第三次叩门，立刻离开红圈！</p>
 <h3>三 · 复苏与压制</h3><p>复苏随时间、受伤和施术上涨。30% 起增伤并减速敌人，70% 起伤害 +110%、暴击 +25%，受到的伤害也增加 30%。普攻暴击率超出 100% 的部分转为暴击倍率。复苏达到 100% 将震荡全场、当前生命减半，复苏回到 40%。点按「压制」降低 35 点。接下来 ${calmDuration} 秒无法普攻、施术或让纸人发起齐射，仍能移动和瞬身，场上已有的效果继续生效。</p>
 <h3>四 · 拼图与死机</h3><p>补给时点按「域、攻、影、核」切换装备。成对拼图带来共鸣，第四波起会让厉鬼死机，复苏锁定至 85%，稳定增伤 85%，免受复苏惩罚。失去组合将解除死机。</p>
 <h3>五 · 人皮纸</h3><p>第二波和第七波过后可以选一笔交易。签名后代价立即生效，无法反悔。是否签过字会影响最终的调查报告。</p>
 <h3>六 · 灵异公交</h3><p>第二章响起提示音时，沿青色箭头走入亮圈，留到倒计时结束。成功验票可回复 7 点生命并获得 12 黄金。红色车道出现时上下移动躲避。第十波限时 90 秒，须在这波验票两次，才能彻底压制报站鬼。验票失败会有下一次机会。</p>
 <h3>厉鬼拼图组合</h3>${pairList()}<h3>键盘操作</h3><p>WASD 或方向键移动，空格瞬身，E 施术，Q 压制，Esc 暂停。也可用鼠标拖动。</p>`,
  )
}
const pairList = () =>
  pairs
    .map(
      (p, i) =>
        `<p><b>${p.name}</b> · ${pieces[i * 2].name} + ${pieces[i * 2 + 1].name}<br>${p.effect}</p>`,
    )
    .join('')
function itemEffect(i: number) {
  const item = supplies[i]
  return item.info + (item.penalty ? '<span class="penalty">' + item.penalty + '</span>' : '')
}
const details = (i: number) =>
  `<div class="detail-title">${badge(i)}<h3>${pieces[i].name}</h3></div>` +
  pieces[i].effects.map((s, k) => `<p><b>${slots[k]}</b>　${s}</p>`).join('') +
  `<p class="bond">${pieces[i ^ 1].name} ＋ ${pieces[i].name} · ${pairs[i >> 1].name}<br>${pairs[i >> 1].effect}</p>`
function book(tab = 0) {
  const body = [
    '<h3>第七通来电</h3><p>《神秘复苏》世界观下的非官方同人支线。永安里事件、现场人员与行动记录均为本作虚构。</p>' +
      records
        .map(([k, v]) => '<details><summary>' + k + '</summary><p>' + v + '</p></details>')
        .join('') +
      '<h3>接线记录　' +
      intel.length +
      ' / 10</h3>' +
      notes
        .map(
          (v, i) =>
            '<p><b>' +
            chapter[i] +
            '　' +
            waves[i] +
            '</b><br>' +
            (intel.includes(i) ? v : '尚未取得现场录音') +
            '</p>',
        )
        .join('') +
      '<h3>结案报告　' +
      endings.length +
      ' / 3</h3>' +
      ['旧街结案', '最后一排', '第八个人']
        .map((name, i) =>
          endings.includes(i)
            ? '<details><summary>' +
              name +
              '</summary><p>' +
              debrief(i === 2, i === 0) +
              '</p></details>'
            : '<p>' +
              ['第五波后返回总部', '从未签字并关押报站鬼', '签过字并关押报站鬼'][i] +
              ' · 未归档</p>',
        )
        .join(''),
    pieces
      .map(
        (p, i) =>
          `<details ${i === 0 ? 'open' : ''}><summary>${badge(i)}${p.name}</summary>${details(i).split('</div>')[1]}</details>`,
      )
      .join(''),
    foes
      .map(
        (f, i) =>
          `<div class="foe">${portrait(i >= 6 ? i + 7 : i + 3)}<p><b>${f.name}</b><br>${f.desc}</p></div>`,
      )
      .join(''),
    pairList() +
      '<h3>驭鬼者记录</h3><p>最远波次　' +
      stats.best +
      ' / 10　　结案　' +
      stats.wins +
      ' 次<br>累计击溃　' +
      stats.kills +
      ' 只</p>',
    '<h3>灵异升级 · ' +
      talentIds.length +
      ' 项</h3>' +
      talentIds
        .map(
          (k) =>
            `<details><summary>${art(entry(k).art)}${entry(k).name}<small style="color:${tones[category(k)]}">${category(k)}</small></summary><p>${entry(k).info}<br>${connection(k)}</p></details>`,
        )
        .join('') +
      '<h3>总部道具</h3>' +
      supplies
        .map(
          (item, i) =>
            `<details><summary>${art(item.art)}${item.name}</summary><p>${itemEffect(i)} · 起价 ${item.price} 金</p></details>`,
        )
        .join(''),
  ][tab]
  dialog(
    'book',
    '总部档案',
    `<div class="tabs">${['案卷', '拼图', '鬼怪', '共鸣', '升级'].map((s, i) => btn('book' + i, s, tab === i ? 'active' : '')).join('')}</div>${body}`,
  )
}
function ability(a: Command, s: string, id: string, key: string) {
  return `<button class="ability ${a}" id="${a}" data-cmd="${a}" aria-label="${s}"><i></i>${icon(id)}<em></em><span>${s}</span><small>${key}</small></button>`
}
function connection(k: Talent, r?: Run) {
  const t = entry(k)
  if (t.hero != null) return heroes[t.hero].name + ' · ' + heroes[t.hero].skill + '进阶'
  const pair = recipes.find((p) => p.needs.includes(k) || p.id === k)
  if (!pair) return ''
  if (t.needs) return pair.needs.map((x) => talents[x].name).join(' ＋ ') + (r ? ' · 已集齐' : '')
  if (r?.skills[pair.id]) return '已融合 · ' + talents[pair.id].name
  const mate = pair.needs.find((x) => x !== k)!
  return (r?.skills[mate] ? '已持有 ' : '搭配 ') + talents[mate].name + ' → ' + talents[pair.id].name
}
function showCards() {
  const r = run,
    w = world
  resetInput()
  modal = 'upgrade'
  app.inert = true
  const choices = w.options()
  overlay.innerHTML = `<section class="ascend" role="dialog" aria-modal="true" aria-label="灵异升级">
    <header>${decor('灵异升级')}<div>等级 <b>${r.level} → ${r.level + 1}</b>　·　免费三选一</div>${choices.some((k) => category(k) === '强化') ? '<div class="growth-note">每层强化的当前效果 → 上限</div>' : ''}</header>
    <div class="draw">${choices
      .map((k, i) => {
        const t = entry(k),
          tag = category(k),
          count = r.rank(k),
          link = connection(k, r)
        return btn(
          'pick' + i,
          `${art(t.art)}<span class="power"><strong>${t.name}<small>${tag}${count ? ' · ' + (count + 1) + '层' : ''}</small></strong><span>${talentInfo(k, r.bonuses)}</span>${link ? '<em>' + link + '</em>' : ''}</span><kbd>${i + 1}</kbd>`,
          'talent ' + tag,
        )
      })
      .join('')}</div>
    <footer>${btn('build', icon('scroll') + '当前构筑', 'mini')}${w.rerolled ? '<span>本波已换</span>' : btn('redraw', icon('roll') + '换一批 · 1/1', 'mini')}</footer>
    </section>`
  checkpoint()
}
function pick(n: number) {
  if (modal !== 'upgrade' || !world.choose(n)) return
  audio.sound('buy')
  hud()
  if (world.upgrading) showCards()
  else {
    closeModal()
    checkpoint()
  }
}
function checkpoint() {
  if (scene === 'play' && !world.over) return save('run', { ...run, battle: world.snapshot() })
}
async function start(battle?: ReturnType<World['snapshot']>) {
  if (selectionBusy) return
  selectionBusy = true
  try {
    await ready
  } catch {
    toast('资源加载失败，请重新载入')
    return
  } finally {
    selectionBusy = false
  }
  world = new World(run)
  if (battle) world.restore(battle)
  world.sound = audio.sound
  if (!battle) save('run', run)
  sceneTo(
    'play',
    `<div class="hud">
 <div class="hudtop">
 <div class="status"><div class="vital">${icon('heart')}<div><i id="hp"></i><b id="hpVal"></b></div></div>
 <div class="vital rev">${icon('eye')}<div><i id="rev"></i><b id="revVal"></b></div></div><div class="xp"><b id="lv"></b><div><i id="growth"></i><span id="quota"></span></div></div></div>
 <div class="time"><span>第${chapter[run.wave - 1]}波</span><b id="timer"></b></div>
 <div class="cash">${icon('coin')}<b id="cash"></b><span id="shields"></span></div>
 ${round('pause', '暂停', 'pause')}</div>
 ${world.boss ? '<div class="boss"><span>' + foes[world.boss.kind].name + (run.wave === 10 ? ' · <b id="check"></b>' : '') + '</span><div><i id="boss"></i></div></div>' : ''}
 <div id="hint"></div>
 <div class="pad" id="stick"><div><i></i></div></div>
 <div class="actions">${ability('calm', '压制', 'calm', 'Q')}${ability('skill', run.base.skill, run.base.icon, 'E')}${ability('dash', '瞬身', 'dash', '空格')}</div>
 </div>`,
  )
  if (!battle)
    world.say(
      run.wave === 1
        ? (settings.swap ? '右' : '左') + '侧拖动移动 · 自动攻击'
        : run.wave === 10
          ? '验票两次后，关押报站鬼'
          : run.wave === 5
            ? '第三声敲门 · 离开红圈'
            : run.wave === 6
              ? '车灯亮起时，请在青圈内等候'
              : (run.locked ? '厉鬼死机 · ' : '') + waves[run.wave - 1],
      2.8,
    )
  audio.sound('bell')
  resize()
  capturePose(world)
  draw(world, settings.shake)
  hud()
  if (world.upgrading) showCards()
}
function hud() {
  const w = world,
    r = run
  el('timer').textContent = clock(Math.ceil(Math.max(0, w.left)))
  el('cash').textContent = '' + r.gold
  el('lv').textContent = 'Lv.' + r.level
  const waiting = r.progress >= r.need && r.wait > 0
  el('growth').style.width = Math.min(100, (100 * r.progress) / r.need) + '%'
  el('quota').textContent = waiting
    ? '选卡倒计时 ' + Math.ceil(r.wait) + '秒'
    : r.progress + ' / ' + r.need
  el('hp').style.width = (100 * r.hp) / r.max + '%'
  el('hpVal').textContent = Math.ceil(r.hp) + ' / ' + r.max
  el('rev').style.width = r.rev + '%'
  el('rev').style.backgroundColor = r.locked ? '#b48b37' : r.rev >= 70 ? '#cd331b' : '#316f8c'
  el('revVal').textContent = (r.locked ? '死机 ' : '复苏 ') + Math.floor(r.rev) + '%'
  el('shields').textContent = w.shields ? '护盾 × ' + w.shields : ''
  if (w.boss) el('boss').style.width = (100 * Math.max(0, w.boss.hp)) / w.boss.max + '%'
  if (r.wave === 10) el('check').textContent = '验票 ' + Math.min(2, w.tickets) + '/2'
  el('hint').className = w.gate ? 'gate' : w.lane ? 'crossing' : ''
  el('hint').textContent = w.gate
    ? (w.atStop ? '留在青圈' : '沿箭头进入青圈') + ' · ' + w.gate.left.toFixed(1) + ' 秒'
    : w.lane
      ? '避开红色车道 · ' + w.lane.left.toFixed(1) + ' 秒'
      : w.messageTime > 0
        ? w.text
        : w.time < 7 && w.time > 3 && r.wave === 1
          ? '右侧技能可点按 · 瞬身躲开红圈'.replace('右', settings.swap ? '左' : '右')
          : r.wave === 1 && r.level === 1 && w.time >= 7 && w.time < 10
            ? '击溃 24 只 · 满 18 秒选卡'
            : r.rev >= 90 && !r.locked
              ? '即将失控 · 可压制'
              : ''
  for (const k of ['dash', 'skill', 'calm'] as const) {
    const b = el(k),
      cd = w.cd[k],
      max = k === 'dash' ? w.dashMax : k === 'skill' ? w.skillMax : 12
    const blocked = k === 'skill' && w.still > 0
    b.style.setProperty('--cd', Math.min(1, Math.max(0, cd / max)) * 360 + 'deg')
    b.classList.toggle('cool', cd > 0 || blocked)
    b.querySelector('em')!.textContent = blocked
      ? '停攻'
      : cd > 0
        ? cd < 1
          ? cd.toFixed(1)
          : '' + Math.ceil(cd)
        : ''
    if (k === 'calm' && r.locked) {
      b.classList.add('locked')
      b.querySelector('span')!.textContent = '死机'
    }
  }
}
function pause() {
  if (scene !== 'play' || world.over) return
  const saved = checkpoint()
  dialog(
    'pause',
    '行动暂停',
    `<p class="center">第${chapter[run.wave - 1]}波 · ${waves[run.wave - 1]}　已击溃 ${run.kills}</p>
 ${primary('close', '继续战斗')}${btn('build', '当前构筑', 'outline')}${btn('guide', '玩法指引', 'outline')}${btn('settings', '游戏设置', 'outline')}${btn('leave', '返回主界面', 'plain')}<p class="note">${saved ? '进度已保存，返回后可继续当前战斗。' : '本次进度未能保存。'}</p>`,
  )
}
function inventory() {
  const r = run
  dialog(
    'build',
    '当前构筑',
    `<h3>${r.base.name} · ${r.base.role}　Lv.${r.level}</h3><p>生命 ${Math.ceil(r.hp)} / ${r.max}　护甲 ${r.armor}　移速 ${Math.floor(r.speed)}<br>基础攻击 ${Math.round(r.attack)}　攻速 ${(1 / r.interval).toFixed(1)} 次 / 秒　基础暴击 ${Math.round(r.crit * 100)}%<br>鬼域半径 ${r.radius}　强化成长 ${Math.floor(r.pressure * 100)}%<br>升级进度 ${r.progress} / ${r.need}　${r.wait ? '还需 ' + Math.ceil(r.wait) + ' 秒' : '时间已满足'}${r.items[15] ? '　存金增伤 ' + Math.round(r.savings * 100) + '%' : ''}</p>` +
      '<h3>本局升级</h3>' +
      (talentIds
        .filter((k) => r.skills[k])
        .map(
          (k) =>
            `<div class="learned">${art(entry(k).art)}<p><b>${entry(k).name} × ${r.rank(k)}</b>　${category(k)}<br>${talentInfo(k, r.bonuses)}</p></div>`,
        )
        .join('') || '<p>尚未升级</p>') +
      '<h3>灵异拼图</h3>' +
      r.gear
        .map(
          (id, j) =>
            `<p><b>${slotFull[j]} · ${pieces[id]?.name ?? '空'}</b><br>${pieces[id]?.effects[j] ?? '补给时点按槽位装配'}</p>`,
        )
        .join('') +
      r.bond.map((i) => `<p class="bond">${pairs[i].name} · ${pairs[i].effect}</p>`).join('') +
      (r.signed.length
        ? '<h3>人皮纸交易</h3>' +
          r.signed.map((i) => '<p>' + bargains[i].gain + ' · ' + bargains[i].cost + '</p>').join('')
        : '') +
      '<h3>随身物品</h3>' +
      (r.items.some((n) => n)
        ? r.items
            .map((n, i) => (n ? `<p>${supplies[i].name} × ${n}　${itemEffect(i)}</p>` : ''))
            .join('')
        : '<p>暂无</p>'),
  )
}

function paper() {
  dialog(
    'paper',
    '人皮纸',
    `<p class="transcript"><span>${notes[run.wave - 1]}</span><i>${inscription(run.base.name, run.wave, run.signed.length > 0, run.arrival === 6)}</i></p>
   ${bargains.map((deal, j) => btn('sign' + j, `<b>${deal.name}</b><q>${deal.voice}</q><span>${deal.gain}</span><small>${deal.cost}</small>`, 'deal')).join('')}
`,
    btn('decline', '拒绝交易', 'outline'),
  )
}
function handover() {
  const d = files[1]
  dialog(
    'handover',
    '借声鬼已关押',
    `<p>${notes[4]}</p><h3>${d.title}　${d.time}</h3><p>${d.brief[1]}${d.brief[2]}</p>
 <p>${d.order}</p><p class="note">继续行动将保留本局装备，并回满生命。</p>${primary('transfer', '追查公交')}${btn('short', '返回总部 · 五波结案', 'plain')}`,
  )
}
function shop() {
  const r = run
  save('run', r)
  const offers = r.offers
    .map(({ id, locked, sold }, i) => {
      const part = id < partCount,
        data = part ? pieces[id] : supplies[id - partCount]
      const sub = part
        ? r.has(id ^ 1)
          ? '可共鸣 · ' + pairs[id >> 1].name
          : '搭配 ' + pieces[id ^ 1].name
        : itemEffect(id - partCount)
      return `<article class="offer ${supplies[id - partCount]?.penalty ? 'risk' : ''} ${locked ? 'held' : ''} ${sold ? 'sold' : ''}">
  ${btn('info' + i, badge(id) + `<strong>${data.name}</strong><span>${sub}</span>`, 'offerinfo')}
  ${sold ? '<span class="soldtag">已购</span>' : btn('lock' + i, icon(locked ? 'lock' : 'unlock'), 'hold', locked ? '解除锁定' : '锁定商品') + btn('buy' + i, '购买 ' + coin(r.price(id)), 'buy ' + (r.price(id) > r.gold ? 'poor' : ''))}</article>`
    })
    .join('')
  const board = r.gear
    .map((id, i) =>
      btn(
        'slot' + i,
        `<em>${slots[i]}</em>${id >= 0 ? badge(id) : '<i>＋</i>'}<span>${pieces[id]?.name ?? '空槽'}</span>`,
        'slot',
      ),
    )
    .join('')
  sceneTo(
    'shop',
    `<section class="page store">
 <div class="row"><h2>总部补给</h2>${btn('build', icon('scroll') + ' 构筑', 'mini')}${round('leave', '回到主界面', 'home')}</div>
 <div class="shopstats"><span>第${chapter[r.wave - 1]}波 · Lv.${r.level}</span><span>${icon('heart')}${Math.ceil(r.hp)} / ${r.max}</span>${coin(r.gold)}</div>
 <div class="comms"><b>${icon('sound')} 录音</b><span>${notes[r.wave - 1]}</span></div>
 <div class="services">
 ${btn('heal', art(6) + '<span>急救包<b>' + (r.hp >= r.max ? '生命已满' : '回复 40 生命') + '</b></span>' + coin(r.treatmentCost), r.hp >= r.max ? 'full' : r.gold < r.treatmentCost ? 'poor' : '')}
 ${btn('ward', art(10) + '<span>护身符<b>护盾 +1 · ' + r.wards + '/2</b></span>' + coin(r.wardCost), r.wards >= 2 ? 'full' : r.gold < r.wardCost ? 'poor' : '')}
 </div><div class="row sub stock-head"><h3>物资</h3><small>锁定可留至下波</small>${btn('refresh', icon('roll') + ' 刷新 ' + coin(r.cost), 'mini')}</div>
 <div class="offers">${offers}</div>
 <div class="row sub gear-head"><h3>灵异拼图</h3><small>点按槽位装配或换位</small></div>
 <div class="slots">${board}</div>
 <div class="resonance">${r.bond.length ? (r.wave >= 3 ? '下波死机' : '已共鸣') + ' · ' + r.bond.map((i) => pairs[i].name).join(' / ') : '成对装备触发共鸣 · 第四波起厉鬼死机'}</div>
 ${primary('next', r.wave === 9 ? '关押报站鬼' : r.wave === 4 ? '关押借声鬼' : '进入第' + chapter[r.wave] + '波')}</section>`,
  )
  if (r.prompt) paper()
  else if (r.transfer) handover()
}
function slot(n: number) {
  const choices = run.owned
    .map((i) => {
      const j = run.gear.indexOf(i)
      return btn(
        'equip:' + n + ':' + i,
        badge(i) +
          `<span><b>${pieces[i].name}</b>　${j === n ? '当前' : j < 0 ? '未装备' : '换自「' + slots[j] + '」'}<br>${pieces[i].effects[n]}</span>`,
        'choice ' + (j === n ? 'current' : ''),
      )
    })
    .join('')
  dialog(
    'slot',
    '装配 · ' + slotFull[n],
    choices + '<p class="note">点按拼图装入此槽。已装备的拼图会和目标槽互换。</p>',
  )
}
function info(n: number) {
  const o = run.offers[n],
    i = o.id,
    s = supplies[i - partCount]
  dialog(
    'info',
    i < partCount ? '灵异拼图' : '随身物品',
    (i < partCount
      ? details(i)
      : `<h3>${s.name}</h3><p>${itemEffect(i - partCount)}</p>${s.penalty ? '<p class="note">禁物 · 每局限购一次，代价持续至结案。</p>' : ''}`) +
      (o.sold ? '' : btn('buy' + n, '购买 ' + coin(run.price(i)), 'outline')),
  )
}
function finish(short = false) {
  const w = world,
    r = run
  const won = short || w.won
  if (won && !intel.includes(r.wave - 1)) {
    intel.push(r.wave - 1)
    save('intel', intel)
  }
  if (won && !short && r.wave === 5) {
    r.transfer = true
    r.shop()
  }
  if (won && !short && r.store) {
    shop()
    return
  }
  if (won) {
    const outcome = short ? 0 : r.signed.length ? 2 : 1
    if (!endings.includes(outcome)) {
      endings.push(outcome)
      save('endings', endings)
    }
  }
  save('run', null)
  stats.wins += Number(won)
  stats.best = Math.max(stats.best, r.wave)
  stats.kills += r.kills
  save('stats', stats)
  sceneTo(
    'result',
    `<section class="page result">
 ${decor(r.wave > 5 ? '末班公交' : '旧城来电')}
 <h1>${won ? (short ? '旧街结案' : '关押成功') : '行动中断'}</h1>
 <p>${won ? debrief(r.signed.length > 0, short) : r.hp === 0 ? '倒在了「' + w.reason + '」之下' : w.reason}</p>
 <div class="report">${[
   ['驭鬼者', r.base.name + ' · Lv.' + r.level],
   ['波次', r.wave + ' / ' + (short ? 5 : 10)],
   ['用时', clock(r.elapsed)],
   ['击溃', r.kills],
   ['所得黄金', r.total],
   ['完美瞬身', r.perfect],
 ]
   .map(([k, v]) => '<span>' + k + '<b>' + v + '</b></span>')
   .join('')}</div>
 ${primary('retry', '再来一局')}${btn('build', '查看构筑', 'outline')}${btn('title', '返回主界面', 'plain')}</section>`,
  )
}
document.addEventListener('click', (e) => {
  const a = (e.target as HTMLElement).closest('button')?.dataset.a
  if (e.target === overlay) {
    back()
    return
  }
  if (!a || selectionBusy) return
  const n = Number(a.match(/\d+$/)?.[0] ?? 0)
  if (a !== 'sound') audio.sound('tap')
  if (a.startsWith('pick')) pick(n)
  else if (a === 'redraw' && modal === 'upgrade') {
    if (world.redraw()) showCards()
  } else if (a === 'heal' || a === 'ward') {
    if (run.service(a)) {
      audio.sound('buy')
      shop()
      toast(a === 'heal' ? '已使用急救包' : '下波护盾 +1')
    } else
      toast(
        a === 'heal' && run.hp >= run.max
          ? '生命已满'
          : a === 'ward' && run.wards >= 2
            ? '本次已购满'
            : '黄金不足',
      )
  } else if (a === 'title' || a === 'leave') title()
  else if (a === 'close') back()
  else if (a === 'guide') guide()
  else if (a === 'sound') {
    settings.muted = !settings.muted
    apply()
    audio.sound('tap')
  } else if (a === 'settings') options()
  else if (a.startsWith('toggle:')) {
    const key = a.split(':')[1]
    settings[key] = !settings[key]
    if (['fx', 'music'].includes(key) && settings[key]) settings.muted = false
    apply()
    options()
  } else if (a === 'screen') {
    const task = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen()
    task.then(options).catch(() => toast('此浏览器暂不支持全屏'))
  } else if (a.startsWith('book')) book(n || 0)
  else if (a === 'new') {
    if (get('run'))
      dialog(
        'confirm',
        '开始新局',
        '<p class="center">出发后，本局进度将替换上次的存档。</p>' +
          primary('files', '查看任务') +
          btn('close', '取消', 'plain'),
      )
    else dossier()
  } else if (a === 'files') dossier()
  else if (a.startsWith('file')) dossier(n)
  else if (a === 'short') finish(true)
  else if (a === 'transfer') {
    run.transfer = false
    shop()
  } else if (a === 'decline' || a.startsWith('sign')) {
    if (run.accept(a === 'decline' ? -1 : n)) {
      shop()
      toast(a === 'decline' ? '已收起人皮纸' : '交易生效 · ' + bargains[n].name)
    }
  } else if (a === 'select') select()
  else if (a.startsWith('role')) role(n)
  else if (a === 'start' || a === 'retry') {
    get('run')
    run = new Run(selection, route === 1)
    start()
  } else if (a === 'resume') {
    const { battle, ...state } = get('run')
    run = Run.restore(state)
    route = run.arrival === 6 ? 1 : 0
    selection = run.hero
    if (run.store) shop()
    else start(battle)
  } else if (a === 'pause') pause()
  else if (a === 'build') inventory()
  else if (a === 'refresh') {
    if (run.refresh()) shop()
    else toast(run.offers.every((o) => o.locked) ? '请先解除商品锁定' : '黄金不足')
  } else if (a.startsWith('lock')) {
    const o = run.offers[n]
    o.locked = !o.locked
    shop()
  } else if (a.startsWith('slot')) slot(n)
  else if (a.startsWith('equip:')) {
    run.swap(+a.split(':')[1], n)
    shop()
  } else if (a.startsWith('info')) info(n)
  else if (a.startsWith('buy')) {
    const id = run.offers[n].id
    const oldBond = run.bond.length
    if (run.buy(n)) {
      audio.sound('buy')
      shop()
      toast(
        run.bond.length > oldBond
          ? '共鸣达成 · ' + pairs[id >> 1].name
          : id >= partCount
            ? '已购入' + supplies[id - partCount].name
            : run.has(id)
              ? '已装配' + pieces[id].name
              : '已收入行囊 · 点按槽位换装',
      )
    } else toast(id === partCount && run.hp >= run.max ? '生命已满' : '黄金不足')
  } else if (a === 'next') {
    run.next()
    start()
  }
})
let pointer = -1,
  ox = 0,
  oy = 0,
  dx = 0,
  dy = 0
const keys = new Set<string>()
function resetInput() {
  keys.clear()
  pointer = -1
  dx = dy = 0
  if (el('stick')) {
    el('stick').removeAttribute('style')
    el('stick').querySelector('i')!.removeAttribute('style')
  }
}
function vec() {
  const has = (k: string, v: string) => Number(keys.has(k) || keys.has(v))
  return [
    dx + has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft'),
    dy + has('KeyS', 'ArrowDown') - has('KeyW', 'ArrowUp'),
  ] as const
}
function active() {
  return scene === 'play' && !modal
}
document.addEventListener('pointerdown', (e) => {
  audio.init()
  if (!active()) return
  const target = e.target as HTMLElement,
    b = target.closest('button')
  if (b) {
    if (b.dataset.cmd) {
      e.preventDefault()
      world.action(b.dataset.cmd as Command, ...vec())
      hud()
    }
    return
  }
  if (
    pointer >= 0 ||
    (e.clientX > innerWidth * 0.61 && !settings.swap) ||
    (e.clientX < innerWidth * 0.39 && settings.swap)
  )
    return
  pointer = e.pointerId
  ox = e.clientX
  oy = e.clientY
  el('stick').style.cssText =
    'opacity:1;left:' + ox + 'px;top:' + oy + 'px;right:auto;bottom:auto;transform:translate(-50%,-50%)'
  stage.setPointerCapture(pointer)
})
document.addEventListener('pointermove', (e) => {
  if (e.pointerId !== pointer) return
  const x = e.clientX - ox,
    y = e.clientY - oy,
    d = Math.max(40, Math.hypot(x, y))
  dx = x / d
  dy = y / d
  el('stick').querySelector('i')!.style.transform = 'translate(' + dx * 32 + 'px,' + dy * 32 + 'px)'
})
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
  document.addEventListener(type, (e) => {
    if ((e as PointerEvent).pointerId === pointer) resetInput()
  })
document.addEventListener('keydown', (e) => {
  audio.init()
  if (modal === 'upgrade' && /^Digit[123]$/.test(e.code) && !e.repeat) {
    pick(Number(e.code.slice(-1)) - 1)
    return
  }
  if (e.code === 'Escape' && !e.repeat) {
    back()
    return
  }
  if (!active()) return
  if (['Space', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'ArrowRight'].includes(e.code)) e.preventDefault()
  keys.add(e.code)
  const shortcuts: Record<string, Command> = { Space: 'dash', KeyE: 'skill', KeyQ: 'calm' }
  const key = shortcuts[e.code]
  if (key && !e.repeat) world.action(key, ...vec())
})
document.addEventListener('keyup', (e) => keys.delete(e.code))
window.addEventListener('blur', () => {
  resetInput()
  if (active()) pause()
})
document.addEventListener('visibilitychange', () => {
  audio.hidden = document.hidden
  if (document.hidden) {
    if (active()) pause()
    audio.ctx?.suspend()
  } else audio.ctx?.resume().catch(() => {})
})
document.addEventListener('contextmenu', (e) => e.preventDefault())
let last = performance.now(),
  acc = 0,
  ui = 0
function frame(now: number) {
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000))
  last = now
  if (active()) {
    if (world.stop > 0 && !world.dash) world.stop -= dt
    else {
      world.stop = 0
      acc += dt * (world.perfect > 0 ? 0.56 : 1)
      const [x, y] = vec()
      while (acc >= 1 / 60 && !world.over && !world.upgrading) {
        capturePose(world)
        world.step(1 / 60, x, y)
        acc -= 1 / 60
      }
    }
    draw(world, settings.shake, Math.min(1, acc * 60))
    if ((ui += dt) > 0.065) {
      hud()
      ui = 0
    }
    if (world.upgrading) {
      acc = 0
      hud()
      audio.sound('level')
      showCards()
    } else if (world.over) {
      acc = 0
      finish()
    }
  }
  requestAnimationFrame(frame)
}
title()
requestAnimationFrame(frame)
