import type { Mark, SlideBlock, Utterance } from './types'

/**
 * 区切りと文から、スライドごとのまとまりを作る。
 * 区切りを leadSec（0〜5）だけ早め、文の「始まり」が入る区間のスライドに入れる。
 */
export function align(marks: Mark[], utterances: Utterance[], leadSec = 2): SlideBlock[] {
  const lead = Math.min(Math.max(leadSec, 0), 5)
  type Span = { start: number; slide: number | null; isPause: boolean }
  const spans: Span[] = []
  for (const m of [...marks].sort((a, b) => a.atSec - b.atSec)) {
    let start = Math.max(0, m.atSec - lead)
    const prev = spans[spans.length - 1]
    if (prev) start = Math.max(start, prev.start)
    spans.push({ start, slide: m.kind === 'slide' ? m.slide ?? null : null, isPause: m.kind === 'pause' })
  }
  if (spans.length) spans[0].start = 0

  const bySlide = new Map<number, Utterance[]>()
  const outside: Utterance[] = []
  for (const u of [...utterances].sort((a, b) => a.startSec - b.startSec)) {
    if (u.manualSlide != null) {
      bySlide.set(u.manualSlide, [...(bySlide.get(u.manualSlide) ?? []), u])
      continue
    }
    let span: Span | undefined
    for (const s of spans) if (s.start <= u.startSec) span = s
    if (span && span.slide != null && !span.isPause) {
      bySlide.set(span.slide, [...(bySlide.get(span.slide) ?? []), u])
    } else outside.push(u)
  }
  const blocks: SlideBlock[] = [...bySlide.keys()].sort((a, b) => a - b).map((s) => ({ slide: s, utterances: bySlide.get(s)! }))
  if (outside.length) blocks.push({ slide: null, utterances: outside })
  return blocks
}
