/**
 * パーソナライズ漢字テストメーカー（MyKanjiTest）全データ型定義
 */

/** 対象学年レベル */
export type GradeLevel = '1' | '2' | '3' | '4' | '5' | '6' | 'junior_high' | 'any';

/** 出題形式（writing: 書き取り, reading: 読み） */
export type QuestionType = 'writing' | 'reading';

/** 対象外漢字のルビ表示モード */
export type RubyMode = 'none' | 'above_grade' | 'all';

/** 家族・興味要素の混ぜ具合 */
export type FamilyBlendLevel = 'none' | 'low' | 'medium' | 'high';

/** 書字方向（vertical: 縦書き, horizontal: 横書き） */
export type WritingDirection = 'vertical' | 'horizontal';

/** 正誤記録ステータス */
export type AnswerStatus = 'ungraded' | 'correct' | 'incorrect';

/** 家族メンバー情報 */
export interface FamilyMember {
  id: string;
  name: string;
  role: string;
  interests: string;
}

/** ユーザー設定（localStorage 保存用） */
export interface UserSettings {
  schemaVersion: number;
  apiKey: string;
  modelName: string; // デフォルト: 'gemini-4-hydrogen'
  defaultGrade: GradeLevel;
  defaultRubyMode: RubyMode;
  familyMembers: FamilyMember[];
  sharedTopics: string[];
}

/** 問題文を構成するテキストセグメント */
export interface TextSegment {
  text: string;
  ruby?: string;          // 漢字を含むセグメントの読み（ひらがな）
  isTarget?: boolean;     // 出題対象語句（書き取りのマス目 / 読みの傍線対象）
  isAboveGrade?: boolean; // 対象学年より難しい（未習の）漢字かどうか
}

/** 1問分の漢字問題データ */
export interface KanjiQuestion {
  id: string;
  inputKanji: string;        // ユーザーが指定したターゲット漢字（例: "無比", "六臂", "走る"）
  type: QuestionType;        // 'writing' | 'reading'
  targetKanji: string;       // マス目・傍線対象となる漢字部分（例: "無比", "六臂", "走"）
  targetReading: string;     // targetKanji の正しい読み（ひらがな、例: "むひ", "ろっぴ", "はし"）
  segments: TextSegment[];   // 問題文全体を構成するセグメント配列
  rubyMode: RubyMode;        // 問題ごとの対象外漢字ルビ表示設定
  usedFamilyContext: boolean;
  answerStatus: AnswerStatus;// 正誤記録（再テスト抽出に使用）
  sourceQuestionId?: string; // 再テスト元となった問題のID（追跡用）
  note?: string;             // 語彙の簡単な意味解説（解答シート等に任意表示）
}

/** 印刷レイアウト設定 */
export interface TestLayoutSettings {
  direction: WritingDirection;
  orientation: 'portrait' | 'landscape';
  writingRubyScript: 'hiragana' | 'katakana'; // 書き取りマス目の横のルビ表記
  includeAnswerSheet: boolean;
  showHeaderMeta: boolean;
}

/** 1回分の漢字テストシート */
export interface KanjiTestSheet {
  id: string;
  title: string;
  createdAt: string;
  grade: GradeLevel;
  questions: KanjiQuestion[];
  isPinned?: boolean;
  layout: TestLayoutSettings;
}

/** 作成フォーム用のターゲット漢字入力項目 */
export interface KanjiInputItem {
  id: string;
  inputKanji: string;
  type: QuestionType;
  previousSentence?: string; // 再テスト（新しい例文生成）時の前回文脈除外ヒント
  sourceQuestionId?: string; // 再テスト元の問題ID
}

/** デフォルト出題形式の選択値 */
export type DefaultQuestionTypeMode = 'writing' | 'reading' | 'custom';

/** 画面タブ種別 */
export type AppTab = 'create' | 'preview' | 'history' | 'settings';

/** JSONエクスポート／インポートのデータ形式 */
export interface ExportDataPayload {
  schemaVersion: number;
  exportedAt: string;
  settings: Omit<UserSettings, 'apiKey'> & { apiKey?: string };
  history: KanjiTestSheet[];
}
