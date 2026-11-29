import React from 'react';
import { X, Copy, Sparkles } from 'lucide-react';

interface RetestModeModalProps {
  isOpen: boolean;
  targetCount: number;
  onClose: () => void;
  onSelectSameSentence: () => void;
  onSelectNewSentence: () => void;
}

/**
 * 再テスト作成時の2モード選択モーダル
 */
export const RetestModeModal: React.FC<RetestModeModalProps> = ({
  isOpen,
  targetCount,
  onClose,
  onSelectSameSentence,
  onSelectNewSentence,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-slate-200">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100">
          <h3 className="font-bold text-slate-800 text-base">
            再テストの作成方法を選択（{targetCount}問）
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <button
            type="button"
            onClick={onSelectSameSentence}
            className="w-full text-left p-4 rounded-xl border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/40 transition-colors space-y-1"
          >
            <div className="flex items-center gap-2 font-bold text-sm text-slate-800">
              <Copy className="w-4 h-4 text-indigo-600" />
              同じ問題文でそのまま作成
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              API通信を行わず、前回間違えた問題文のまま即座に新しいテストシートを作成します。
            </p>
          </button>

          <button
            type="button"
            onClick={onSelectNewSentence}
            className="w-full text-left p-4 rounded-xl border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/40 transition-colors space-y-1"
          >
            <div className="flex items-center gap-2 font-bold text-sm text-slate-800">
              <Sparkles className="w-4 h-4 text-emerald-600" />
              同じ漢字で新しい例文を生成
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              前回の問題文を除外ヒントとして添え、AIに別のシチュエーションで新しい問題を作成させます。
            </p>
          </button>
        </div>
      </div>
    </div>
  );
};
