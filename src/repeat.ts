/**
 * 文字起こしの「くり返しの暴走」を見つけて、まとめる（画面に依存しない計算）。
 * Whisper は、声が遠い・周りがうるさい所で、同じ言葉を何百文字も書き続けることがある。その間の話は消えてしまう。
 * 実際の録音では、30秒ほどの間に500〜1,000文字の同じ言葉が続いた
 */
export interface Chunk { timestamp: [number, number | null]; text: string }

const MIN_TIMES = 4          // この回数以上、続けて同じなら「くり返し」とみなす
const MIN_CHARS = 20         // くり返し全体がこれより短いものは、そのまま残す（「はいはいはいはい」など、本当に言うことがある）
const SAME_MIN_CHARS = 5     // 同じ文が並ぶときの、1文の最小の長さ（「はい。」が続くのは、ふつうの会話でもある）

export const UNHEARD = '（聞き取れない所）'

/**
 * 「私は、私に、私を、私の、…」のように、少しずつ変えながら続く暴走か。並んだ2文字の種類の割合で見る。
 * 実際の録音では、暴走した文は 0.30 以下、ふつうの会話は 0.65 以上だった
 */
export function isGarbled(text: string): boolean {
  const n = text.length - 1
  if (n < 60) return false
  const pairs = new Set<string>()
  for (let i = 0; i < n; i++) pairs.add(text.slice(i, i + 2))
  return pairs.size / n < 0.4
}

/** 1つの文の中のくり返しを、1回ぶんと「…」にまとめる。それでも意味のない文は、もっともらしい間違いとして残さず、聞き取れないと示す */
export function collapseText(text: string): string {
  const short = text.replace(/(.{1,60}?)\1{3,}/gsu, (all, unit: string) => (all.length < MIN_CHARS ? all : `${unit.trim()}…`))
  return isGarbled(short) ? UNHEARD : short
}

const WINDOW_CHARS = 100     // 何文字ぶんの文をつなげて見るか（30秒の話は、だいたい150〜200文字）
const pairsOf = (t: string) => Array.from({ length: Math.max(0, t.length - 1) }, (_, i) => t.slice(i, i + 2))

/**
 * 「野菜を切ると、」「野菜を切るので、」のように、短い文に分かれて、言い方を変えながら続く暴走の場所。1文ずつ見ても短すぎて分からないので、続く文をつなげて見る。
 * 実際の録音の16場面（30秒ずつ）では、暴走は 0.34〜0.46、ふつうの話は 0.70 以上だった。範囲に入っても、ほかの文と重なりの少ない文は、ふつうの話として残す
 */
export function garbledRun(texts: string[]): boolean[] {
  const bad = texts.map(() => false)
  for (let i = 0; i < texts.length; i++) {
    let j = i, all = ''
    while (j < texts.length && all.length < WINDOW_CHARS) all += texts[j++]
    if (all.length < WINDOW_CHARS) break
    if (j - i < 3) continue   // 長い文が1つか2つだけのときは、文ごとの見分け（isGarbled）に任せる
    const count = new Map<string, number>(), pairs = pairsOf(all)
    for (const p of pairs) count.set(p, (count.get(p) ?? 0) + 1)
    if (count.size / pairs.length >= 0.5) continue
    for (let k = i; k < j; k++) {
      const own = pairsOf(texts[k]), again = own.filter((p) => count.get(p)! >= 3).length
      if (own.length && again / own.length >= 0.5) bad[k] = true
    }
  }
  return bad
}

/** くり返しを、文の中・同じ文の並び・言い方を変えながら続く文の順に、1つにまとめる。時刻は、まとめた範囲の始まりと終わりにする */
export function collapseRepeats(chunks: Chunk[]): Chunk[] {
  const same = collapseSame(chunks), bad = garbledRun(same.map((c) => c.text.trim())), out: Chunk[] = []
  same.forEach((c, i) => {
    if (!bad[i]) return out.push(c)
    if (bad[i - 1]) out[out.length - 1] = { ...out[out.length - 1], timestamp: [out[out.length - 1].timestamp[0], c.timestamp[1]] }
    else out.push({ text: UNHEARD, timestamp: c.timestamp })
  })
  return out
}

/** 文の中のくり返しと、続けて並ぶ同じ文 */
function collapseSame(chunks: Chunk[]): Chunk[] {
  const out: Chunk[] = []
  for (let i = 0; i < chunks.length;) {
    const text = chunks[i].text.trim()
    let j = i + 1
    while (j < chunks.length && chunks[j].text.trim() === text) j++
    if (j - i >= MIN_TIMES && text.length >= SAME_MIN_CHARS) {
      out.push({ text: `${collapseText(text)}…`.replace(/…+$/, '…'), timestamp: [chunks[i].timestamp[0], chunks[j - 1].timestamp[1]] })
    } else for (let k = i; k < j; k++) out.push({ ...chunks[k], text: collapseText(chunks[k].text) })
    i = j
  }
  return out
}

const length = (c: Chunk[]) => c.reduce((n, x) => n + x.text.trim().length, 0)
/** くり返しで増えている文字の数。0 ならくり返しなし */
export const repeatedChars = (chunks: Chunk[]) => Math.max(0, length(chunks) - length(collapseRepeats(chunks)))

/**
 * くり返しの場所（秒）。文字にし直すのは、ここだけにする（まるごとやり直すと時間が倍かかり、読めていた所まで変わる）。
 * 近い場所は1つにつなげる。end は、録音の終わりまで分からないとき（null）に使う
 */
export function repeatedRanges(chunks: Chunk[], end: number, minChars = 30, joinSec = 5): { start: number; end: number }[] {
  const bad = garbledRun(chunks.map((c) => c.text.trim())), out: { start: number; end: number; chars: number }[] = []
  for (let i = 0; i < chunks.length;) {
    let j = i + 1
    while (j < chunks.length && chunks[j].text.trim() === chunks[i].text.trim()) j++   // 同じ文の並び
    const cut = length(chunks.slice(i, j)) - length(collapseSame(chunks.slice(i, j)))
    for (let k = i; k < j; k++) if (cut > 0 || bad[k]) {
      const a = chunks[k].timestamp[0] ?? 0, b = chunks[k].timestamp[1] ?? end, last = out[out.length - 1]
      const chars = bad[k] ? chunks[k].text.trim().length : cut / (j - i)
      if (last && a - last.end <= joinSec) { last.end = Math.max(last.end, b); last.chars += chars } else out.push({ start: a, end: b, chars })
    }
    i = j
  }
  return out.filter((r) => r.chars >= minChars && r.end > r.start).map(({ start, end }) => ({ start, end }))
}

/** range の中の文を、やり直した結果に入れ替える。始まりが範囲の中にある文を入れ替える */
export function replaceRange(chunks: Chunk[], range: { start: number; end: number }, again: Chunk[]): Chunk[] {
  const inside = (c: Chunk) => (c.timestamp[0] ?? 0) >= range.start && (c.timestamp[0] ?? 0) < range.end
  const at = chunks.findIndex(inside)
  if (at < 0) return chunks
  const moved = again.map((c): Chunk => ({ text: c.text, timestamp: [(c.timestamp[0] ?? 0) + range.start, Math.min(range.end, c.timestamp[1] === null ? range.end : c.timestamp[1] + range.start)] }))
  return [...chunks.slice(0, at), ...moved, ...chunks.slice(at).filter((c) => !inside(c))]
}
