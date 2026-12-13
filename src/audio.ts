import type { Sound } from './world.ts'
// Short plucked pentatonic phrases and hand synthesized bells.
class Soundscape {
  ctx?: AudioContext
  bus?: GainNode
  music = true
  fx = true
  hidden = false
  mode = 0
  last: Partial<Record<Sound, number>> = {}
  beat = 0
  init() {
    if (!window.AudioContext) return
    if (!this.ctx) {
      const c = (this.ctx = new AudioContext())
      const g = (this.bus = c.createGain()),
        lim = c.createDynamicsCompressor()
      g.gain.value = 0.58
      g.connect(lim)
      lim.connect(c.destination)
      setInterval(() => this.playMusic(), 480)
    }
    if (this.ctx.state === 'suspended' && !this.hidden) this.ctx.resume().catch(() => {})
  }
  tone(
    freq: number,
    len: number,
    vol: number,
    type: OscillatorType = 'sine',
    end = freq,
    delay = 0,
    rise = 0.007,
  ) {
    const c = this.ctx!
    const t = c.currentTime + delay,
      o = c.createOscillator(),
      g = c.createGain()
    o.type = type
    o.frequency.setValueAtTime(freq, t)
    o.frequency.exponentialRampToValueAtTime(end, t + len)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(vol, t + rise)
    g.gain.exponentialRampToValueAtTime(0.0001, t + len)
    o.connect(g)
    g.connect(this.bus!)
    o.start(t)
    o.stop(t + len + 0.02)
  }
  playMusic() {
    if (!this.ctx || !this.music || this.hidden) return
    const b = this.beat++ % 32
    const base = this.mode === 2 ? 123.47 : 146.83
    const seq = [0, 3, 5, 7, 10, 12, 15]
    const phrase = [
      3, -1, 2, 1, 0, -1, -1, -1, 5, 4, 3, -1, 1, -1, 2, -1, 3, -1, 5, 6, 4, -1, -1, -1, 2, 1, 0, -1, 1,
      -1, -1, -1,
    ]
    if (b % 8 === 0) {
      this.tone(base / 2, 5.5, 0.19, 'sine', base / 2.01, 0, 0.65)
      this.tone(base * 0.75, 4, 0.095, 'triangle', base * 0.748, 0.2, 0.7)
    }
    if (this.mode && b % (this.mode === 2 ? 1 : 2) === 0) this.tone(101, 0.4, 0.22, 'sine', 41)
    if (phrase[b] >= 0) {
      const f = base * 2 ** (seq[phrase[b]] / 12) * 2
      this.tone(f, 1.65, 0.075, 'triangle')
      this.tone(f * 2.01, 0.6, 0.026)
      this.tone(f, 1.3, 0.022, 'sine', f, 0.32)
    }
  }
  sound = (id: Sound) => {
    if (!this.ctx || !this.fx || this.hidden) return
    const t = this.ctx.currentTime
    if (t - (this.last[id] ?? -1) < (id === 'coin' || id === 'kill' ? 0.12 : 0.055)) return
    this.last[id] = t
    const v = 0.94 + 0.12 * Math.random()
    switch (id) {
      case 'level':
        for (const [i, f] of [392, 587, 784, 1175].entries())
          this.tone(f, 0.94, 0.12, 'sine', f, i * 0.072)
        break
      case 'bus':
        this.tone(523, 0.75, 0.22, 'sine')
        this.tone(392, 1, 0.23, 'sine', 392, 0.31)
        this.tone(86, 0.85, 0.17, 'triangle', 48)
        break
      case 'phone':
        for (let i = 0; i < 2; i++)
          for (const f of [440, 480]) this.tone(f, 0.47, 0.074, 'sine', f, i * 0.55)
        break
      case 'tap':
        this.tone(640, 0.16, 0.072, 'triangle', 310)
        break
      case 'hit':
        this.tone(172 * v, 0.095, 0.14, 'triangle', 53)
        break
      case 'kill':
        this.tone(244 * v, 0.2, 0.08, 'triangle', 44)
        break
      case 'cut':
        this.tone(464 * v, 0.12, 0.05, 'triangle', 105)
        break
      case 'dash':
        this.tone(123, 0.25, 0.11, 'triangle', 685)
        break
      case 'skill':
        this.tone(195, 0.78, 0.34, 'triangle', 48)
        this.tone(765, 0.82, 0.11, 'sine', 220)
        break
      case 'knock':
        this.tone(122, 0.36, 0.45, 'sine', 64)
        this.tone(370, 0.18, 0.36, 'triangle', 180)
        this.tone(815, 0.09, 0.21)
        break
      case 'coin':
        this.tone(1000 * v, 0.18, 0.034)
        break
      case 'ouch':
        this.tone(124, 0.27, 0.25, 'triangle', 32)
        break
      case 'calm':
        this.tone(500, 1, 0.11, 'sine', 200)
        break
      case 'fail':
        this.tone(183, 2.3, 0.24, 'triangle', 45)
        break
      case 'buy':
        this.tone(684, 0.33, 0.095)
        this.tone(914, 0.5, 0.09, 'sine', 914, 0.08)
        break
      case 'seal':
        this.tone(82, 3, 0.5, 'sine', 43)
      case 'bell': {
        const f = id === 'seal' ? 147 : 587
        for (const k of [1, 2.02, 2.93, 4.2]) this.tone(f * k, 2.6, 0.16 / k)
      }
    }
  }
}
export const audio = new Soundscape()
