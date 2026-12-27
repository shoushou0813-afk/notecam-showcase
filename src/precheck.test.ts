import { describe, expect, it } from 'vitest'
import { mask, maskInput, placeText, precheck, type PrecheckKind } from './precheck'
import type { SlideBlock, Utterance } from './types'

const u = (startSec: number, text: string): Utterance => ({ startSec, endSec: startSec + 1, text })
const input = (o: { title?: string; slide?: string; talk?: string }) => ({
  title: o.title ?? '授業', date: '2026-12-27',
  blocks: [{ slide: 1, utterances: o.talk ? [u(65, o.talk)] : [] }] as SlideBlock[], slideTexts: { 1: o.slide ?? '' },
})
const kinds = (text: string): PrecheckKind[] => precheck(input({ slide: text })).map((f) => f.kind)

describe('AI に入れる前の確認：見つける', () => {
  it.each<[string, PrecheckKind]>([
    ['連絡は taro.y+1@example.ac.jp まで', 'email'],
    ['ｔａｒｏ＠ｅｘａｍｐｌｅ．ｃｏｍ', 'email'],
    ['電話 03-1234-5678', 'phone'], ['(042)123-4567', 'phone'], ['０９０－１２３４－５６７８', 'phone'], ['09012345678', 'phone'], ['+81 90-1234-5678', 'phone'], ['0120-123-456', 'phone'],
    ['4111 1111 1111 1111', 'card'], ['378282246310005', 'card'],
    ['1234-5678-9018', 'mynumber'],
    ['sk-' + 'a1'.repeat(15), 'key'], ['AKIA' + 'A'.repeat(16), 'key'], ['-----BEGIN ' + 'PRIVATE KEY-----\nabc\n-----END ' + 'PRIVATE KEY-----', 'key'],
    ['パスワード：sakura', 'password'], ['Wi-Fi の password: abc!23', 'password'], ['パスコードは 482913 です', 'password'], ['暗証番号は1234', 'password'],
    ['https://us02web.zoom.us/j/81234567890?pwd=abc', 'link'], ['meet.google.com/abc-defg-hij', 'link'], ['https://docs.google.com/document/d/abc/edit', 'link'], ['ミーティングID: 812 3456 7890', 'link'], ['http://192.168.1.10/admin', 'link'], ['https://wiki.example.internal/a', 'link'],
    ['学籍番号：23K1234', 'idnum'], ['口座番号 1234567', 'idnum'], ['パスポート番号はTK1234567', 'idnum'],
    ['〒102-8160', 'address'], ['東京都千代田区富士見2-17-1', 'address'], ['神奈川県横浜市中区本町３丁目', 'address'],
    ['生年月日：平成17年4月1日', 'birth'], ['誕生日は2005/04/01', 'birth'],
    ['では田中さん、どうですか', 'name'], ['氏名：法政 太郎', 'name'],
    ['これはオフレコで', 'secret'], ['未発表のデータです', 'secret'], ['【社外秘】', 'secret'], ['CONFIDENTIAL', 'secret'],
    ['無断転載禁止', 'norepro'], ['本資料の複製を禁じます', 'norepro'], ['コピー禁止', 'norepro'], ['この講義は録画禁止です', 'norepro'],
    ['生成AIへの入力は禁止です', 'noai'], ['ＡＩに入力しないでください', 'noai'],
    ['© 2026 Example University', 'copyright'], ['All Rights Reserved.', 'copyright'],
  ])('%s', (text, kind) => expect(kinds(text)).toEqual([kind]))
})

describe('AI に入れる前の確認：ふつうの授業の文では出さない', () => {
  it.each([
    '1618年から1648年まで、三十年戦争', '2026-12-27 10:30', '3.14159265358979', '人口は 1,234,567,890 人', '1111 2222 3333 4444', '1234-5678-9012',
    '患者さんと学生さんと皆さん', '主君と諸君', '東京都の人口は1400万人', '神奈川県では2020-2025年に', 'パスワードは8文字以上にする', 'パスワードの管理', '未公開株', 'https://www.example.com/zoom', '学籍番号を書いてください', '徳川家康は1543年1月31日に生まれた', '名前を書く', '英語の password management',
    'https://www.corporate-example.com/', '健康診断の歴史', '買収の理論', 'https://example.local-news.com/',
    'ISBN 978-4-12-345678-9', '192.168.100.200', '著作権とは何か。AI を利用した研究', 'メールの@は「アットマーク」', '生成AIの利用が広がる', '',
  ])('%s', (text) => expect(kinds(text)).toEqual([]))
})

describe('場所と件数', () => {
  it('授業名・スライド・話の、どこにあるかをまとめる', () => {
    const f = precheck(input({ title: 'a@b.jp', slide: 'c@d.jp と e@f.jp', talk: 'g@h.jp です' }))
    expect(f).toHaveLength(1)
    expect(f[0].count).toBe(4)
    expect(placeText(f[0].places)).toBe('授業名・スライド1・話 01:05')
  })
  it('多いときは、はじめの3つと残りの数', () => {
    expect(placeText(['スライド1', 'スライド2', 'スライド3', 'スライド4', 'スライド5'])).toBe('スライド1・スライド2・スライド3 ほか2か所')
  })
})

describe('伏せ字', () => {
  it('連絡先と番号だけを替え、ほかの文字は変えない', () => {
    expect(mask('【社外秘】電話 ０３－１２３４－５６７８、a@b.jp まで。1648年')).toBe('【社外秘】電話 ［電話番号］、［メールアドレス］ まで。1648年')
    expect(mask('4111-1111-1111-1111 と 1234 5678 9018')).toBe('［カード番号］ と ［マイナンバー］')
  })
  it('授業名・スライド・話の全部を替え、元のデータは変えない', () => {
    const i = input({ title: 'a@b.jp', slide: '090-1234-5678', talk: 'c@d.jp です' })
    const m = maskInput(i)
    expect(precheck(m)).toEqual([])
    expect(m.blocks[0].utterances[0]).toEqual({ startSec: 65, endSec: 66, text: '［メールアドレス］ です' })
    expect(i.title).toBe('a@b.jp')
  })
  it('見出しは残して、中身だけを替える', () => {
    expect(mask('パスワード：sakura / 学籍番号 23K1234 / 田中さん / 氏名：法政 太郎')).toBe('パスワード：［パスワード］ / 学籍番号 ［番号］ / ［名前］さん / 氏名：［名前］')
    expect(mask('03-1234-5678 4111 1111 1111 1111')).toBe('［電話番号］ ［カード番号］')   // すぐ続いていても見落とさない
    expect(mask('参加は https://us02web.zoom.us/j/812?pwd=abc から')).toBe('参加は ［リンク］ から')
  })
  it('とても長い文でも、すぐ終わる', () => {
    const t = Date.now()
    precheck(input({ slide: 'a'.repeat(200000) + '無断'.repeat(20000) + '1'.repeat(50000) + '0-'.repeat(20000) + 'eyJ'.repeat(20000) + '東京都'.repeat(10000) + '田'.repeat(50000) + '-----BEGIN PRIVATE KEY-----'.repeat(300) }))
    expect(Date.now() - t).toBeLessThan(2000)
  })
})
