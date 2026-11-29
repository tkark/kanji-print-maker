import React, { useState } from 'react';
import { X, FileText } from 'lucide-react';
import type { KanjiInputItem, QuestionType } from '../../types';
import { parseBulkKanjiText } from '../../utils/kanjiUtils';

interface BulkInputModalProps {
  isOpen: boolean;
  defaultType: QuestionType;
  onClose: () => void;
  onImport: (items: KanjiInputItem[]) => void;
}

/**
 * 改行・カンマ区切りで複数語句を一気に貼り付けてリストへ展開するモーダル
 */
export const BulkInputModal: React.FC<BulkInputModalProps> = ({
  isOpen,
  defaultType,
  onClose,
  onImport,
}) => {
  const [rawText, setRawText] = useState('');
  const [selectedType, setSelectedType] = useState<QuestionType>(defaultType);

  if (!isOpen) return null;

  const handleApply = () => {
    const parsed = parseBulkKanjiText(rawText, selectedType);
    if (parsed.length === 0) return;
    onImport(parsed);
    setRawText('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden border border-slate-200">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-indigo-600" />
            <h3 className="font-bold text-slate-800 text-base">
              一括テキスト貼り付け
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            改行、またはカンマ（, / 、）で区切って漢字を入力してください。
            送り仮名付きの語句（例：走る）や読み補足（例：工夫(くふう)）もそのまま指定できます。
          </p>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              追加時の出題形式
            </label>
            <div className="inline-flex rounded-xl border border-slate-200 p-0.5 bg-slate-100">
              <button
                type="button"
                onClick={() => setSelectedType('writing')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  selectedType === 'writing'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                書き取り
              </button>
              <button
                type="button"
                onClick={() => setSelectedType('reading')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  selectedType === 'reading'
                    ? 'bg-white text-amber-700 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                読み
              </button>
            </div>
          </div>

          <textarea
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            rows={6}
            placeholder={'無比, 六臂, 努力\n走る\n工夫(くふう)'}
            className="w-full rounded-xl border border-slate-300 p-3 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none"
          />
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-700 hover:bg-slate-50"
          >
            キャンセル
          </button>
          <button
            type="button"
            onClick={handleApply}
            disabled={!rawText.trim()}
            className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
          >
            リストへ展開する
          </button>
        </div>
      </div>
    </div>
  );
};
