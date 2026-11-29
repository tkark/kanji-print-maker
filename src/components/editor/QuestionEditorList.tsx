import React, { useState } from 'react';
import {
  ArrowUp,
  ArrowDown,
  Trash2,
  RefreshCw,
  Edit3,
  Check,
  Loader2,
  Users,
} from 'lucide-react';
import type { KanjiQuestion, RubyMode, TextSegment } from '../../types';
import {
  joinSegmentsText,
  shouldShowSegmentRuby,
} from '../../utils/kanjiUtils';

interface QuestionEditorListProps {
  questions: KanjiQuestion[];
  regeneratingId: string | null;
  onUpdateQuestion: (id: string, patch: Partial<KanjiQuestion>) => void;
  onSetAllRubyMode: (mode: RubyMode) => void;
  onMoveQuestion: (index: number, direction: 'up' | 'down') => void;
  onDeleteQuestion: (id: string) => void;
  onRegenerateQuestion: (question: KanjiQuestion, hint?: string) => void;
}

/**
 * 編集モード：生成済み問題のカード一覧（ルビ切替・インライン編集・1問再生成・並び替え）
 */
export const QuestionEditorList: React.FC<QuestionEditorListProps> = ({
  questions,
  regeneratingId,
  onUpdateQuestion,
  onSetAllRubyMode,
  onMoveQuestion,
  onDeleteQuestion,
  onRegenerateQuestion,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftSentence, setDraftSentence] = useState('');
  const [draftTargetKanji, setDraftTargetKanji] = useState('');
  const [draftTargetReading, setDraftTargetReading] = useState('');
  const [regenHints, setRegenHints] = useState<Record<string, string>>({});

  const startEditing = (q: KanjiQuestion) => {
    setEditingId(q.id);
    setDraftSentence(joinSegmentsText(q.segments));
    setDraftTargetKanji(q.targetKanji);
    setDraftTargetReading(q.targetReading);
  };

  /**
   * 編集内容を保存する。
   * 文章が変更された場合、targetKanji の位置を検出してセグメントを再構成する。
   */
  const saveEditing = (q: KanjiQuestion) => {
    const cleanTarget = draftTargetKanji.trim() || q.targetKanji;
    const cleanReading = draftTargetReading.trim() || q.targetReading;
    const oldSentence = joinSegmentsText(q.segments);
    const newSentence = draftSentence.trim() || oldSentence;

    let nextSegments: TextSegment[] = q.segments;

    if (newSentence !== oldSentence || cleanTarget !== q.targetKanji) {
      const idx = newSentence.indexOf(cleanTarget);
      if (idx >= 0) {
        const before = newSentence.slice(0, idx);
        const after = newSentence.slice(idx + cleanTarget.length);
        const rebuilt: TextSegment[] = [];
        if (before) rebuilt.push({ text: before, isTarget: false, isAboveGrade: false });
        rebuilt.push({
          text: cleanTarget,
          ruby: cleanReading,
          isTarget: true,
          isAboveGrade: false,
        });
        if (after) rebuilt.push({ text: after, isTarget: false, isAboveGrade: false });
        nextSegments = rebuilt;
      } else {
        // 対象漢字が文中に見つからない場合は先頭に対象セグメントを配置
        nextSegments = [
          {
            text: cleanTarget,
            ruby: cleanReading,
            isTarget: true,
            isAboveGrade: false,
          },
          { text: newSentence, isTarget: false, isAboveGrade: false },
        ];
      }
    } else {
      nextSegments = q.segments.map((s) =>
        s.isTarget ? { ...s, text: cleanTarget, ruby: cleanReading } : s
      );
    }

    onUpdateQuestion(q.id, {
      targetKanji: cleanTarget,
      targetReading: cleanReading,
      segments: nextSegments,
    });
    setEditingId(null);
  };

  return (
    <div className="space-y-4">
      {/* 全問一括ルビ操作バー */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs font-bold text-slate-700">
          対象外漢字のルビを全問一括で変更：
        </span>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onSetAllRubyMode('above_grade')}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            すべて「未習のみ」
          </button>
          <button
            type="button"
            onClick={() => onSetAllRubyMode('all')}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            すべて「ON」
          </button>
          <button
            type="button"
            onClick={() => onSetAllRubyMode('none')}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            すべて「OFF」
          </button>
        </div>
      </div>

      {/* 問題カードリスト */}
      <div className="space-y-3">
        {questions.map((q, index) => {
          const isEditing = editingId === q.id;
          const isRegenerating = regeneratingId === q.id;

          return (
            <div
              key={q.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3"
            >
              {/* カード上部メタ情報・並び替え・削除 */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-800 text-white text-xs font-bold">
                    {index + 1}
                  </span>
                  <span className="text-sm font-bold text-slate-800">
                    {q.inputKanji}
                  </span>
                  {q.usedFamilyContext && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-medium">
                      <Users className="w-3 h-3" />
                      家族要素
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  {/* 書き取り / 読み切替 */}
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 mr-1">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateQuestion(q.id, { type: 'writing' })
                      }
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold ${
                        q.type === 'writing'
                          ? 'bg-white text-indigo-700 shadow-xs'
                          : 'text-slate-500'
                      }`}
                    >
                      書き取り
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateQuestion(q.id, { type: 'reading' })
                      }
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold ${
                        q.type === 'reading'
                          ? 'bg-white text-amber-700 shadow-xs'
                          : 'text-slate-500'
                      }`}
                    >
                      読み
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onMoveQuestion(index, 'up')}
                    disabled={index === 0}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30"
                    aria-label="上へ移動"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onMoveQuestion(index, 'down')}
                    disabled={index === questions.length - 1}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30"
                    aria-label="下へ移動"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteQuestion(q.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                    aria-label="削除"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* 問題文表示またはインライン編集 */}
              {isEditing ? (
                <div className="bg-slate-50 rounded-xl p-3 border border-indigo-200 space-y-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      問題文（対象漢字を含めて入力）
                    </label>
                    <input
                      type="text"
                      value={draftSentence}
                      onChange={(e) => setDraftSentence(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        出題対象漢字
                      </label>
                      <input
                        type="text"
                        value={draftTargetKanji}
                        onChange={(e) => setDraftTargetKanji(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        対象の読み（ひらがな）
                      </label>
                      <input
                        type="text"
                        value={draftTargetReading}
                        onChange={(e) => setDraftTargetReading(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-600"
                    >
                      キャンセル
                    </button>
                    <button
                      type="button"
                      onClick={() => saveEditing(q)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
                    >
                      <Check className="w-3.5 h-3.5" />
                      保存
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="text-base font-kanji-print leading-loose text-slate-900 bg-slate-50/60 px-3.5 py-2.5 rounded-xl border border-slate-100">
                    {q.segments.map((seg, i) => {
                      if (seg.isTarget) {
                        return q.type === 'writing' ? (
                          <span
                            key={i}
                            className="inline-flex items-center px-1.5 py-0.5 mx-0.5 rounded bg-indigo-100 text-indigo-900 font-bold border border-indigo-300"
                          >
                            {q.targetKanji}（{q.targetReading}）
                          </span>
                        ) : (
                          <span
                            key={i}
                            className="underline decoration-2 decoration-amber-500 underline-offset-4 font-bold mx-0.5"
                          >
                            {seg.text}
                          </span>
                        );
                      }
                      if (shouldShowSegmentRuby(seg, q.rubyMode)) {
                        return (
                          <ruby key={i}>
                            {seg.text}
                            <rt className="text-[10px] text-slate-500">
                              {seg.ruby}
                            </rt>
                          </ruby>
                        );
                      }
                      return <React.Fragment key={i}>{seg.text}</React.Fragment>;
                    })}
                  </div>
                  {q.note && (
                    <p className="text-xs text-slate-500 pl-1">
                      意味メモ：{q.note}
                    </p>
                  )}
                </div>
              )}

              {/* ルビ設定 & 編集 & 1問再生成コントロール */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-slate-500">ルビ:</span>
                  {(
                    [
                      { value: 'above_grade', label: '未習のみ' },
                      { value: 'all', label: 'すべてON' },
                      { value: 'none', label: 'OFF' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        onUpdateQuestion(q.id, { rubyMode: opt.value })
                      }
                      className={`px-2 py-1 rounded-md text-xs border transition-colors ${
                        q.rubyMode === opt.value
                          ? 'bg-indigo-50 border-indigo-300 text-indigo-700 font-semibold'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {!isEditing && (
                    <button
                      type="button"
                      onClick={() => startEditing(q)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 hover:bg-slate-50"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      編集
                    </button>
                  )}
                  <input
                    type="text"
                    value={regenHints[q.id] ?? ''}
                    onChange={(e) =>
                      setRegenHints((prev) => ({
                        ...prev,
                        [q.id]: e.target.value,
                      }))
                    }
                    placeholder="再生成ヒント（例: 短く）"
                    className="w-36 rounded-lg border border-slate-200 px-2.5 py-1 text-xs outline-none focus:border-indigo-400"
                  />
                  <button
                    type="button"
                    disabled={isRegenerating}
                    onClick={() =>
                      onRegenerateQuestion(q, regenHints[q.id]?.trim())
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-medium hover:bg-slate-900 disabled:opacity-50"
                  >
                    {isRegenerating ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    再生成
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
