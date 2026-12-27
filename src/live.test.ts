import { describe, expect, it } from 'vitest'
import { LiveSlideDetector } from './live'

describe('LiveSlideDetector', () => {
  const A = new Uint8Array(64 * 36).fill(200), B = new Uint8Array(64 * 36).fill(60)
  it('違いが続いたら、変わり始めた時刻を返す', () => {
    const d = new LiveSlideDetector()
    expect([d.push(A, 0), d.push(A, 0.5), d.push(B, 1), d.push(B, 1.5)]).toEqual([null, null, null, 1])
  })
  it('文字だけが入れ替わる程度の違いも見つける', () => {
    const t = new Uint8Array(64 * 36).fill(240), u = new Uint8Array(t); for (let i = 0; i < 64 * 36 * 0.05; i++) u[i * 20] = 20
    const d = new LiveSlideDetector()
    expect([d.push(t, 0), d.push(u, 0.5), d.push(u, 1)]).toEqual([null, null, 0.5])
  })
  it('同じ画像のノイズは無視する', () => {
    const t = new Uint8Array(64 * 36).fill(200), u = new Uint8Array(t.map((v, i) => v + (i % 7) - 3))
    const d = new LiveSlideDetector()
    expect([d.push(t, 0), d.push(u, 0.5), d.push(t, 1), d.push(u, 1.5)]).toEqual([null, null, null, null])
  })
  // 画面を録るとき：右下に、ずっと動く人の映像がある
  const N = 64 * 36
  const isCam = (i: number) => i % 64 >= 48 && Math.floor(i / 64) >= 27   // 右下の 16x9 = 全体の約6%
  let seed = 1; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31
  const frame = (base: Uint8Array) => Uint8Array.from(base, (v, i) => (isCam(i) ? Math.floor(rnd() * 255) : v))
  const slideA = new Uint8Array(N).fill(240), slideB = Uint8Array.from(slideA, (v, i) => (i % 20 === 0 ? 20 : v))
  it('画面：ずっと動く人の映像があっても、スライドが変わったとは言わない', () => {
    const d = new LiveSlideDetector({ ignoreMoving: true })
    const out = Array.from({ length: 40 }, (_, k) => d.push(frame(slideA), k * 0.5))
    expect(out.filter((x) => x !== null)).toEqual([])
  })
  it('画面：人の映像が動いていても、スライドの切り替わりは見つける', () => {
    const d = new LiveSlideDetector({ ignoreMoving: true })
    for (let k = 0; k < 10; k++) d.push(frame(slideA), k * 0.5)
    expect([d.push(frame(slideB), 5), d.push(frame(slideB), 5.5)]).toEqual([null, 5])
  })
  it('無視しない設定だと、人の映像の動きで誤って区切ってしまう（だから画面では無視する）', () => {
    const d = new LiveSlideDetector()
    const out = Array.from({ length: 40 }, (_, k) => d.push(frame(slideA), k * 0.5))
    expect(out.filter((x) => x !== null).length).toBeGreaterThan(0)
  })
  it('一瞬の動きは無視する', () => {
    const d = new LiveSlideDetector()
    expect([d.push(A, 0), d.push(B, 0.5), d.push(A, 1), d.push(A, 1.5)]).toEqual([null, null, null, null])
  })
})
