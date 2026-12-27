import { describe, expect, it } from 'vitest'
import { align } from './align'
import type { Mark, Utterance } from './types'

const marks: Mark[] = [
  { atSec: 0, kind: 'slide', slide: 1 }, { atSec: 312, kind: 'slide', slide: 2 },
  { atSec: 700, kind: 'slide', slide: 3 }, { atSec: 705, kind: 'slide', slide: 2 }, { atSec: 900, kind: 'slide', slide: 3 },
]
const u = (s: number, text: string): Utterance => ({ startSec: s, endSec: s + 3, text })

describe('align：話をスライドに振り分ける', () => {
  it('worked example', () => {
    const b = align(marks, [u(5, 'a'), u(311, 'b'), u(699, 'c'), u(704, 'd'), u(899, 'e')], 2)
    expect(b.map((x) => x.slide)).toEqual([1, 2, 3])
    expect(b[1].utterances.map((x) => x.text)).toEqual(['b', 'd'])
    expect(b[2].utterances.map((x) => x.text)).toEqual(['c', 'e'])
  })
  it('境目と補正', () => {
    const b = align(marks, [u(309.9, 'x'), u(310, 'y')], 2)
    expect(b.find((x) => x.slide === 1)?.utterances[0].text).toBe('x')
    expect(b.find((x) => x.slide === 2)?.utterances[0].text).toBe('y')
  })
  it('最初の区切りが0秒でない／PDF外／休み／手動／区切りなし', () => {
    expect(align([{ atSec: 30, kind: 'slide', slide: 4 }], [u(1, 'h')]).map((x) => x.slide)).toEqual([4])
    const m: Mark[] = [{ atSec: 0, kind: 'slide', slide: 1 }, { atSec: 100, kind: 'outside' }, { atSec: 200, kind: 'slide', slide: 2 },
      { atSec: 300, kind: 'pause' }, { atSec: 400, kind: 'resume' }]
    const b = align(m, [u(50, 'p1'), u(150, 'o'), u(250, 'p2'), u(350, 'paused'), u(450, 'after')], 0)
    expect(b.map((x) => x.slide)).toEqual([1, 2, null])
    expect(b[2].utterances.map((x) => x.text)).toEqual(['o', 'paused', 'after'])
    expect(align(marks, [{ ...u(5, 'm'), manualSlide: 9 }]).map((x) => x.slide)).toEqual([9])
    expect(align([], [u(1, 'x')]).map((x) => x.slide)).toEqual([null])
  })
})
