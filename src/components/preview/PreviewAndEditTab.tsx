import React, { useState } from 'react';
import {
  Printer,
  Edit,
  Eye,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  AlertCircle,
  X,
} from 'lucide-react';
import type {
  KanjiQuestion,
  KanjiTestSheet,
  RubyMode,
  TestLayoutSettings,
} from '../../types';
import { QuestionEditorList } from '../editor/QuestionEditorList';
import { PrintSheetPreview } from './PrintSheetPreview';

interface PreviewAndEditTabProps {
  sheet: KanjiTestSheet | null;
  regeneratingId: string | null;
  errorMessage: string | null;
  onClearError: () => void;
  onUpdateSheet: (next: KanjiTestSheet) => void;
  onRegenerateQuestion: (question: KanjiQuestion, hint?: string) => void;
  onGoToCreate: () => void;
}

/**
 * プレビュー＆編集タブ：問題編集モードと印刷プレビューモードを提供
 */
export const PreviewAndEditTab: React.FC<PreviewAndEditTabProps> = ({
  sheet,
  regeneratingId,
  errorMessage,
  onClearError,
  onUpdateSheet,
  onRegenerateQuestion,
  onGoToCreate,
}) => {
  const [subMode, setSubMode] = useState<'preview' | 'edit'>('preview');
  const [showPrintGuide, setShowPrintGuide] = useState(false);

  if (!sheet) {
    return (
      <div className="max-w-xl mx-auto bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-4">
        <p className="text-sm text-slate-600">
          まだ表示中の漢字テストがありません。作成タブから新しく生成するか、履歴タブから過去のテストを開いてください。
        </p>
        <button
          type="button"
          onClick={onGoToCreate}
          className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
        >
          作成タブへ移動
        </button>
      </div>
    );
  }

  const updateLayout = (patch: Partial<TestLayoutSettings>) => {
    onUpdateSheet({
      ...sheet,
      layout: { ...sheet.layout, ...patch },
    });
  };

  const handleUpdateQuestion = (id: string, patch: Partial<KanjiQuestion>) => {
    onUpdateSheet({
      ...sheet,
      questions: sheet.questions.map((q) =>
        q.id === id ? { ...q, ...patch } : q
      ),
    });
  };

  const handleSetAllRubyMode = (mode: RubyMode) => {
    onUpdateSheet({
      ...sheet,
      questions: sheet.questions.map((q) => ({ ...q, rubyMode: mode })),
    });
  };

  const handleMoveQuestion = (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= sheet.questions.length) return;
    const next = [...sheet.questions];
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    onUpdateSheet({ ...sheet, questions: next });
  };

  const handleDeleteQuestion = (id: string) => {
    onUpdateSheet({
      ...sheet,
      questions: sheet.questions.filter((q) => q.id !== id),
    });
  };

  return (
    <div className="space-y-4 pb-10">
      {/* 上部コントロールバー（印刷時は非表示） */}
      <div className="no-print max-w-4xl mx-auto bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* タイトル編集 */}
          <input
            type="text"
            value={sheet.title}
            onChange={(e) =>
              onUpdateSheet({ ...sheet, title: e.target.value })
            }
            className="font-bold text-base text-slate-800 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-indigo-500 outline-none px-1 py-0.5 min-w-[200px] flex-1"
          />

          {/* 編集 / 印刷プレビュー切替 */}
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setSubMode('preview')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                subMode === 'preview'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              <Eye className="w-4 h-4" />
              印刷プレビュー
            </button>
            <button
              type="button"
              onClick={() => setSubMode('edit')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                subMode === 'edit'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              <Edit className="w-4 h-4" />
              問題を編集（{sheet.questions.length}問）
            </button>
          </div>
        </div>

        {/* 印刷プレビューモード時のレイアウト設定パネル */}
        {subMode === 'preview' && (
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {/* 書字方向 */}
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => updateLayout({ direction: 'vertical' })}
                  className={`px-2.5 py-1 rounded-md font-medium ${
                    sheet.layout.direction === 'vertical'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500'
                  }`}
                >
                  縦書き
                </button>
                <button
                  type="button"
                  onClick={() => updateLayout({ direction: 'horizontal' })}
                  className={`px-2.5 py-1 rounded-md font-medium ${
                    sheet.layout.direction === 'horizontal'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500'
                  }`}
                >
                  横書き
                </button>
              </div>

              {/* 用紙向き */}
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => updateLayout({ orientation: 'portrait' })}
                  className={`px-2.5 py-1 rounded-md font-medium ${
                    sheet.layout.orientation === 'portrait'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500'
                  }`}
                >
                  A4縦
                </button>
                <button
                  type="button"
                  onClick={() => updateLayout({ orientation: 'landscape' })}
                  className={`px-2.5 py-1 rounded-md font-medium ${
                    sheet.layout.orientation === 'landscape'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500'
                  }`}
                >
                  A4横
                </button>
              </div>

              {/* 書き取りルビ種別 */}
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() =>
                    updateLayout({ writingRubyScript: 'hiragana' })
                  }
                  className={`px-2.5 py-1 rounded-md font-medium ${
                    sheet.layout.writingRubyScript === 'hiragana'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500'
                  }`}
                >
                  ルビ: ひらがな
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateLayout({ writingRubyScript: 'katakana' })
                  }
                  className={`px-2.5 py-1 rounded-md font-medium ${
                    sheet.layout.writingRubyScript === 'katakana'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500'
                  }`}
                >
                  カタカナ
                </button>
              </div>

              <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sheet.layout.includeAnswerSheet}
                  onChange={(e) =>
                    updateLayout({ includeAnswerSheet: e.target.checked })
                  }
                  className="rounded border-slate-300 text-indigo-600"
                />
                解答シート(2枚目)
              </label>

              <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sheet.layout.showHeaderMeta}
                  onChange={(e) =>
                    updateLayout({ showHeaderMeta: e.target.checked })
                  }
                  className="rounded border-slate-300 text-indigo-600"
                />
                名前・日付・点数欄
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowPrintGuide((v) => !v)}
                className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-700"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                スマホでの印刷・PDF保存手順
                {showPrintGuide ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold shadow-sm hover:bg-indigo-700"
              >
                <Printer className="w-4 h-4" />
                印刷 / PDF保存
              </button>
            </div>

            {showPrintGuide && (
              <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 text-xs text-slate-600 space-y-1">
                <p>
                  <strong>iPhone / iPad (Safari):</strong>{' '}
                  「印刷 / PDF保存」を押した後、プリンタ選択画面でプレビューをピンチアウト（2本指で拡大）するとPDFとして「ファイル」に保存できます。
                </p>
                <p>
                  <strong>Android (Chrome):</strong>{' '}
                  「印刷 / PDF保存」を押し、上部のプリンタ欄で「PDF形式で保存」を選択してください。用紙サイズは A4 にしてください。
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* APIエラー等の永続メッセージ表示 */}
      {errorMessage && (
        <div
          role="alert"
          className="no-print max-w-4xl mx-auto bg-rose-50 border border-rose-300 text-rose-900 rounded-2xl p-4 flex items-start gap-2.5 shadow-xs"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-600" />
          <div className="flex-1 text-xs leading-relaxed">
            <p className="font-bold mb-0.5">再生成エラーが発生しました</p>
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

      {/* コンテンツエリア */}
      {subMode === 'edit' ? (
        <div className="no-print max-w-4xl mx-auto">
          <QuestionEditorList
            questions={sheet.questions}
            regeneratingId={regeneratingId}
            onUpdateQuestion={handleUpdateQuestion}
            onSetAllRubyMode={handleSetAllRubyMode}
            onMoveQuestion={handleMoveQuestion}
            onDeleteQuestion={handleDeleteQuestion}
            onRegenerateQuestion={onRegenerateQuestion}
          />
        </div>
      ) : (
        <PrintSheetPreview sheet={sheet} />
      )}
    </div>
  );
};
