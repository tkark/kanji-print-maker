import React, { useMemo, useState } from 'react';
import {
  Pin,
  Trash2,
  Eye,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  XCircle,
  MinusCircle,
  AlertCircle,
} from 'lucide-react';
import type { AnswerStatus, KanjiQuestion, KanjiTestSheet } from '../../types';
import {
  collectUnmasteredQuestions,
  formatDateTime,
  getGradeLabel,
  joinSegmentsText,
  summarizeTestScore,
} from '../../utils/kanjiUtils';
import { RetestModeModal } from './RetestModeModal';

interface HistoryTabProps {
  history: KanjiTestSheet[];
  onOpenSheetInPreview: (sheet: KanjiTestSheet) => void;
  onUpdateAnswerStatus: (
    sheetId: string,
    questionId: string,
    status: AnswerStatus
  ) => void;
  onTogglePin: (sheetId: string) => void;
  onDeleteSheet: (sheetId: string) => void;
  onCreateRetestSameSentence: (questions: KanjiQuestion[], title: string) => void;
  onCreateRetestNewSentence: (questions: KanjiQuestion[]) => void;
}

/**
 * 履歴＆再テストタブ：テスト一覧・正誤記録・未克服問題横断ピックアップ
 */
export const HistoryTab: React.FC<HistoryTabProps> = ({
  history,
  onOpenSheetInPreview,
  onUpdateAnswerStatus,
  onTogglePin,
  onDeleteSheet,
  onCreateRetestSameSentence,
  onCreateRetestNewSentence,
}) => {
  const [expandedSheetId, setExpandedSheetId] = useState<string | null>(
    history[0]?.id ?? null
  );
  const [showUnmasteredPanel, setShowUnmasteredPanel] = useState(false);
  const [selectedUnmasteredIds, setSelectedUnmasteredIds] = useState<
    Set<string>
  >(new Set());
  const [retestModalState, setRetestModalState] = useState<{
    isOpen: boolean;
    questions: KanjiQuestion[];
    defaultTitle: string;
  }>({ isOpen: false, questions: [], defaultTitle: '' });

  // ピン留めを先頭にし、その他は作成日時順を維持
  const sortedHistory = useMemo(() => {
    const pinned = history.filter((h) => h.isPinned);
    const unpinned = history.filter((h) => !h.isPinned);
    return [...pinned, ...unpinned];
  }, [history]);

  // 履歴横断の未克服（×）問題リスト
  const unmasteredEntries = useMemo(
    () => collectUnmasteredQuestions(history),
    [history]
  );

  const toggleSelectUnmastered = (qId: string) => {
    setSelectedUnmasteredIds((prev) => {
      const next = new Set(prev);
      if (next.has(qId)) next.delete(qId);
      else next.add(qId);
      return next;
    });
  };

  const selectAllUnmastered = () => {
    if (selectedUnmasteredIds.size === unmasteredEntries.length) {
      setSelectedUnmasteredIds(new Set());
    } else {
      setSelectedUnmasteredIds(
        new Set(unmasteredEntries.map((e) => e.question.id))
      );
    }
  };

  const openRetestModalFromUnmastered = () => {
    const picked = unmasteredEntries
      .filter((e) => selectedUnmasteredIds.has(e.question.id))
      .map((e) => e.question);
    if (picked.length === 0) return;
    setRetestModalState({
      isOpen: true,
      questions: picked,
      defaultTitle: '苦手問題まとめ再テスト',
    });
  };

  const openRetestModalFromSheet = (sheet: KanjiTestSheet) => {
    const incorrectList = sheet.questions.filter(
      (q) => q.answerStatus === 'incorrect'
    );
    if (incorrectList.length === 0) return;
    setRetestModalState({
      isOpen: true,
      questions: incorrectList,
      defaultTitle: `${sheet.title}（再テスト）`,
    });
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5 pb-10">
      {/* 履歴横断：すべての未克服（×）問題セクション */}
      <section className="bg-white rounded-2xl border border-rose-200 shadow-xs overflow-hidden">
        <button
          type="button"
          onClick={() => setShowUnmasteredPanel((v) => !v)}
          className="w-full px-5 py-3.5 bg-rose-50/70 flex items-center justify-between gap-3 text-left"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            <div>
              <h2 className="text-sm font-bold text-rose-950">
                すべてのテストの未克服（×）問題（{unmasteredEntries.length}問）
              </h2>
              <p className="text-xs text-rose-700">
                過去のテストで間違えた問題を横断してピックアップし、まとめテストを作成できます
              </p>
            </div>
          </div>
          {showUnmasteredPanel ? (
            <ChevronUp className="w-5 h-5 text-rose-600 shrink-0" />
          ) : (
            <ChevronDown className="w-5 h-5 text-rose-600 shrink-0" />
          )}
        </button>

        {showUnmasteredPanel && (
          <div className="p-4 space-y-3 border-t border-rose-100">
            {unmasteredEntries.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-3">
                現在「× 間違えた」が記録されている問題はありません。
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={selectAllUnmastered}
                    className="text-xs font-semibold text-indigo-600 hover:underline"
                  >
                    {selectedUnmasteredIds.size === unmasteredEntries.length
                      ? 'すべて解除'
                      : 'すべて選択'}
                  </button>
                  <button
                    type="button"
                    disabled={selectedUnmasteredIds.size === 0}
                    onClick={openRetestModalFromUnmastered}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    選んだ {selectedUnmasteredIds.size} 問で再テスト作成
                  </button>
                </div>

                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {unmasteredEntries.map((entry) => (
                    <label
                      key={entry.question.id}
                      className="flex items-start gap-2.5 p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={selectedUnmasteredIds.has(entry.question.id)}
                        onChange={() =>
                          toggleSelectUnmastered(entry.question.id)
                        }
                        className="mt-1 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-bold text-slate-800">
                            {entry.question.inputKanji}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px]">
                            {entry.question.type === 'writing' ? '書き' : '読み'}
                          </span>
                          <span className="text-slate-400 truncate">
                            ({entry.testTitle})
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5 truncate">
                          {joinSegmentsText(entry.question.segments)}
                        </p>
                      </div>
                    </label>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </section>

      {/* 過去のテスト一覧 */}
      {sortedHistory.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          まだ作成されたテスト履歴がありません。
        </div>
      ) : (
        <div className="space-y-3">
          {sortedHistory.map((sheet) => {
            const summary = summarizeTestScore(sheet.questions);
            const isExpanded = expandedSheetId === sheet.id;

            return (
              <div
                key={sheet.id}
                className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
              >
                {/* カードヘッダー */}
                <div className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedSheetId(isExpanded ? null : sheet.id)
                    }
                    className="flex-1 text-left min-w-0"
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      {sheet.isPinned && (
                        <Pin className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0" />
                      )}
                      <h3 className="font-bold text-sm text-slate-800 truncate">
                        {sheet.title}
                      </h3>
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                        {getGradeLabel(sheet.grade)}
                      </span>
                      {summary.incorrect > 0 && (
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-bold">
                          間違い {summary.incorrect}問
                        </span>
                      )}
                      {summary.correct > 0 && (
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-semibold">
                          〇 {summary.correct}/{summary.total}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">
                      {formatDateTime(sheet.createdAt)} ／ 全{summary.total}問
                    </p>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenSheetInPreview(sheet)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      開く
                    </button>
                    <button
                      type="button"
                      onClick={() => onTogglePin(sheet.id)}
                      className={`p-1.5 rounded-lg hover:bg-slate-100 ${
                        sheet.isPinned ? 'text-amber-500' : 'text-slate-400'
                      }`}
                      aria-label="ピン留め切替"
                    >
                      <Pin className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSheet(sheet.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      aria-label="履歴を削除"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* 展開時：問題ごとの正誤チェック & 単一テスト再テストボタン */}
                {isExpanded && (
                  <div className="border-t border-slate-100 bg-slate-50/60 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-600">
                        正誤チェック（タップで記録）
                      </span>
                      {summary.incorrect > 0 && (
                        <button
                          type="button"
                          onClick={() => openRetestModalFromSheet(sheet)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          間違えた {summary.incorrect} 問だけ再テスト
                        </button>
                      )}
                    </div>

                    <div className="space-y-2">
                      {sheet.questions.map((q, idx) => (
                        <div
                          key={q.id}
                          className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 text-xs">
                              <span className="font-bold text-slate-400">
                                ({idx + 1})
                              </span>
                              <span className="font-bold text-slate-800">
                                {q.inputKanji}
                              </span>
                              <span className="text-slate-400">
                                [{q.targetReading}]
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px]">
                                {q.type === 'writing' ? '書き' : '読み'}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 mt-1 truncate">
                              {joinSegmentsText(q.segments)}
                            </p>
                          </div>

                          {/* 〇 / × / 未採点 トグル */}
                          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateAnswerStatus(sheet.id, q.id, 'correct')
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                                q.answerStatus === 'correct'
                                  ? 'bg-emerald-600 text-white shadow-xs'
                                  : 'text-slate-500 hover:text-emerald-700'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              〇
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateAnswerStatus(
                                  sheet.id,
                                  q.id,
                                  'incorrect'
                                )
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                                q.answerStatus === 'incorrect'
                                  ? 'bg-rose-600 text-white shadow-xs'
                                  : 'text-slate-500 hover:text-rose-700'
                              }`}
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              ×
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateAnswerStatus(sheet.id, q.id, 'ungraded')
                              }
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs transition-colors ${
                                q.answerStatus === 'ungraded'
                                  ? 'bg-white text-slate-700 shadow-xs font-semibold'
                                  : 'text-slate-400'
                              }`}
                              title="未採点に戻す"
                            >
                              <MinusCircle className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <RetestModeModal
        isOpen={retestModalState.isOpen}
        targetCount={retestModalState.questions.length}
        onClose={() =>
          setRetestModalState((prev) => ({ ...prev, isOpen: false }))
        }
        onSelectSameSentence={() => {
          onCreateRetestSameSentence(
            retestModalState.questions,
            retestModalState.defaultTitle
          );
          setRetestModalState((prev) => ({ ...prev, isOpen: false }));
        }}
        onSelectNewSentence={() => {
          onCreateRetestNewSentence(retestModalState.questions);
          setRetestModalState((prev) => ({ ...prev, isOpen: false }));
        }}
      />
    </div>
  );
};
