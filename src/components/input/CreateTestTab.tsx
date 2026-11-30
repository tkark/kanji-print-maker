import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  Sparkles,
  ClipboardPaste,
  Loader2,
  AlertTriangle,
  AlertCircle,
  X,
} from 'lucide-react';
import type {
  DefaultQuestionTypeMode,
  FamilyBlendLevel,
  GradeLevel,
  KanjiInputItem,
  QuestionType,
  RubyMode,
  UserSettings,
} from '../../types';
import type { GenerationProgress } from '../../services/gemini';
import {
  createDefaultTestTitle,
  generateId,
} from '../../utils/kanjiUtils';
import { BulkInputModal } from './BulkInputModal';

interface CreateTestTabProps {
  settings: UserSettings;
  items: KanjiInputItem[];
  onChangeItems: (items: KanjiInputItem[]) => void;
  title: string;
  onChangeTitle: (title: string) => void;
  grade: GradeLevel;
  onChangeGrade: (grade: GradeLevel) => void;
  rubyMode: RubyMode;
  onChangeRubyMode: (mode: RubyMode) => void;
  blendLevel: FamilyBlendLevel;
  onChangeBlendLevel: (level: FamilyBlendLevel) => void;
  isGenerating: boolean;
  generationProgress: GenerationProgress | null;
  errorMessage: string | null;
  onClearError: () => void;
  onGenerate: () => void;
  onGoToSettings: () => void;
}

/**
 * 作成タブ：テスト基本設定とターゲット漢字リスト入力フォーム
 */
export const CreateTestTab: React.FC<CreateTestTabProps> = ({
  settings,
  items,
  onChangeItems,
  title,
  onChangeTitle,
  grade,
  onChangeGrade,
  rubyMode,
  onChangeRubyMode,
  blendLevel,
  onChangeBlendLevel,
  isGenerating,
  generationProgress,
  errorMessage,
  onClearError,
  onGenerate,
  onGoToSettings,
}) => {
  const [defaultTypeMode, setDefaultTypeMode] =
    useState<DefaultQuestionTypeMode>('writing');
  const [isBulkOpen, setIsBulkOpen] = useState(false);

  // 各入力欄への参照と、追加直後に自動フォーカスするためのID管理
  const inputRefs = useRef<Map<string, HTMLInputElement>>(new Map());
  const pendingFocusIdRef = useRef<string | null>(null);

  useEffect(() => {
    const targetId = pendingFocusIdRef.current;
    if (targetId) {
      const el = inputRefs.current.get(targetId);
      if (el) {
        el.focus();
        pendingFocusIdRef.current = null;
      }
    }
  }, [items]);

  const handleDefaultTypeChange = (mode: DefaultQuestionTypeMode) => {
    setDefaultTypeMode(mode);
    if (mode === 'writing' || mode === 'reading') {
      onChangeItems(items.map((item) => ({ ...item, type: mode })));
    }
  };

  const handleAddRow = (autoFocus: boolean = false) => {
    const newType: QuestionType =
      defaultTypeMode === 'reading' ? 'reading' : 'writing';
    const newId = generateId();
    if (autoFocus) {
      pendingFocusIdRef.current = newId;
    }
    onChangeItems([
      ...items,
      { id: newId, inputKanji: '', type: newType },
    ]);
  };

  const handleUpdateRow = (
    id: string,
    patch: Partial<KanjiInputItem>
  ) => {
    if (patch.type && defaultTypeMode !== 'custom') {
      setDefaultTypeMode('custom');
    }
    onChangeItems(
      items.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const handleDeleteRow = (id: string) => {
    if (items.length <= 1) {
      onChangeItems([
        {
          id: generateId(),
          inputKanji: '',
          type: defaultTypeMode === 'reading' ? 'reading' : 'writing',
        },
      ]);
      return;
    }
    onChangeItems(items.filter((item) => item.id !== id));
  };

  const handleBulkImport = (imported: KanjiInputItem[]) => {
    const nonEmpty = items.filter((i) => i.inputKanji.trim().length > 0);
    onChangeItems([...nonEmpty, ...imported]);
  };

  const validCount = items.filter((i) => i.inputKanji.trim().length > 0).length;
  const hasApiKey = settings.apiKey.trim().length > 0;

  return (
    <div className="max-w-3xl mx-auto space-y-5 pb-10">
      {!hasApiKey && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-amber-900">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-600" />
            <div className="text-xs leading-relaxed">
              <p className="font-bold">Gemini API キーが未設定です</p>
              <p>問題を生成するには、設定タブからご自身の API キーを登録してください。</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onGoToSettings}
            className="px-3.5 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 shrink-0"
          >
            設定タブへ移動
          </button>
        </div>
      )}

      {/* 基本設定カード */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <h2 className="text-base font-bold text-slate-800 border-b border-slate-100 pb-2.5">
          テストの基本設定
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              テストタイトル（空欄時は自動生成）
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => onChangeTitle(e.target.value)}
              placeholder={createDefaultTestTitle()}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              対象学年
            </label>
            <select
              value={grade}
              onChange={(e) => onChangeGrade(e.target.value as GradeLevel)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:border-indigo-500 outline-none"
            >
              <option value="1">小学1年生</option>
              <option value="2">小学2年生</option>
              <option value="3">小学3年生</option>
              <option value="4">小学4年生</option>
              <option value="5">小学5年生</option>
              <option value="6">小学6年生</option>
              <option value="junior_high">中学生</option>
              <option value="any">指定なし</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              デフォルトのルビ設定（対象外漢字）
            </label>
            <select
              value={rubyMode}
              onChange={(e) => onChangeRubyMode(e.target.value as RubyMode)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:border-indigo-500 outline-none"
            >
              <option value="above_grade">未習漢字のみON</option>
              <option value="all">すべてON</option>
              <option value="none">すべてOFF</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              デフォルト出題形式
            </label>
            <select
              value={defaultTypeMode}
              onChange={(e) =>
                handleDefaultTypeChange(
                  e.target.value as DefaultQuestionTypeMode
                )
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:border-indigo-500 outline-none"
            >
              <option value="writing">すべて書き取り</option>
              <option value="reading">すべて読み</option>
              <option value="custom">個別指定</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              家族・興味要素の混ぜ具合
            </label>
            <select
              value={blendLevel}
              onChange={(e) =>
                onChangeBlendLevel(e.target.value as FamilyBlendLevel)
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:border-indigo-500 outline-none"
            >
              <option value="none">なし（一般的な例文のみ）</option>
              <option value="low">ひかえめ（約3割）</option>
              <option value="medium">ふつう（5〜6割）</option>
              <option value="high">たっぷり（8割以上）</option>
            </select>
          </div>
        </div>
      </section>

      {/* ターゲット漢字リスト */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-800">
              ターゲット漢字リスト（{validCount}問）
            </h2>
            <p className="text-xs text-slate-500">
              例：無比、六臂、走る、工夫(くふう)
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsBulkOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-700 text-xs font-medium hover:bg-slate-100"
          >
            <ClipboardPaste className="w-4 h-4" />
            一括貼り付け
          </button>
        </div>

        <div className="space-y-2.5">
          {items.map((item, index) => (
            <div
              key={item.id}
              className="flex items-center gap-2 bg-slate-50/70 p-2 rounded-xl border border-slate-200"
            >
              <span className="w-6 text-center text-xs font-bold text-slate-400 shrink-0">
                {index + 1}
              </span>

              <div className="flex-1 min-w-0">
                <input
                  ref={(el) => {
                    if (el) inputRefs.current.set(item.id, el);
                    else inputRefs.current.delete(item.id);
                  }}
                  type="text"
                  value={item.inputKanji}
                  onChange={(e) =>
                    handleUpdateRow(item.id, { inputKanji: e.target.value })
                  }
                  onKeyDown={(e) => {
                    if (
                      e.key === 'Tab' &&
                      !e.shiftKey &&
                      index === items.length - 1
                    ) {
                      e.preventDefault();
                      handleAddRow(true);
                    }
                  }}
                  placeholder="漢字を入力（例：無比）"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 outline-none"
                />
                {item.previousSentence && (
                  <p className="text-[11px] text-indigo-600 mt-1 truncate">
                    前回例文を回避: {item.previousSentence}
                  </p>
                )}
              </div>

              {/* 書き／読みトグル（Tabキーは入力欄のみを遷移するよう tabIndex={-1}） */}
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 shrink-0">
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() =>
                    handleUpdateRow(item.id, { type: 'writing' })
                  }
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                    item.type === 'writing'
                      ? 'bg-white text-indigo-700 shadow-xs'
                      : 'text-slate-500'
                  }`}
                >
                  書き
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() =>
                    handleUpdateRow(item.id, { type: 'reading' })
                  }
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                    item.type === 'reading'
                      ? 'bg-white text-amber-700 shadow-xs'
                      : 'text-slate-500'
                  }`}
                >
                  読み
                </button>
              </div>

              <button
                type="button"
                tabIndex={-1}
                onClick={() => handleDeleteRow(item.id)}
                className="p-2 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 shrink-0"
                aria-label="行を削除"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => handleAddRow(false)}
          className="w-full py-2.5 rounded-xl border border-dashed border-slate-300 text-slate-600 text-sm font-medium hover:bg-slate-50 hover:border-slate-400 inline-flex items-center justify-center gap-1.5 transition-colors"
        >
          <Plus className="w-4 h-4" />
          漢字を追加する
        </button>
      </section>

      {/* APIエラー等の永続メッセージ表示 */}
      {errorMessage && (
        <div
          role="alert"
          className="bg-rose-50 border border-rose-300 text-rose-900 rounded-2xl p-4 flex items-start gap-2.5 shadow-xs"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-600" />
          <div className="flex-1 text-xs leading-relaxed">
            <p className="font-bold mb-0.5">エラーが発生しました</p>
            <p className="whitespace-pre-wrap break-words">{errorMessage}</p>
          </div>
          <button
            type="button"
            onClick={onClearError}
            className="p-1 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-100 shrink-0"
            aria-label="エラー表示を閉じる"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ストリーミング生成進捗パネル */}
      {isGenerating && generationProgress && (
        <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 space-y-2.5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-indigo-900">
            <span className="inline-flex items-center gap-1.5">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
              {generationProgress.phase === 'connecting'
                ? 'AIサーバーへ接続中...'
                : generationProgress.phase === 'retrying'
                  ? `サーバー混雑のため ${generationProgress.retryWaitSec ?? 3}秒後に再試行します（${generationProgress.retryAttempt}/${generationProgress.maxRetries}回目）...`
                  : generationProgress.completedCount === 0
                    ? '問題文を作成し始めています...'
                    : `問題を生成中（${generationProgress.completedCount} / ${generationProgress.totalCount} 問完了）`}
            </span>
            <span>
              {Math.round(
                (generationProgress.completedCount /
                  Math.max(1, generationProgress.totalCount)) *
                  100
              )}
              %
            </span>
          </div>

          <div className="w-full h-2 bg-indigo-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-indigo-600 transition-all duration-300"
              style={{
                width: `${Math.max(
                  generationProgress.phase === 'streaming' ? 8 : 3,
                  Math.round(
                    (generationProgress.completedCount /
                      Math.max(1, generationProgress.totalCount)) *
                      100
                  )
                )}%`,
              }}
            />
          </div>

          {generationProgress.latestKanji && generationProgress.latestSentence && (
            <p className="text-xs text-indigo-800 bg-white/80 rounded-xl px-3 py-2 border border-indigo-100 truncate">
              <span className="font-bold mr-1.5">
                [{generationProgress.latestKanji}]
              </span>
              {generationProgress.latestSentence}
            </p>
          )}
        </div>
      )}

      {/* 生成ボタン */}
      <div className="sticky bottom-20 sm:bottom-4 z-10">
        <button
          type="button"
          onClick={onGenerate}
          disabled={isGenerating || validCount === 0}
          className="w-full py-3.5 px-6 rounded-2xl bg-indigo-600 text-white font-bold text-base shadow-lg shadow-indigo-600/20 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 transition-all"
        >
          {isGenerating ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              {generationProgress && generationProgress.completedCount > 0
                ? `生成中...（${generationProgress.completedCount}/${validCount}問）`
                : `AIが問題を生成中...（${validCount}問）`}
            </>
          ) : (
            <>
              <Sparkles className="w-5 h-5" />
              問題を生成する（{validCount}問）
            </>
          )}
        </button>
      </div>

      <BulkInputModal
        isOpen={isBulkOpen}
        defaultType={defaultTypeMode === 'reading' ? 'reading' : 'writing'}
        onClose={() => setIsBulkOpen(false)}
        onImport={handleBulkImport}
      />
    </div>
  );
};
