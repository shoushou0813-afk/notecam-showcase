export type MarkKind = 'slide' | 'outside' | 'pause' | 'resume'
export interface Mark { atSec: number; kind: MarkKind; slide?: number }
/** self：自分のマイク／other：PC の音（相手）。画面録画で「自分の声」を使ったときだけ付く */
export type Speaker = 'self' | 'other'
export interface Utterance { startSec: number; endSec: number; text: string; manualSlide?: number; speaker?: Speaker }
/** slide が null は「PDF外（その他の場面）」 */
export interface SlideBlock { slide: number | null; utterances: Utterance[] }
