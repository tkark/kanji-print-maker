import type {
  GradeLevel,
  KanjiInputItem,
  KanjiQuestion,
  KanjiTestSheet,
  QuestionType,
  RubyMode,
  TextSegment,
  WritingDirection,
} from '../types';

/**
 * 計算・変換・フォーマットロジックを集約するユーティリティモジュール
 */

/** 一意なIDを生成する */
export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** 現在日付からデフォルトのテストタイトル（YYYY/MM/DD 漢字テスト）を生成する */
export function createDefaultTestTitle(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}/${m}/${d} 漢字テスト`;
}

/** 学年コードを表示用日本語ラベルに変換する */
export function getGradeLabel(grade: GradeLevel): string {
  const map: Record<GradeLevel, string> = {
    '1': '小学1年生',
    '2': '小学2年生',
    '3': '小学3年生',
    '4': '小学4年生',
    '5': '小学5年生',
    '6': '小学6年生',
    junior_high: '中学生',
    any: '指定なし',
  };
  return map[grade] ?? '指定なし';
}

/** ひらがなをカタカナに変換する（書き取りマス目ルビのカタカナ表示用） */
export function hiraganaToKatakana(str: string): string {
  return str.replace(/[\u3041-\u3096]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) + 0x60)
  );
}

/** カタカナをひらがなに変換する（正規化用） */
export function katakanaToHiragana(str: string): string {
  return str.replace(/[\u30a1-\u30f6]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0x60)
  );
}

/** 書き取りマス目の横に表示するルビ文字列を指定表記に変換する */
export function formatWritingRuby(
  reading: string,
  script: 'hiragana' | 'katakana'
): string {
  return script === 'katakana'
    ? hiraganaToKatakana(reading)
    : katakanaToHiragana(reading);
}

/** 文字列に漢字が含まれているかを判定する */
export function containsKanji(text: string): boolean {
  return /[\u4e00-\u9faf\u3400-\u4dbf々〆ヵヶ]/.test(text);
}

/**
 * 対象外セグメントにルビを表示すべきかを判定する
 * - isTarget === true の場合は専用コンポーネント側で制御するため false を返す
 */
export function shouldShowSegmentRuby(
  segment: TextSegment,
  rubyMode: RubyMode
): boolean {
  if (segment.isTarget) return false;
  if (!segment.ruby || !containsKanji(segment.text)) return false;
  if (rubyMode === 'none') return false;
  if (rubyMode === 'all') return true;
  // 'above_grade' の場合は未習漢字フラグが true のときのみ表示
  return Boolean(segment.isAboveGrade);
}

/** 問題文セグメント配列をプレーンテキストに結合する */
export function joinSegmentsText(segments: TextSegment[]): string {
  return segments.map((s) => s.text).join('');
}

/** 一括テキスト貼付文字列をパースして KanjiInputItem 配列へ変換する */
export function parseBulkKanjiText(
  rawText: string,
  defaultType: QuestionType
): KanjiInputItem[] {
  // 改行、カンマ（半角・全角）、読点、タブで分割
  const tokens = rawText
    .split(/[\r\n,，、\t]+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0);

  return tokens.map((token) => ({
    id: generateId(),
    inputKanji: token,
    type: defaultType,
  }));
}

/** テストシートの正誤集計を計算する */
export interface TestScoreSummary {
  total: number;
  correct: number;
  incorrect: number;
  ungraded: number;
}

export function summarizeTestScore(questions: KanjiQuestion[]): TestScoreSummary {
  let correct = 0;
  let incorrect = 0;
  let ungraded = 0;
  for (const q of questions) {
    if (q.answerStatus === 'correct') correct++;
    else if (q.answerStatus === 'incorrect') incorrect++;
    else ungraded++;
  }
  return {
    total: questions.length,
    correct,
    incorrect,
    ungraded,
  };
}

/** 履歴横断で未克服（incorrect）の問題を抽出するための構造体 */
export interface UnmasteredQuestionEntry {
  testId: string;
  testTitle: string;
  testCreatedAt: string;
  question: KanjiQuestion;
}

/**
 * 全履歴から現在「× 間違えた」状態の問題を抽出する
 * 同一テストまたは新しい再テストで克服されたかどうかを分かりやすく表示するため、
 * 新しいテスト順に走査して抽出する。
 */
export function collectUnmasteredQuestions(
  history: KanjiTestSheet[]
): UnmasteredQuestionEntry[] {
  const entries: UnmasteredQuestionEntry[] = [];
  for (const sheet of history) {
    for (const q of sheet.questions) {
      if (q.answerStatus === 'incorrect') {
        entries.push({
          testId: sheet.id,
          testTitle: sheet.title,
          testCreatedAt: sheet.createdAt,
          question: q,
        });
      }
    }
  }
  return entries;
}

/** 印刷用ページレイアウト計算結果 */
export interface PrintLayoutMetrics {
  columns: 1 | 2;           // 1段組み or 2段組み（縦書き時は上下2段、横書き時は左右2列）
  boxSizeMm: number;        // 書き取りマス目の1辺サイズ (mm)
  fontSizePt: number;       // 問題文の基本フォントサイズ (pt)
  rubyFontSizePt: number;   // ルビのフォントサイズ (pt)
  readingBoxWidthMm: number;  // 読み解答枠の短辺 (mm)
  readingBoxLengthMm: number; // 読み解答枠の長辺 (mm)
  rowGapMm: number;         // 問題間の余白 (mm)
}

/**
 * 問題数・書字方向・用紙向きに応じて A4 1枚に収まる最適な印刷寸法を計算する
 */
export function calculatePrintLayoutMetrics(
  questionCount: number,
  direction: WritingDirection,
  orientation: 'portrait' | 'landscape'
): PrintLayoutMetrics {
  // 10問を超えたら2段組みにしつつ、マス目サイズと問題文の視認性（約2倍の文字サイズ）を確保する
  if (direction === 'vertical') {
    if (orientation === 'landscape') {
      if (questionCount <= 10) {
        return {
          columns: 1,
          boxSizeMm: 16,
          fontSizePt: 20,
          rubyFontSizePt: 9.5,
          readingBoxWidthMm: 7.5,
          readingBoxLengthMm: 28,
          rowGapMm: 1.5,
        };
      }
      // A4横・11問以上：上下2段組み
      return {
        columns: 2,
        boxSizeMm: 13,
        fontSizePt: 15,
        rubyFontSizePt: 7.5,
        readingBoxWidthMm: 6.5,
        readingBoxLengthMm: 24,
        rowGapMm: 0.5,
      };
    }
    // A4縦・縦書き
    if (questionCount <= 7) {
      return {
        columns: 1,
        boxSizeMm: 16.5,
        fontSizePt: 22,
        rubyFontSizePt: 10.5,
        readingBoxWidthMm: 8,
        readingBoxLengthMm: 32,
        rowGapMm: 1.5,
      };
    }
    if (questionCount <= 10) {
      return {
        columns: 1,
        boxSizeMm: 14,
        fontSizePt: 20,
        rubyFontSizePt: 9.5,
        readingBoxWidthMm: 7,
        readingBoxLengthMm: 28,
        rowGapMm: 0.5,
      };
    }
    // A4縦・11問以上：上下2段組み
    return {
      columns: 2,
      boxSizeMm: 13.5,
      fontSizePt: 17,
      rubyFontSizePt: 8.5,
      readingBoxWidthMm: 6.5,
      readingBoxLengthMm: 24,
      rowGapMm: 0.5,
    };
  }

  // 横書きの場合（10問を超えたら左右2段組み）
  if (orientation === 'landscape') {
    const useTwoCols = questionCount > 10;
    return {
      columns: useTwoCols ? 2 : 1,
      boxSizeMm: useTwoCols ? 13.5 : 16,
      fontSizePt: useTwoCols ? 17 : 21,
      rubyFontSizePt: useTwoCols ? 8.5 : 10,
      readingBoxWidthMm: 7.5,
      readingBoxLengthMm: 28,
      rowGapMm: useTwoCols ? 1 : 2,
    };
  }

  // A4縦・横書き
  const useTwoCols = questionCount > 10;
  return {
    columns: useTwoCols ? 2 : 1,
    boxSizeMm: useTwoCols ? 13 : 15,
    fontSizePt: useTwoCols ? 16 : 20,
    rubyFontSizePt: useTwoCols ? 8 : 9.5,
    readingBoxWidthMm: 7.5,
    readingBoxLengthMm: useTwoCols ? 24 : 30,
    rowGapMm: useTwoCols ? 1 : 2,
  };
}

/** 日時文字列を日本語の読みやすい形式にフォーマットする */
export function formatDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}/${m}/${d} ${hh}:${mm}`;
}
