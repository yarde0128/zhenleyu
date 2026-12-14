import {
  clamp,
  dist,
  World,
  calmDuration,
  scarLength,
  type Point,
  type Fx,
  type Enemy,
} from './world.ts'
import { sourceRects, foes, red, ice, cyan, gold, violet, pieces } from './data.ts'
import stationUrl from '../assets/terminal.webp'
import urbanUrl from '../assets/urban.webp'
import groundUrl from '../assets/ground.webp'
import atlasUrl from '../assets/atlas.webp'

const img = (src: string) => {
  const i = new Image()
  i.src = src
  return i
}
const yard = img(groundUrl),
  station = img(stationUrl),
  urban = img(urbanUrl),
  sheet = img(atlasUrl)
// Extend only the eaves into the non-walkable margin for tall phones.
// The camera can now follow the player beyond the edge of the illustration.
const map = document.createElement('canvas'),
  hitSheet = document.createElement('canvas')
const margin = 285
let stationActive = false
function setMap(second: boolean) {
  const ground = second ? station : yard
  stationActive = second
  const n = 1254,
    side = n + 2 * margin
  map.width = map.height = side
  const g = map.getContext('2d')!
  g.drawImage(ground, margin, margin)
  for (let k = 0; k < 4; k++) {
    g.drawImage(ground, 0, 0, n, 43, margin, 0, n, margin)
    g.drawImage(ground, 0, 0, 43, 43, 0, 0, margin, margin)
    g.translate(side, 0)
    g.rotate(Math.PI / 2)
  }
  for (let k = 0; k < 4; k++) {
    const shade = g.createLinearGradient(0, 0, 0, margin + 36)
    shade.addColorStop(0, '#060d15')
    shade.addColorStop(0.78, '#060d15f6')
    shade.addColorStop(1, '#060d1500')
    g.fillStyle = shade
    g.fillRect(0, 0, side, margin + 36)
    g.translate(side, 0)
    g.rotate(Math.PI / 2)
  }
}
export const ready = Promise.all([yard, station, sheet, urban].map((i) => i.decode())).then(() => {
  setMap(false)
  hitSheet.width = sheet.width
  hitSheet.height = sheet.height * 2
  const ct = hitSheet.getContext('2d')!
  ct.drawImage(sheet, 0, 0)
  ct.drawImage(urban, 0, 1254)
  ct.globalCompositeOperation = 'source-atop'
  ct.fillStyle = '#ffecd696'
  ct.fillRect(0, 0, hitSheet.width, hitSheet.height)
})
const pi = Math.PI,
  tau = 2 * pi
const canvas = document.querySelector<HTMLCanvasElement>('#world')!,
  c = canvas.getContext('2d', { alpha: false })!
let width = 0,
  height = 0,
  scale = 1
const glow = document.createElement('canvas')
glow.width = glow.height = 100
const gc = glow.getContext('2d')!,
  gradient = gc.createRadialGradient(50, 50, 0, 50, 50, 50)
gradient.addColorStop(0, '#fff')
gradient.addColorStop(0.28, '#ffffff74')
gradient.addColorStop(1, '#ffffff00')
gc.fillStyle = gradient
gc.fillRect(0, 0, 100, 100)
const lights = new Map<string, HTMLCanvasElement>()
function light(x: number, y: number, r: number, color: string, alpha: number) {
  let l = lights.get(color)
  if (!l) {
    l = document.createElement('canvas')
    l.width = l.height = 100
    const ct = l.getContext('2d')!
    ct.drawImage(glow, 0, 0)
    ct.globalCompositeOperation = 'source-in'
    ct.fillStyle = color
    ct.fillRect(0, 0, 100, 100)
    lights.set(color, l)
  }
  c.save()
  c.globalCompositeOperation = 'lighter'
  c.globalAlpha *= alpha
  c.drawImage(l, x - r, y - r, r * 2, r * 2)
  c.restore()
}
function circle(x: number, y: number, r: number, color: string, stroke = 0) {
  c.beginPath()
  c.arc(x, y, Math.max(0, r), 0, tau)
  if (stroke) {
    c.strokeStyle = color
    c.lineWidth = stroke
    c.stroke()
  } else {
    c.fillStyle = color
    c.fill()
  }
}
function ray(x: number, y: number, a: number, len: number, color: string, size: number) {
  c.save()
  c.translate(x, y)
  c.rotate(a)
  c.fillStyle = color
  c.beginPath()
  c.moveTo(0, -size * 0.5)
  c.lineTo(len, 0)
  c.lineTo(0, size * 0.5)
  c.fill()
  c.restore()
}
function sigil(x: number, y: number, r: number, a: number, color: string) {
  c.save()
  c.translate(x, y)
  c.rotate(a)
  c.strokeStyle = color
  c.lineWidth = 1
  circle(0, 0, r, color, 1.2)
  circle(0, 0, r - 5, color, 0.55)
  c.beginPath()
  for (let i = 0; i < 8; i++) {
    c.rotate(pi / 4)
    c.moveTo(r - 9, 0)
    c.lineTo(r - 3, -4)
    c.lineTo(r + 4, 0)
    c.lineTo(r - 3, 4)
    c.closePath()
    for (let j = 1; j < 6; j++) {
      const t = (j * pi) / 24
      c.moveTo(Math.cos(t) * (r - 7), Math.sin(t) * (r - 7))
      c.lineTo(Math.cos(t) * r, Math.sin(t) * r)
    }
  }
  c.stroke()
  c.restore()
}
function sprite(
  n: number,
  x: number,
  y: number,
  size: number,
  dir = 1,
  bob = 0,
  lean = 0,
  flash = false,
) {
  const newer = n >= 9
  const [sx, sy, sw, sh] = newer
      ? [(n % 3) * 418, Math.floor((n - 9) / 3) * 418, 418, 418]
      : sourceRects[n],
    b = (size * sw) / sh
  c.save()
  c.translate(x, y)
  c.scale(dir, 1)
  c.rotate(lean)
  c.drawImage(
    flash ? hitSheet : newer ? urban : sheet,
    sx,
    sy + (flash && newer ? 1254 : 0),
    sw,
    sh,
    -b * 0.5,
    -size * 0.76 + bob,
    b,
    size,
  )
  c.restore()
}
function shadow(p: Point, s: number) {
  c.fillStyle = '#03060ab0'
  c.beginPath()
  c.ellipse(p.x, p.y + s * 0.21, s * 0.315, s * 0.115, 0, 0, tau)
  c.fill()
}
function enemy(e: Enemy, w: World) {
  const f = foes[e.kind],
    s = f.size * (e.elite ? 1.26 : 1)
  const x = e.x,
    y = e.y,
    phase = w.time * (e.kind === 1 ? 17 : 7) + e.id * 2
  c.save()
  if (e.born > 0) c.globalAlpha = 1 - e.born / 0.35
  if (w.closing && e !== w.boss) c.globalAlpha *= Math.min(1, w.closing / 2)
  shadow(e, s)
  if (e.elite || e === w.boss) light(x, y, 61, red, 0.66)
  if (e.wet > 0) circle(x, y + 5, e.r + 2, ice + 'aa', 2)
  if (e.stopped > 0) circle(x, y - 9, s * 0.42, ice + 'aa', 1.4)
  if (w.g[0] === 8 && dist(e, w.p) < w.run.radius) circle(x, y + 6, e.r + 4, '#ffb492aa', 1.5)
  sprite(
    e.kind >= 6 ? e.kind + 7 : e.kind + 3,
    x,
    y,
    s,
    -e.face,
    Math.sin(phase) * 2.5,
    Math.sin(phase * 0.5) * 0.06,
    e.flash > 0,
  )
  if (w.pursuit?.id === e.id) {
    // Keep the delivery target visible even behind a crowd.
    const yy = y - s * 0.85 - 9 + Math.sin(w.time * 6) * 2
    light(x, yy, 31, violet, 0.8)
    c.fillStyle = '#371841'
    c.fillRect(x - 11, yy - 7, 22, 14)
    c.strokeStyle = '#fbd5ff'
    c.lineWidth = 1.7
    c.strokeRect(x - 11, yy - 7, 22, 14)
    c.beginPath()
    c.moveTo(x - 11, yy - 7)
    c.lineTo(x, yy + 1)
    c.lineTo(x + 11, yy - 7)
    c.stroke()
    ray(x, yy + 9, pi / 2, 8, violet, 9)
  }
  if (e.mark) {
    const yy = y - s * 0.72
    ray(x - 8, yy - 8, pi / 4, 23, red, 4)
    ray(x + 8, yy - 8, pi * 0.75, 23, red, 4)
  }
  if (e.hp < e.max && e.hp > 0 && e !== w.boss) {
    c.fillStyle = '#060e15'
    c.fillRect(x - 16, y - s * 0.86, 32, 4)
    c.fillStyle = e.elite ? gold : red
    c.fillRect(x - 15, y - s * 0.86 + 1, (30 * e.hp) / e.max, 2)
  }
  c.restore()
}
// Shen Jin faces left in the atlas. The other three portraits face right.
const facing = (hero: number) => (hero === 0 ? -1 : 1)
function effect(f: Fx, w: World) {
  const { x, y, a, color, r } = f,
    k = f.t / f.full,
    u = 1 - k
  c.save()
  c.globalAlpha = Math.min(1, k * 1.6)
  switch (f.kind) {
    case 'ghost':
      c.globalAlpha = k * k * 0.29
      sprite(
        w.run.hero + 9,
        x,
        y,
        76,
        facing(w.run.hero) * r,
        -4,
        facing(w.run.hero) * 0.2 * Math.abs(Math.cos(a)),
        true,
      )
      ray(x, y - 13, a + pi, 27 * k, color, 2.5)
      break
    case 'spark':
      ray(x + Math.cos(a) * r * u, y + Math.sin(a) * r * u + u * u * 10, a, 4 + k * 9, color, k * 3)
      break
    case 'number':
      c.font = 'bold ' + r + 'px Georgia,serif'
      c.textAlign = 'center'
      c.strokeStyle = '#06101d'
      c.lineWidth = 3
      c.fillStyle = color
      c.strokeText(f.text, x, y - 38 * u)
      c.fillText(f.text, x, y - 38 * u)
      break
    case 'arc': {
      c.translate(x, y - 10)
      c.rotate(a)
      c.beginPath()
      c.moveTo(0, 0)
      for (let j = 1; j < 9; j++)
        c.lineTo((j * r) / 9, Math.sin(j * 4.75 + x + y) * Math.min(10, r * 0.1))
      c.lineTo(r, 0)
      c.lineJoin = 'bevel'
      for (const [width, ink] of [
        [10, '#3895ff45'],
        [4, color],
        [1.6, '#f4fffe'],
      ] as const) {
        c.lineWidth = width * k
        c.strokeStyle = ink
        c.stroke()
      }
      break
    }
    case 'frost': {
      c.translate(x, y)
      c.fillStyle = '#66dfff3d'
      c.strokeStyle = '#b7f9ffba'
      const size = r * (1 - k ** 4)
      for (let i = 0; i < 12; i++) {
        c.rotate(pi / 6)
        c.beginPath()
        c.moveTo(size * 0.25, 0)
        c.lineTo(size * 0.72, -12)
        c.lineTo(size * (i % 2 ? 0.85 : 1), 0)
        c.lineTo(size * 0.72, 12)
        c.closePath()
        c.fill()
        c.stroke()
      }
      break
    }
    case 'beam':
      ray(x, y, a, r, color + '5a', k * 32)
      ray(x, y, a, r, color, k * 12)
      ray(x, y, a, r, '#fff3ca', k * 4)
      break
    case 'ring':
      circle(x, y, r * (1 - k * k), color, 3 * k)
      circle(x, y, r * (1 - k * k) * 0.95, color + '66', 6 * k)
      break
    case 'slash': {
      c.translate(x, y)
      c.rotate(u * 6)
      c.scale(1, 0.82)
      for (let j = 0; j < 3; j++) {
        c.rotate(tau / 3)
        c.fillStyle = j === 0 ? '#fff8e5' : color
        c.beginPath()
        c.arc(0, 0, r * (1 - 0.35 * k), 0, 2.3)
        c.quadraticCurveTo(r * 0.7, r * 0.75, r * (1 - 0.35 * k), 0)
        c.fill()
      }
      break
    }
    case 'burst':
      light(x, y, r * 1.5, color, 1)
      circle(x, y, r * (1 - 0.3 * k), color + '5a')
      circle(x, y, r, color, k * 6)
      break
    case 'seal': {
      light(x, y, 230, gold, 0.82)
      sigil(x, y, 126, u * 4, gold)
      sigil(x, y, 87, -u * 6, gold)
      for (let j = 0; j < 6; j++) {
        c.save()
        c.translate(x, y)
        c.rotate((j * tau) / 6 + 0.28)
        c.lineWidth = 2.8
        c.strokeStyle = gold
        for (let d = 12 + Math.max(0, 1 - u * 4) * 600; d < 800; d += 17) {
          c.beginPath()
          c.ellipse(d, 0, 11, 4, 0, 0, tau)
          c.stroke()
        }
        c.restore()
      }
      c.fillStyle = '#661814'
      c.fillRect(x - 27, y - 31, 54, 62)
      c.strokeStyle = gold
      c.lineWidth = 2
      c.strokeRect(x - 25, y - 29, 50, 58)
      c.fillStyle = gold
      c.font = '48px Ma,serif'
      c.textAlign = 'center'
      c.fillText('封', x, y + 17)
      break
    }
  }
  c.restore()
}
export function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const W = canvas.clientWidth,
    H = canvas.clientHeight
  if (!W || !H) return
  canvas.width = W * dpr
  canvas.height = H * dpr
  const zoom = Math.max(0.61, Math.min(W, H) / (W < 600 || H < 500 ? 495 : 661), Math.max(W, H) / 1230)
  width = W / zoom
  height = H / zoom
  scale = zoom * dpr
}
window.addEventListener('resize', resize)
// Interpolate the most recent physics step, including during perfect-dash slow motion.
const previous = { x: 0, y: 0, ax: 0, ay: 0 }
export function capturePose(w: World) {
  previous.x = w.p.x
  previous.y = w.p.y
  previous.ax = w.camera.x
  previous.ay = w.camera.y
}
export function draw(w: World, shake: boolean, alpha = 1) {
  const mix = (a: number, b: number) => a + (b - a) * alpha
  const t = w.time,
    p = { x: mix(previous.x, w.p.x), y: mix(previous.y, w.p.y) },
    r = w.run
  const n = shake ? w.shake : 0
  const follow = (val: number, size: number) => {
    const limit = 510 - size * 0.5 + Math.min(342, size * 0.36)
    return clamp(val, -limit, limit)
  }
  const ax = follow(mix(previous.ax, w.camera.x), width) + (Math.random() - 0.5) * n,
    ay = follow(mix(previous.ay, w.camera.y), height) + (Math.random() - 0.5) * n
  const x0 = ax - width / 2,
    y0 = ay - height / 2
  c.setTransform(scale, 0, 0, scale, -x0 * scale, -y0 * scale)
  c.fillStyle = '#050c10'
  c.fillRect(x0, y0, width, height)
  if (stationActive !== r.wave >= 6) setMap(r.wave >= 6)
  c.drawImage(map, -627 - margin, -627 - margin)
  c.fillStyle = '#02091444'
  c.fillRect(x0, y0, width, height)
  // Luminous boundary on the playable side of the courtyard walls.
  c.strokeStyle = '#edc3875c'
  c.lineWidth = 1.3
  c.strokeRect(-524, -524, 1048, 1048)
  const color = r.rev >= 70 ? red : (pieces[w.g[0]]?.color ?? (r.hero ? cyan : '#fdc97b'))
  circle(p.x, p.y, r.radius, color + '0e')
  sigil(p.x, p.y, r.radius, t * 0.15, color + '74')
  for (const f of w.fields) {
    const { x, y, r, kind } = f
    if (kind === 'danger') {
      circle(x, y, r, '#df21194a')
      circle(x, y, r, '#ff553c', 2)
      circle(x, y, r * (1 - f.t / f.full), '#ff917c', 3)
      circle(x, y, r * (1 - f.t / f.full), '#ff312c39')
    } else if (kind === 'decoy') sprite(2, x, y, 49)
    else {
      const ink = kind === 'water' ? ice : cyan
      light(x, y, r * 1.4, ink, 0.28)
      sigil(x, y, r, -t * 0.7, ink + 'a9')
      if (kind === 'ritual') {
        const lure = f.full - f.t < 2.5
        const h = y - 21 + Math.sin(t * 4) * 3
        c.save()
        c.translate(x, h)
        light(0, 0, lure ? 68 : 41, cyan, 0.82)
        c.fillStyle = '#11393b'
        c.strokeStyle = lure ? '#fff2ce' : cyan
        c.lineWidth = 1.8
        c.beginPath()
        c.roundRect(-10, -14, 20, 28, 7)
        c.fill()
        c.stroke()
        for (const sign of [-1, 1]) c.fillRect(-7, sign * 16 - 2, 14, 4)
        ray(0, 7, -pi / 2, 18, cyan, 12)
        ray(0, 6, -pi / 2, 11, '#f5ffe7', 5)
        ray(0, 18, pi / 2, 12, cyan, 4)
        c.restore()
        if (lure) {
          const pulse = 1 - ((f.full - f.t) % 0.85) / 0.85
          circle(x, y, 116 + pulse * 114, '#95ffdd88', 1.5)
        }
      }
      for (let i = 0; i < 14; i++) {
        const u = (t + i * 0.723) % 1
        ray(
          x + Math.cos(i * 3) * r * u,
          y + Math.sin(i * 3) * r * u,
          -pi / 2 + 0.55 * u,
          15 * (1 - u),
          ink,
          4,
        )
      }
    }
  }
  if (w.scar) {
    const { x, y, a, width, left } = w.scar
    c.save()
    c.translate(x, y)
    c.rotate(a)
    const sweep = 1 - left / r.base.duration
    c.fillStyle = '#cc33242e'
    c.fillRect(0, -width, scarLength, width * 2)
    for (const sign of [-1, 1]) {
      ray(0, sign * width, 0, scarLength, '#ffb599', 2.3)
      ray(scarLength, sign * width * (1 - sweep), pi, scarLength, red, 3.5)
    }
    ray(0, 0, 0, scarLength, '#ffded4', 2)
    c.restore()
  }
  if (w.clock) {
    const { x, y, r: radius, left } = w.clock
    const hand = -pi / 2 + tau * (1 - left / r.base.duration)
    circle(x, y, radius, '#c79a351c')
    sigil(x, y, radius, 0, gold + 'bc')
    for (let j = 0; j < 12; j++) {
      const a = (tau * j) / 12
      ray(
        x + Math.cos(a) * (radius - 13),
        y + Math.sin(a) * (radius - 13),
        a + pi,
        j % 3 ? 12 : 22,
        gold,
        j % 3 ? 3 : 6,
      )
    }
    ray(x, y, hand, radius - 21, gold, 4)
    ray(x, y, hand / 12 - pi / 3, radius / 2, '#fff1c3', 6)
    circle(x, y, 6, gold)
  }
  if (w.lane) {
    const ly = w.lane.y
    c.fillStyle = '#f32b265a'
    c.fillRect(-529, ly - 56, 1058, 112)
    c.lineWidth = 2
    c.strokeStyle = red
    c.strokeRect(-529, ly - 56, 1058, 112)
    c.fillStyle = '#ffb989a4'
    for (let j = -550; j <= 550; j += 54) {
      const a = j + ((t * 148) % 54)
      c.beginPath()
      c.moveTo(a, ly - 22)
      c.lineTo(a + 12, ly - 22)
      c.lineTo(a + 30, ly)
      c.lineTo(a + 12, ly + 22)
      c.lineTo(a, ly + 22)
      c.lineTo(a + 18, ly)
      c.fill()
    }
  }
  if (w.gate) {
    const { x, y } = w.gate
    light(x, y, 110, cyan, w.atStop ? 0.64 : 0.32)
    circle(x, y, 72, w.atStop ? '#4cf9d065' : '#27eacd42')
    circle(x, y, 67, cyan, 1.25)
    c.save()
    c.setLineDash([7, 7])
    c.lineWidth = 2.6
    c.strokeStyle = cyan
    c.beginPath()
    c.moveTo(p.x, p.y)
    c.lineTo(x, y)
    c.stroke()
    c.restore()
  }
  for (const l of w.loot) {
    const x = l.x,
      y = l.y + Math.sin(5 * t + l.x) * 2
    light(x, y, 17, gold, 0.62)
    circle(x, y, 4, '#ffb22c')
    circle(x, y, 3, '#fff0a3', 1)
    c.fillStyle = '#884c1d'
    c.fillRect(x - 1, y - 1, 2, 2)
  }
  for (const f of w.fx) if (f.kind === 'ghost') effect(f, w)
  const drawPlayer = () => {
    const rush = Math.sin((w.dash?.t ?? 0) * pi)
    const settle = Math.sin((pi * w.landing) / 0.15)
    const bob = Math.sin(w.stride) * 2.6 * w.pace + Math.sin(t * 3) * 1.2 * (1 - w.pace)
    shadow(p, 77)
    if (w.dash) {
      const a = Math.atan2(w.dir.y, w.dir.x)
      const length = Math.min(85, dist(w.dash.from, p))
      c.save()
      c.globalAlpha = 0.72 * rush
      ray(p.x, p.y - 9, a + pi, length, ice, 15)
      ray(p.x, p.y - 9, a + pi, length, '#f1fffd', 4)
      c.restore()
    }
    if (w.landing > 0) {
      c.save()
      c.translate(p.x, p.y + 9)
      c.scale(1, 0.48)
      c.globalAlpha = w.landing / 0.15
      circle(0, 0, 50 - 32 * c.globalAlpha, ice, 1.8)
      c.restore()
    }
    light(p.x, p.y, 64, color, 0.38)
    circle(p.x, p.y + 10, 21, color, 1.7)
    if (w.iframes > 0 || w.shields > 0) {
      circle(p.x, p.y - 7, 35, gold + '22')
      circle(p.x, p.y - 7, 35, w.iframes > 0 ? '#ffffff' : gold, 1.8)
    }
    if (w.still > 0) {
      c.beginPath()
      c.arc(p.x, p.y - 7, 39, -pi / 2, tau * (w.still / calmDuration) - pi / 2)
      c.lineWidth = 3
      c.strokeStyle = ice
      c.stroke()
    }
    const swing = w.swing / 0.21
    const strike = Math.sin(swing * pi) * (1 - rush)
    const cast = Math.sin((pi * w.cast) / 0.52)
    const lean =
      w.pace * (0.065 + Math.cos(w.stride * 0.5) * 0.045) +
      strike * 0.1 -
      cast * 0.12 +
      Math.abs(w.dir.x) * rush * 0.23 -
      settle * 0.055
    sprite(
      r.hero + 9,
      p.x + strike * Math.cos(w.aim) * 4,
      p.y,
      78,
      facing(r.hero) * w.face,
      bob * (1 - rush) - cast * 7 - rush * 6 + settle * 2,
      facing(r.hero) * lean,
      w.iframes > 0.55 && !w.dash,
    )
    if (swing > 0) {
      if (!r.hero) {
        c.save()
        c.translate(p.x, p.y - 6)
        c.rotate(w.aim)
        c.scale(1, 1.12)
        c.fillStyle = '#fff1c5'
        c.globalAlpha = swing
        c.rotate(-swing * 1.18 + 0.6)
        c.beginPath()
        c.arc(0, 0, 45, -1, 1)
        c.quadraticCurveTo(53, 1, 45 * Math.cos(-1), 45 * Math.sin(-1))
        c.fill()
        c.restore()
      } else {
        for (let j = 0; j < 3; j++)
          light(
            p.x + Math.cos(t * 6 + (j * tau) / 3) * 37,
            p.y + Math.sin(t * 6 + (j * tau) / 3) * 24,
            19,
            r.base.color,
            0.86 * swing,
          )
      }
    }
    if (w.seals) {
      circle(p.x, p.y, 84, '#fac26050', 1)
      for (let i = 0; i < w.seals; i++) {
        const at = w.talisman(i)
        light(at.x, at.y, 28, gold, 0.8)
        c.save()
        c.translate(at.x, at.y)
        c.rotate(t * 3.1 + (tau * i) / w.seals)
        c.fillStyle = gold
        c.fillRect(-6, -12, 12, 24)
        c.strokeStyle = '#ac2911'
        c.lineWidth = 2
        c.beginPath()
        c.moveTo(-4, -7)
        c.lineTo(3, -7)
        c.lineTo(-3, 2)
        c.lineTo(3, 2)
        c.lineTo(0, 8)
        c.stroke()
        c.restore()
      }
    }
    for (let i = 0; i < w.friends; i++) {
      const q = w.paper(i)
      sprite(2, q.x, q.y, 31)
    }
  }
  let playerDrawn = false
  for (const e of [...w.enemies].sort((a, b) => a.y - b.y)) {
    if (e.y > p.y && !playerDrawn) {
      drawPlayer()
      playerDrawn = true
    }
    if (e.x > x0 - 80 && e.x < x0 + width + 80 && e.y > y0 - 75 && e.y < y0 + height + 92) enemy(e, w)
  }
  if (!playerDrawn) drawPlayer()
  // Keep the last moment of a warning visible even under a crowd.
  for (const f of w.fields)
    if (f.kind === 'danger') {
      circle(f.x, f.y, f.r, '#ff5039', 2.3)
      circle(f.x, f.y, f.r * (1 - f.t / f.full), '#ffc497', 1.8)
    }
  if (w.closing && w.boss && !w.enemies.includes(w.boss)) enemy(w.boss, w)
  for (const s of w.shots) {
    const ink = s.bad ? '#ff4436' : s.paper ? gold : r.hero ? r.base.color : '#ffe7a2'
    light(s.x, s.y, 22, ink, 0.75)
    ray(s.x, s.y, s.a + pi, s.bad ? 26 : 46, ink, 8)
    ray(s.x, s.y, s.a + pi, 25, '#fff', 4)
    if (s.bad) {
      circle(s.x, s.y, 8, '#ae151c')
      circle(s.x, s.y, 6, '#ff6847')
      circle(s.x, s.y, 3, '#fff6d0')
    }
  }
  if (w.gate) {
    const { x, y, left, full } = w.gate
    const a = Math.atan2(y - p.y, x - p.x)
    if (!w.atStop) {
      ray(p.x + 32 * Math.cos(a), p.y + 32 * Math.sin(a), a, 31, cyan, 14)
    }
    circle(x, y, 72, '#06181c', 6.5)
    c.lineWidth = 5
    c.strokeStyle = w.atStop ? '#ffda85' : cyan
    c.beginPath()
    c.arc(x, y, 72, -pi / 2, (tau * left) / full - pi / 2)
    c.stroke()
    c.save()
    c.textAlign = 'center'
    c.fillStyle = '#f3ffff'
    c.font = 'bold 19px sans-serif'
    const label = w.atStop ? '留在圈内' : '验票'
    const ty = w.atStop ? y - 77 : y + 6
    c.strokeStyle = '#032e32'
    c.lineWidth = 4
    c.strokeText(label, x, ty)
    c.fillText(label, x, ty)
    c.restore()
    if (dist(p, w.gate) > 182) ray(p.x, p.y, a, 69, cyan, 14)
  }
  if (w.closing) {
    c.fillStyle = '#050e16a1'
    c.fillRect(x0, y0, width, height)
  }
  for (const f of w.fx) if (f.kind !== 'ghost') effect(f, w)
  const vignette = c.createRadialGradient(
    ax,
    ay,
    Math.min(width, height) * 0.29,
    ax,
    ay,
    Math.hypot(width, height) * 0.56,
  )
  vignette.addColorStop(0, '#00000000')
  vignette.addColorStop(1, w.hurt > 0 ? '#ae0d0de3' : r.rev >= 70 ? '#99060c99' : '#020511c2')
  c.fillStyle = vignette
  c.fillRect(x0, y0, width, height)
  c.lineWidth = 0.75
  c.strokeStyle = '#cbe4f637'
  c.beginPath()
  for (let i = 0; i < 83; i++) {
    const x = x0 + ((i * 117.5 + t * 53) % width),
      y = y0 + ((i * 293.7 + t * 550) % height)
    c.moveTo(x, y)
    c.lineTo(x + 1.8, y + 16)
  }
  c.stroke()
  const b = w.boss
  if (b && dist(b, p) > 200 && !w.closing) {
    const x = clamp(b.x, x0 + 24, x0 + width - 24),
      y = clamp(b.y, y0 + 135, y0 + height - 116)
    if (Math.abs(b.x - x) + Math.abs(b.y - y) > 50) ray(x, y, Math.atan2(b.y - y, b.x - x), 18, red, 17)
  }
}
