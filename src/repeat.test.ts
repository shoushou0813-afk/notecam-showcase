import { describe, expect, it } from 'vitest'
import { collapseRepeats, collapseText, repeatedChars, repeatedRanges, replaceRange, UNHEARD, type Chunk } from './repeat'

const c = (a: number, b: number | null, text: string): Chunk => ({ timestamp: [a, b], text })

describe('くり返しの暴走をまとめる', () => {
  it('文の中で長く続く同じ言葉は、1回ぶんにする。前後の話は残す', () =>
    expect(collapseText('そうなんですけど、' + 'もう一度、'.repeat(100) + '次に行きます')).toBe('そうなんですけど、もう一度…、次に行きます'))
  it('間に空白が入るくり返しも、まとめる', () => expect(collapseText('次のページです。 '.repeat(30)).length).toBeLessThan(25))
  it('本当に言いそうな短いくり返しは、変えない', () => {
    for (const t of ['はいはいはいはい', 'そうそうそうそう', 'まあまあまあまあまあまあ、落ち着いて']) expect(collapseText(t)).toBe(t)
  })
  it('少しずつ変えながら続く暴走は、聞き取れない所と示す', () =>
    expect(collapseText('私は、私は、私が、私が、私は、私を、私が、私を、私を、私は、私に、私が、私に、私を、私に、私に、私の、私に、私は、私の、私の、私が、私の、私を')).toBe(UNHEARD))
  it('数字や、ふつうの長い文は変えない', () => {
    for (const t of ['売上は1000000円です', '雨が降るというのは、午前に降るということですか、午後に降るということですか']) expect(collapseText(t)).toBe(t)
  })
  it('同じ文が4つ以上並んだら1つにし、時刻は全体の範囲にする', () =>
    expect(collapseRepeats([c(0, 1, '前の話'), ...[1, 2, 3, 4].map((i) => c(i, i + 1, '次の章に進みます')), c(5, null, '次の話')]))
      .toEqual([c(0, 1, '前の話'), c(1, 5, '次の章に進みます…'), c(5, null, '次の話')]))
  it('同じ文が3つまで、または短い返事なら、そのまま残す', () => {
    const three = [1, 2, 3].map((i) => c(i, i + 1, 'ここまでですか')), short = [1, 2, 3, 4, 5].map((i) => c(i, i + 1, 'はい。'))
    expect(collapseRepeats(three)).toEqual(three); expect(collapseRepeats(short)).toEqual(short)
  })
  it('短い文に分かれて、言い方を変えながら続く暴走も、1つにまとめる。前後の話は残す', () => {
    const loop = ['野菜を切ることができるので、', '野菜を切ると、', '野菜を切るので、', '野菜を切るのを野菜を切るまで、', '野菜を切るのは、', '野菜を切るから、', '野菜を切るには、', '野菜を切ると、', '野菜を切るときに、', '野菜を切るのが、', '野菜を切るまで、', '野菜を切るので、']
    const all = ['それでは、前回の続きから始めます。', ...loop, '次は、江戸時代の町の暮らしについて話します。'].map((t, i) => c(i, i + 1, t))
    expect(collapseRepeats(all)).toEqual([all[0], all[1], c(2, 13, UNHEARD), all[13]])   // 始まりの1文は、本当の話かもしれないので残る
  })
  it('同じ言葉がよく出る、ふつうの授業の話は変えない', () => {
    const talk = ['需要が増えると、価格は上がります。', '逆に、需要が減ると、価格は下がります。', '供給が増えると、今度は価格が下がりますね。', 'では、需要と供給が両方増えたら、どうなるでしょうか。', 'この場合は、どちらの増え方が大きいかで決まります。', '教科書の図を見てください。', '需要の線が右に動いていますね。'].map((t, i) => c(i, i + 1, t))
    expect(collapseRepeats(talk)).toEqual(talk)
  })
  it('やり直す場所は、くり返しの所だけ。近い場所はつなげ、短いくり返しは入れない', () => {
    const list = [c(0, 5, '前の話をします'), c(5, 20, 'もう一度、'.repeat(40)), c(22, 30, 'もう一度、'.repeat(40)), c(30, 40, '次の話をします'), c(40, null, '私は、'.repeat(60))]
    expect(repeatedRanges(list, 60)).toEqual([{ start: 5, end: 30 }, { start: 40, end: 60 }])
    expect(repeatedRanges([c(0, 5, '今日は歴史の話です'), c(5, 6, 'はいはいはいはい')], 6)).toEqual([])
  })
  it('やり直した結果は、その場所だけに入れ、時刻をずらす', () =>
    expect(replaceRange([c(0, 5, '前'), c(5, 20, 'だめ'), c(20, 30, 'だめ'), c(30, 40, '後')], { start: 5, end: 30 }, [c(0, 10, '新しい文'), c(10, null, '続き')]))
      .toEqual([c(0, 5, '前'), c(5, 15, '新しい文'), c(15, 30, '続き'), c(30, 40, '後')]))
  it('くり返しの量は、ふつうの文なら0、暴走なら大きい', () => {
    expect(repeatedChars([c(0, 5, '今日は歴史の話をします')])).toBe(0)
    expect(repeatedChars([c(0, 30, '私は、'.repeat(150))])).toBeGreaterThan(400)
  })
})
