/**
 * 撮っている最中に、スライドが変わったかを見つける（画像を1枚ずつ受け取る）
 * 代表の画像と比べて、違いが threshold を超える状態が confirm 回続いたら「変わった」。一瞬の動き（先生が横切る）は続かないので無視する
 */

const LEVEL = 25   // これより明るさが変わった画素を「変わった」とみなす

/** 変わった画素の割合（0〜1）。文字だけが入れ替わるスライドは、画素の差の平均だと小さすぎて見逃す（確かめ：平均で約0.01、この割合で約0.05）ので、割合で見る */
export function changedRatio(a: Uint8Array, b: Uint8Array, level = LEVEL, skip?: (i: number) => boolean): number {
  const n = Math.min(a.length, b.length)
  if (!n) return 0
  let c = 0
  for (let i = 0; i < n; i++) if (!skip?.(i) && Math.abs(a[i] - b[i]) > level) c++
  return c / n
}

export interface DetectorOptions {
  threshold?: number
  confirm?: number
  /**
   * 動き続けている場所を無視する（画面を録るとき用）。
   * Zoom の画面には、話している人の映像や時計など、ずっと動く部分がある。それをスライドの切り替わりと数えないため、
   * 直前の画像と比べて「よく変わる場所」を覚えておき、そこは比べない。スライドの切り替わりは1回変わって止まるので、覚えられない
   * ※ カメラでは使わない（手ぶれで全体が動き、全部を無視してしまう）
   */
  ignoreMoving?: boolean
}

export class LiveSlideDetector {
  private ref?: Uint8Array
  private prev?: Uint8Array
  private moving?: Float32Array   // 場所ごとの「よく変わる度合い」（0〜1）。最近よく変わった場所ほど大きい
  private pending = 0
  private firstT = 0
  private threshold: number
  private confirm: number
  private ignoreMoving: boolean
  constructor(opts: DetectorOptions = {}) {
    this.threshold = opts.threshold ?? 0.025   // 仮の値。実際の教室の見本で決め直す（未確認）
    this.confirm = opts.confirm ?? 2
    this.ignoreMoving = opts.ignoreMoving ?? false
  }
  private isMoving = (i: number) => (this.moving?.[i] ?? 0) >= 0.3

  /** 変わったときだけ、変わり始めた時刻を返す。それ以外は null */
  push(thumb: Uint8Array, t: number): number | null {
    if (this.ignoreMoving) {
      if (this.prev) {
        this.moving ??= new Float32Array(thumb.length)
        for (let i = 0; i < thumb.length; i++) this.moving[i] = this.moving[i] * 0.8 + (Math.abs(thumb[i] - this.prev[i]) > LEVEL ? 0.2 : 0)
      }
      this.prev = thumb
    }
    if (!this.ref) { this.ref = Uint8Array.from(thumb); return null }
    // 動き続けている場所は、基準の画像も今の画像に合わせておく（止まったあとに「違う」と数えないため）
    if (this.moving) for (let i = 0; i < thumb.length; i++) if (this.isMoving(i)) this.ref[i] = thumb[i]
    if (changedRatio(this.ref, thumb, LEVEL, this.moving ? this.isMoving : undefined) > this.threshold) {
      if (this.pending === 0) this.firstT = t
      this.pending++
      if (this.pending >= this.confirm) { this.ref = Uint8Array.from(thumb); this.pending = 0; return this.firstT }
    } else this.pending = 0
    return null
  }
  /** 手で区切ったとき：今の画像を新しい基準にする */
  reset() { this.ref = undefined; this.pending = 0 }
}
