import React from 'react';
import type { WritingDirection } from '../../types';
import { formatWritingRuby } from '../../utils/kanjiUtils';

interface InlineWritingBoxesProps {
  targetKanji: string;
  targetReading: string;
  direction: WritingDirection;
  boxSizeMm: number;
  rubyFontSizePt: number;
  writingRubyScript: 'hiragana' | 'katakana';
  showAnswer?: boolean;
}

/**
 * 書き取り問題用のインラインマス目コンポーネント
 * <ruby>タグに依存せず、縦書き・横書き双方で崩れないフレックス構造で描画する
 */
export const InlineWritingBoxes: React.FC<InlineWritingBoxesProps> = ({
  targetKanji,
  targetReading,
  direction,
  boxSizeMm,
  rubyFontSizePt,
  writingRubyScript,
  showAnswer = false,
}) => {
  const chars = Array.from(targetKanji);
  const formattedRuby = formatWritingRuby(targetReading, writingRubyScript);
  const isVertical = direction === 'vertical';

  const boxStyle: React.CSSProperties = {
    width: `${boxSizeMm}mm`,
    height: `${boxSizeMm}mm`,
    fontSize: `${Math.max(8, boxSizeMm * 1.9)}pt`,
  };

  const rubyStyle: React.CSSProperties = {
    fontSize: `${rubyFontSizePt}pt`,
    ...(isVertical
      ? { minHeight: `${boxSizeMm * chars.length}mm` }
      : { minWidth: `${boxSizeMm * chars.length}mm` }),
  };

  if (isVertical) {
    // 縦書き：wrapper自体はhorizontal-tb + row-reverseのため、
    // 1番目（ルビ）が右側、2番目（マス目群・縦並び）が左側に配置される
    return (
      <span className="inline-writing-wrapper-vertical">
        <span className="kanji-box-ruby-vertical" style={rubyStyle}>
          {formattedRuby}
        </span>
        <span className="kanji-boxes-group-vertical">
          {chars.map((ch, idx) => (
            <span key={idx} className="kanji-box-cell" style={boxStyle}>
              {showAnswer && (
                <span className="relative z-10 font-medium text-rose-300 leading-none">
                  {ch}
                </span>
              )}
            </span>
          ))}
        </span>
      </span>
    );
  }

  // 横書き：上側にルビ、下側にマス目群（横並び）を配置する
  return (
    <span className="inline-writing-wrapper-horizontal">
      <span className="kanji-box-ruby-horizontal" style={rubyStyle}>
        {formattedRuby}
      </span>
      <span className="kanji-boxes-group-horizontal">
        {chars.map((ch, idx) => (
          <span key={idx} className="kanji-box-cell" style={boxStyle}>
            {showAnswer && (
              <span className="relative z-10 font-bold text-rose-600 leading-none">
                {ch}
              </span>
            )}
          </span>
        ))}
      </span>
    </span>
  );
};
