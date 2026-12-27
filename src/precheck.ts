/**
 * AI に入れる前の確認。連絡先・番号・鍵・名前・資料の注意書きを、決まった形で探す。
 * 端末の中だけで調べる（AI は使わず、どこにも送らない）。見落としはあるので、「安全」とは言わない。
 * スライドの画像の中の文字は調べられない（文字のある PDF・授業名・話だけ）
 */
import { formatTimestamp } from './time'
import type { SlideBlock } from './types'

export type PrecheckKind = 'key' | 'password' | 'link' | 'email' | 'phone' | 'card' | 'mynumber' | 'idnum' | 'address' | 'birth' | 'name' | 'secret' | 'noai' | 'norepro' | 'copyright'
export interface Finding { kind: PrecheckKind; count: number; places: string[] }
export interface PrecheckInput { title: string; date: string; blocks: SlideBlock[]; slideTexts: Record<number, string> }

export const PRECHECK_LABEL: Record<PrecheckKind, string> = {
  key: 'システムの鍵', password: 'パスワード・暗証番号', link: '会議や共有ファイルのリンク',
  email: 'メールアドレス', phone: '電話番号らしい番号', card: 'カード番号らしい番号', mynumber: 'マイナンバーらしい番号',
  idnum: '学籍番号・口座などの番号', address: '住所', birth: '生年月日', name: '人の名前らしい呼び方',
  secret: '「社外秘」「オフレコ」などの言葉', noai: 'AI への入力を禁じる表示', norepro: '転載・複製を禁じる表示', copyright: '著作権の表示',
}
/** 伏せ字にできるもの（注意書きは、消すと決まりが分からなくなるので残す） */
export const MASK: Partial<Record<PrecheckKind, string>> = {
  key: '［鍵］', password: '［パスワード］', link: '［リンク］', idnum: '［番号］', address: '［住所］', birth: '［生年月日］', name: '［名前］',
  email: '［メールアドレス］', phone: '［電話番号］', card: '［カード番号］', mynumber: '［マイナンバー］',
}
export const canMask = (f: Finding[]) => f.some((x) => MASK[x.kind])

/** 全角の英数字・記号を半角にそろえる。「ー」も「-」になるので、RULES では「パスワ-ド」のように書く。元の文の位置と合うよう、文字数は変えない */
const normalize = (s: string) => s
  .replace(/[\uff01-\uff5e]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
  .replace(/[‐‑‒–—―−ー]/g, '-').replace(/\u3000/g, ' ')

const digits = (s: string) => s.replace(/\D/g, '')
/** カード番号の検算（Luhn） */
export const isCard = (s: string) => {
  const d = digits(s)
  if (!/^[2-6]/.test(d)) return false
  let sum = 0
  for (let i = 0; i < d.length; i++) { let n = Number(d[d.length - 1 - i]); if (i % 2) { n *= 2; if (n > 9) n -= 9 } sum += n }
  return sum % 10 === 0
}
/** マイナンバーの検算（最後の1桁が検査用の数字） */
export const isMyNumber = (s: string) => {
  const d = digits(s)
  if (/^(\d)\1+$/.test(d)) return false
  let sum = 0
  for (let n = 1; n <= 11; n++) sum += Number(d[11 - n]) * (n <= 6 ? n + 1 : n - 5)
  const r = sum % 11
  return Number(d[11]) === (r <= 1 ? 0 : 11 - r)
}

/** 「企業さん」「人事さん」のように、「さん」が付いても人の名前ではない言葉（言葉全体が同じときだけ） */
const COMMON = /^(?:企業|会社|御社|弊社|他社|各社|業者|人事|総務|経理|営業|広報|役員|役職|代表|面接官|担当|受付|事務|本社|支社|店舗|学校|大学|高校|先方|相手|何何|誰々|皆|確定|計画|予定|結果|資料|時間|仕事|文字|文字化|前回|次回|今回|最初|最後|板前|(?:寿司|床|本|魚|薬|花|八百|肉|酒|パン|居酒|ラーメン|電気|不動産)屋)$/
/** 「どなた先輩」「わんちゃん」のように、名前ではないかなの言葉 */
const KANA_WORD = /^(?:お|みな|みんな|どなた|じぶん|ほか|うち|おれ|ぼく|わん|にゃん|ばあ|じい|ねえ|にい|とう|かあ|あか|さすが|まさか|たしか|やはり|やっぱり|いつも|とにかく|いろんな|[こそあど]んな|すきな|だめな|いやな|へんな|ひまな|すごく|はやく|とても|かなり|めちゃ|まじ)/
/** 「さん」が付いても、名前ではない言葉（患者さん・学生さん など） */
const NOT_NAME = /(?:[者員師皆客母父兄姉娘嫁孫親達]|学生|年生|息子|大家|職人|芸人|社長|部長|課長|店長|会長|日本人|外国人|新人|先輩|後輩|主婦|神様|仏様)$/

/** 話し言葉の数字。録音の文字起こしでは、番号が「〇九〇の…」「ゼロキューゼロ」のようになる（「ー」は normalize で「-」になっている） */
const NUM = '(?:[0-9〇零一二三四五六七八九]|ゼロ|レイ|マル|イチ|ニ-?|サン|ヨン|ゴ-?|ロク|ナナ|ハチ|キュ[-ウ])'
const ZERO = '(?:[0〇零]|ゼロ|レイ|マル)'
/** 数字のすぐ後ろがこれなら、番号ではなく数の話（「パスワードは100文字まで」） */
const UNIT = '(?![0-9]|文字|桁|回|年|月|日|個|つ|通|種|件|人|万|円|字|％|%)'

/** くり返しには上限を付ける（長い文で止まらないように）。number は、前後に数字が続くものを除く。group は、空白をはさんで続くものも除く。label は、1つ目のかっこ（「パスワード：」などの見出し）を残して、その後ろだけを指す */
const RULES: { kind: PrecheckKind; re: RegExp; number?: boolean; group?: boolean; label?: boolean; ok?: (s: string) => boolean }[] = [
  { kind: 'key', re: /-----BEGIN [A-Z ]{0,30}PRIVATE KEY-----(?:[\s\S]{0,8000}?-----END [A-Z ]{0,30}PRIVATE KEY-----)?|\b(?:sk-[\w-]{20,200}|[sr]k_(?:live|test)_\w{16,200}|whsec_\w{16,200}|hf_[A-Za-z0-9]{20,200}|npm_[A-Za-z0-9]{30,200}|glpat-[\w-]{16,200}|AKIA[0-9A-Z]{16}|gh[pousr]_\w{30,200}|github_pat_\w{20,200}|AIza[\w-]{30,60}|xox[abprs]-[\w-]{10,200}|eyJ[\w-]{10,2000}\.eyJ[\w-]{10,2000}(?:\.[\w-]{1,2000})?)/g },
  { kind: 'key', re: /https:\/\/(?:hooks\.slack\.com\/(?:services|workflows)|discord(?:app)?\.com\/api\/webhooks)\/[!-~]{8,300}/gi },
  { kind: 'key', re: /(\bBearer\s{1,3})[\w.~+/=-]{16,2000}/g, label: true },
  { kind: 'key', re: /(\b[a-z][a-z0-9+]{1,20}:\/\/[^\s:@/]{0,64}:)[^\s@/]{1,100}(?=@)/gi, label: true },   // データベースなどの住所に書いたパスワード
  { kind: 'key', re: /((?:\b[A-Z][A-Z0-9]{0,30}(?:_[A-Z0-9]{1,30}){0,5}_(?:KEY|TOKEN|SECRET|PASSWORD|PASSWD|PWD)|\b(?:api|secret|access)[_-]?key)["']?\s{0,3}[:=]\s{0,3}["']?)[^\s"',;]{6,300}/gi, label: true },   // .env や設定ファイルの行
  { kind: 'password', re: /((?:パスワ-ド|パスコ-ド|暗証番号|セキュリティコ-ド|password|passcode)\s{0,3}[:=]\s{0,3})[!-~]{3,64}/gi, label: true },
  { kind: 'password', re: /((?:パスワ-ド|パスコ-ド|暗証番号|セキュリティコ-ド)[はが]\s{0,3})(?=[!-~]{0,63}\d)[!-~]{3,64}(?![!-~]|文字|桁|回|年|月|日|個|つ|通|種|件|人|万|円)/g, label: true },   // 「パスワードは1234です」。数字のないものは、説明の文と見分けられない
  { kind: 'password', re: /((?<![A-Za-z0-9_])(?:PW|PWD|PIN|PINコ-ド|認証コ-ド|確認コ-ド)\s{0,3}[:=はが]\s{0,3})(?=[!-~]{0,63}\d)[!-~]{4,64}/gi, label: true },
  { kind: 'password', re: /((?<![ァ-ヶ])パス[はが]\s{0,3})(?=[a-z][!-~]{0,62}\d)[!-~]{5,64}/gi, label: true },
  { kind: 'password', re: new RegExp(`((?:パスワ-ド|パスコ-ド|暗証番号)[はが、]?\\s{0,3})(?:[^\\s\\d、。:=はがのを]{0,10}\\d{3,20}${UNIT}|[〇零一二三四五六七八九]{4,12}(?![〇零一二三四五六七八九十百千万]))`, 'g'), label: true },   // 「パスワードはさくら1234」「暗証番号は一二三四」
  { kind: 'link', re: /(?:https?:\/\/)?(?:[a-z0-9-]{1,40}\.)?(?:zoom\.us\/(?:j|w|my|s)\/|meet\.google\.com\/|teams\.(?:microsoft|live)\.com\/(?:l\/meetup-join|meet)|(?:docs|drive)\.google\.com\/|forms\.gle\/|sharepoint\.com\/|1drv\.ms\/|onedrive\.live\.com\/|dropbox\.com\/s|box\.com\/s\/)[!-~]{1,500}/gi },
  { kind: 'link', re: /https?:\/\/(?:localhost|10\.\d{1,3}|192\.168|172\.(?:1[6-9]|2\d|3[01])|[a-z0-9.-]{1,60}\.(?:local|internal|intra|corp|lan))(?![a-z0-9-])[!-~]{0,500}/gi },   // 社内システムの住所
  { kind: 'link', re: /((?:ミ-ティング|会議)\s?ID\s{0,3}[:はが]?\s{0,3})\d{3}[ -]?\d{3,4}[ -]?\d{3,4}/gi, label: true },
  { kind: 'email', re: /[A-Za-z0-9._%+-]{1,64}@(?:[A-Za-z0-9-]{1,63}\.){1,5}[A-Za-z]{2,24}/g },
  { kind: 'email', re: /[A-Za-z0-9._%+-]{1,64}\s?(?:アットマ-ク|アット|\[at\]|\(at\))\s?[A-Za-z0-9-]{1,63}(?:\s?(?:ドット|\.|\[dot\]|\(dot\))\s?[A-Za-z0-9-]{1,24}){1,5}/g },   // 読み上げたアドレス
  { kind: 'card', re: /\d{4}[ -]?\d{4}[ -]?\d{4}[ -]?\d{4}|3[47]\d{2}[ -]?\d{6}[ -]?\d{5}/g, number: true, group: true, ok: isCard },
  { kind: 'mynumber', re: /\d{4}[ -]?\d{4}[ -]?\d{4}/g, number: true, group: true, ok: isMyNumber },
  { kind: 'phone', re: /(?:\+81[ -]?|0)[5-9]0[ -]?\d{4}[ -]?\d{4}|(?:0120|0800)[ -]\d{3}[ -]\d{3,4}/g, number: true },
  // 市外局番から始まる番号は、区切りがあり、全部で10桁のときだけ（区切りのない10桁は、ほかの番号と見分けられない）
  { kind: 'phone', re: /(?:\+81[ -]?\d{1,4}|\(0\d{1,4}\)|0\d{1,4})[ -]?\d{1,4}-\d{4}/g, number: true, ok: (s) => digits(s).replace(/^81/, '0').length === 10 && /[-)].*-|^\+81/.test(s) },
  // 読み上げた番号：「〇九〇の一二三四の…」「ゼロキューゼロ、…」。数字だけの並びは、区切り方まで電話番号の形のときだけ
  { kind: 'phone', re: new RegExp(`${ZERO}(?:(?:[、,の ]| ?と ?)?${NUM}){9,10}(?!${NUM})`, 'g'), number: true, ok: (s) => /[^0-9、,のと ]/.test(s) || /^0\d{1,4}(?:[、,の ]| ?と ?)\d{1,4}(?:[、,の ]| ?と ?)\d{4}$/.test(s) },
  { kind: 'idnum', re: /((?:学籍|学生|受験|社員|会員|お客様|顧客|予約|注文|伝票|患者|診察券|口座|免許証?|免許証の|パスポ-ト|旅券|保険者|被保険者|在留カ-ド)番号\s{0,3}[:はが]?\s{0,3})(?=[A-Z0-9のー-]{0,15}\d|[〇零一二三四五六七八九]{4})[A-Z0-9〇零一二三四五六七八九](?:の?[A-Z0-9〇零一二三四五六七八九-]){3,19}/gi, label: true },
  { kind: 'idnum', re: /((?:インスタ(?:グラム)?|Instagram|ツイッタ-|Twitter|TikTok|Threads|LINE|(?<![A-Za-z])X)(?:の?(?:ID|アカウント))?\s{0,3}[:はが]?\s{0,3})@[A-Za-z0-9_.]{3,30}/gi, label: true },   // SNS のアカウント名
  { kind: 'address', re: /〒\s?\d{3}-?\d{4}|(?:東京都|北海道|(?:大阪|京都)府|[一-龠]{2,3}県)[^\s\d、。]{1,12}[市区町村][^\s\d、。]{0,12}\d{1,4}(?:丁目|番|-\d)[\d丁目番地号-]{0,15}/g },
  { kind: 'address', re: /[一-龠]{1,4}[市区町村][^\s\d、。のはがをにで]{1,10}\d{1,4}の\d{1,4}の\d{1,4}/g },   // 「北沢1の2の3」
  { kind: 'address', re: /[一-龠]{2,12}(?:\d{1,2}|[一二三四五六七八九十]{1,2})丁目(?:\d{1,3}番(?:\d{1,3}号?)?)?/g },
  { kind: 'birth', re: /((?:生年月日|誕生日)\s{0,3}[:はが]?\s{0,3})(?:(?:(?:明治|大正|昭和|平成|令和)?\d{1,4}年)?\d{1,2}月\d{1,2}日|\d{4}[-/.]\d{1,2}[-/.]\d{1,2})/g, label: true },
  { kind: 'name', re: /((?:氏名|お名前)\s{0,3}:\s{0,3})(?!未定|未記入|なし|不明|匿名)[^\s\d、。:]{1,12}(?:[ ][^\s\d、。:]{1,8})?/g, label: true },
  { kind: 'name', re: /(?<![ァ-ヶー])[ァ-ヶー]{2,5}(?=ちゃん|くん|先輩)/g, ok: (s) => !/^(?:ワン|ネコ|ニャン|バイト|サークル|ゼミ|クラス)$/.test(s) },
  { kind: 'name', re: /(\b[Mm]y name is |\b[Tt]his is (?=[A-Z][a-z]+ [A-Z][a-z]+ (?:from|speaking|at)\b))[A-Z][a-z]{1,15}(?: [A-Z][a-z]{1,15})?/g, label: true },   // 英語の名乗り
  { kind: 'name', re: /(?<![ぁ-んァ-ヶー一-龠々])[ぁ-ん]{2,4}(?=ちゃん(?!と))/g, ok: (s) => !KANA_WORD.test(s) },   // 「まいちゃん」
  { kind: 'name', re: /(?<![ぁ-んァ-ヶー一-龠々])[ぁ-ん]{2,4}(?=先輩)/g, ok: (s) => !KANA_WORD.test(s) && !/[いのもはがにでとをしる]$/.test(s) },   // 「さやか先輩」
  { kind: 'name', re: /[一-龠々]{2,4}(?=さん|くん)/g, ok: (s) => !NOT_NAME.test(s) && !COMMON.test(s) },   // 「君」は「主君」「諸君」と見分けられないので見ない
  { kind: 'secret', re: /社外秘|部外秘|取扱注意|関係者限り|オフレコ|ここだけの話|口外しない|口外(?:禁止|厳禁)|外に出さないで|内密に|未発表|未公開(?!株)|査読中|\bconfidential\b|\binternal use only\b/gi },
  { kind: 'noai', re: /AI[^。\n]{0,12}(?:入力|利用|使用|学習|アップロード)[^。\n]{0,8}(?:禁止|禁じ|厳禁|しないで|お断り)/g },
  { kind: 'norepro', re: /(?:転載|複製|転用|配布|コピ-|持ち出し|転送|録音|録画|撮影|掲載)[^。\n]{0,8}(?:禁止|禁じ|厳禁|しないで|お断り)/g },
  { kind: 'copyright', re: /©|\ball rights reserved\b|\bcopyright (?:\(c\)|\d{4})/gi },
]

export interface Hit { kind: PrecheckKind; start: number; end: number }
export function find(text: string): Hit[] {
  const s = normalize(text), hits: Hit[] = []
  for (const { kind, re, number, group, label, ok } of RULES) {
    re.lastIndex = 0
    for (let m = re.exec(s); m; m = re.exec(s)) {
      const start = m.index + (label ? m[1].length : 0), end = m.index + m[0].length
      const out = (number && (/[\d.-]/.test(s[start - 1] ?? '') || /^(?:\d|-\d)/.test(s.slice(end, end + 2))))
        || (group && (/(?:^|[^\d-])\d{4} $/.test(s.slice(Math.max(0, start - 6), start)) || /^ \d{4}(?![\d年])/.test(s.slice(end, end + 6))))   // 4桁ずつ続く表の数字
        || (ok && !ok(m[0]))
      if (out) { if (number) re.lastIndex = m.index + 1; continue }   // 番号は、1文字だけ進めて探し直す（電話番号のすぐ後ろにカード番号が続くときのため）
      if (hits.some((h) => start < h.end && h.start < end)) continue   // 先に見つけたものと重なる
      hits.push({ kind, start, end })
    }
  }
  return hits.sort((a, b) => a.start - b.start)
}

export function precheck({ title, blocks, slideTexts }: PrecheckInput): Finding[] {
  const found = new Map<PrecheckKind, Finding>()
  const add = (text: string, place: string) => {
    for (const { kind } of find(text)) {
      const f = found.get(kind) ?? { kind, count: 0, places: [] }
      f.count++
      if (!f.places.includes(place)) f.places.push(place)
      found.set(kind, f)
    }
  }
  add(title, '授業名')
  for (const b of blocks) {
    if (b.slide != null) add(slideTexts[b.slide] ?? '', `スライド${b.slide}`)
    for (const u of b.utterances) add(u.text, `話 ${formatTimestamp(u.startSec)}`)
  }
  return (Object.keys(PRECHECK_LABEL) as PrecheckKind[]).flatMap((k) => found.get(k) ?? [])
}

export const placeText = (places: string[]) => places.slice(0, 3).join('・') + (places.length > 3 ? ` ほか${places.length - 3}か所` : '')

export function mask(text: string): string {
  let out = '', at = 0
  for (const h of find(text)) {
    const to = MASK[h.kind]
    if (to) { out += text.slice(at, h.start) + to; at = h.end }
  }
  return out + text.slice(at)
}

/** 授業名・スライドの文字・話を、伏せ字にした写しを作る（保存してあるデータは変えない） */
export const maskInput = (i: PrecheckInput): PrecheckInput => ({
  ...i, title: mask(i.title),
  blocks: i.blocks.map((b) => ({ ...b, utterances: b.utterances.map((u) => ({ ...u, text: mask(u.text) })) })),
  slideTexts: Object.fromEntries(Object.entries(i.slideTexts).map(([k, t]) => [k, mask(t)])),
})
