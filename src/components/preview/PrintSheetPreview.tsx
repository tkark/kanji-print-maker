import React, { useEffect, useRef, useState } from 'react';
import type { KanjiQuestion, KanjiTestSheet } from '../../types';
import {
  calculatePrintLayoutMetrics,
  getGradeLabel,
  shouldShowSegmentRuby,
} from '../../utils/kanjiUtils';
import { InlineWritingBoxes } from './InlineWritingBoxes';

interface PrintSheetPreviewProps {
  sheet: KanjiTestSheet;
}

/**
 * 1ページ分（問題シート または 解答シート）の描画コンポーネント
 */
const SheetPage: React.FC<{
  sheet: KanjiTestSheet;
  isAnswerSheet: boolean;
}> = ({ sheet, isAnswerSheet }) => {
  const { layout, questions } = sheet;
  const isVertical = layout.direction === 'vertical';
  const isLandscape = layout.orientation === 'landscape';

  const metrics = calculatePrintLayoutMetrics(
    questions.length,
    layout.direction,
    layout.orientation
  );

  // A4余白5mm・プリンタドライバの最小余白を考慮しつつマス目サイズを維持する安全高さ
  const pageWidthMm = isLandscape ? 280 : 194;
  const pageHeightMm = isLandscape ? 180 : 264;
  // ヘッダーを元サイズに戻した分の本体エリア高さ
  const bodyHeightMm = isLandscape ? 158 : 242;

  // 2段組み時の問題分割
  const splitIndex =
    metrics.columns === 2 ? Math.ceil(questions.length / 2) : questions.length;
  const firstGroup = questions.slice(0, splitIndex);
  const secondGroup =
    metrics.columns === 2 ? questions.slice(splitIndex) : [];

  const renderQuestionItem = (q: KanjiQuestion, numberLabel: number) => {
    return (
      <div
        key={q.id}
        className={isVertical ? 'h-full' : 'w-full'}
        style={{
          fontSize: `${metrics.fontSizePt}pt`,
          lineHeight: isVertical ? 1.55 : 1.7,
        }}
      >
        <div className="leading-relaxed">
          <span
            className={`font-bold text-slate-700 ${
              isVertical ? 'question-number-vertical' : 'mr-1.5'
            }`}
            style={{ fontSize: `${Math.max(8, metrics.fontSizePt - 1)}pt` }}
          >
            ({numberLabel})
          </span>

          <span>
            {q.segments.map((seg, idx) => {
              if (seg.isTarget) {
                if (q.type === 'writing') {
                  return (
                    <InlineWritingBoxes
                      key={idx}
                      targetKanji={q.targetKanji || seg.text}
                      targetReading={q.targetReading}
                      direction={layout.direction}
                      boxSizeMm={metrics.boxSizeMm}
                      rubyFontSizePt={metrics.rubyFontSizePt}
                      writingRubyScript={layout.writingRubyScript}
                      showAnswer={isAnswerSheet}
                    />
                  );
                }

                // 読み問題：傍線（縦書きは右傍線、横書きは下線）、解答枠は不要
                // 解答シート(2枚目)では文字軸がずれないよう、通常の傍線span内にabsoluteで赤字の読みを配置する
                if (isAnswerSheet) {
                  if (isVertical) {
                    return (
                      <span
                        key={idx}
                        className="relative font-semibold reading-target-vertical"
                      >
                        {seg.text}
                        <span
                          className="absolute text-rose-300 font-medium leading-none whitespace-nowrap pointer-events-none"
                          style={{
                            left: '100%',
                            top: '50%',
                            transform: 'translateY(-50%)',
                            paddingLeft: '3px',
                            fontSize: `${metrics.rubyFontSizePt}pt`,
                          }}
                        >
                          {q.targetReading}
                        </span>
                      </span>
                    );
                  }
                  return (
                    <span
                      key={idx}
                      className="relative font-semibold reading-target-horizontal"
                    >
                      {seg.text}
                      <span
                        className="absolute text-rose-300 font-medium leading-none whitespace-nowrap pointer-events-none"
                        style={{
                          bottom: '100%',
                          left: '50%',
                          transform: 'translateX(-50%)',
                          paddingBottom: '2px',
                          fontSize: `${metrics.rubyFontSizePt}pt`,
                        }}
                      >
                        {q.targetReading}
                      </span>
                    </span>
                  );
                }

                return (
                  <span
                    key={idx}
                    className={`font-semibold mx-0.5 ${
                      isVertical
                        ? 'reading-target-vertical'
                        : 'reading-target-horizontal'
                    }`}
                  >
                    {seg.text}
                  </span>
                );
              }

              // 対象外漢字のルビ表示判定
              if (shouldShowSegmentRuby(seg, q.rubyMode)) {
                return (
                  <ruby key={idx}>
                    {seg.text}
                    <rt style={{ fontSize: `${metrics.rubyFontSizePt}pt` }}>
                      {seg.ruby}
                    </rt>
                  </ruby>
                );
              }

              return <React.Fragment key={idx}>{seg.text}</React.Fragment>;
            })}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div
      className={`print-sheet mx-auto bg-white shadow-md border border-slate-200 ${
        isAnswerSheet ? 'answer-sheet-page' : ''
      }`}
      style={{
        width: `${pageWidthMm}mm`,
        height: `${pageHeightMm}mm`,
        padding: '2mm',
        display: 'block',
        overflow: 'hidden',
      }}
    >
      {/* ヘッダー（タイトル・名前・日付・点数欄） */}
      <header
        className="border-b-2 border-slate-800 pb-1 mb-1.5 flex flex-wrap items-end justify-between gap-2"
        style={{ minHeight: '14mm' }}
      >
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-bold tracking-wide text-slate-900">
              {sheet.title}
            </h1>
            {isAnswerSheet && (
              <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-xs font-bold">
                解答
              </span>
            )}
          </div>
          <p className="text-[10px] text-slate-500">
            対象: {getGradeLabel(sheet.grade)} ／ 全{questions.length}問
          </p>
        </div>

        {layout.showHeaderMeta && (
          <div className="flex items-center gap-4 text-xs text-slate-800">
            <div className="border-b border-slate-400 pb-0.5 min-w-[24mm]">
              月　日
            </div>
            <div className="border-b border-slate-400 pb-0.5 min-w-[42mm]">
              なまえ：
            </div>
            <div className="border border-slate-700 px-2.5 py-1 rounded-xs min-w-[22mm] text-center font-semibold">
              　　／ {questions.length}
            </div>
          </div>
        )}
      </header>

      {/* 問題本体エリア（grid/flexに依存せず明示高さで印刷時のページ押し出しを防止） */}
      <div className="w-full" style={{ height: `${bodyHeightMm}mm` }}>
        {isVertical ? (
          // 縦書きレイアウト：1段組みは1行、2段組みはhorizontal-tbのgridで上下2段に確実に分割
          <div
            className="w-full h-full grid gap-3"
            style={{
              gridTemplateRows: secondGroup.length > 0 ? '1fr 1fr' : '1fr',
            }}
          >
            <div
              className="print-writing-vertical w-full h-full min-h-0 flex flex-col justify-between"
              style={{ gap: `${metrics.rowGapMm}mm` }}
            >
              {firstGroup.map((q, idx) => renderQuestionItem(q, idx + 1))}
            </div>
            {secondGroup.length > 0 && (
              <div
                className="print-writing-vertical w-full h-full min-h-0 flex flex-col justify-between border-t border-dashed border-slate-300 pt-2"
                style={{ gap: `${metrics.rowGapMm}mm` }}
              >
                {secondGroup.map((q, idx) =>
                  renderQuestionItem(q, splitIndex + idx + 1)
                )}
              </div>
            )}
          </div>
        ) : (
          // 横書きレイアウト：1段組みは縦並び、2段組みは左右2列
          <div
            className={`print-writing-horizontal w-full h-full grid ${
              metrics.columns === 2 ? 'grid-cols-2 gap-x-6' : 'grid-cols-1'
            }`}
          >
            <div
              className="flex flex-col justify-start"
              style={{ gap: `${metrics.rowGapMm}mm` }}
            >
              {firstGroup.map((q, idx) => renderQuestionItem(q, idx + 1))}
            </div>
            {secondGroup.length > 0 && (
              <div
                className="flex flex-col justify-start border-l border-dashed border-slate-300 pl-4"
                style={{ gap: `${metrics.rowGapMm}mm` }}
              >
                {secondGroup.map((q, idx) =>
                  renderQuestionItem(q, splitIndex + idx + 1)
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * A4実寸比率の印刷プレビュー（スマホでは画面幅に合わせて自動縮小）
 */
export const PrintSheetPreview: React.FC<PrintSheetPreviewProps> = ({
  sheet,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  const isLandscape = sheet.layout.orientation === 'landscape';
  // 1mm ≒ 3.7795px (96dpi) に合わせて実寸幅・高さを算出
  const sheetWidthPx = isLandscape ? 1059 : 734; // 280mm / 194mm
  const sheetHeightPx = isLandscape ? 681 : 998; // 180mm / 264mm
  const pageCount = sheet.layout.includeAnswerSheet ? 2 : 1;
  const gapPx = 24;
  const totalHeightPx = pageCount * sheetHeightPx + (pageCount - 1) * gapPx;

  // 用紙向きに応じて @page ルールを動的に適用する
  useEffect(() => {
    const styleId = 'dynamic-print-page-style';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `@page { size: A4 ${sheet.layout.orientation}; margin: 5mm; }`;
  }, [sheet.layout.orientation]);

  // スマホ等の狭い画面では用紙幅がはみ出さないよう自動縮小する
  useEffect(() => {
    const updateScale = () => {
      if (!containerRef.current) return;
      const availableWidth = containerRef.current.clientWidth - 16;
      const nextScale = Math.min(1, Math.max(0.25, availableWidth / sheetWidthPx));
      setScale(nextScale);
    };
    updateScale();
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, [sheetWidthPx]);

  return (
    <div
      ref={containerRef}
      className="print-preview-outer w-full overflow-hidden py-2"
    >
      <div
        className="print-preview-box mx-auto"
        style={{
          width: scale < 1 ? `${Math.floor(sheetWidthPx * scale)}px` : undefined,
          height: scale < 1 ? `${Math.ceil(totalHeightPx * scale)}px` : undefined,
        }}
      >
        <div
          className="print-preview-scaler origin-top-left flex flex-col gap-6 items-center"
          style={{
            transform: scale < 1 ? `scale(${scale})` : undefined,
            width: scale < 1 ? `${sheetWidthPx}px` : undefined,
          }}
        >
          <SheetPage sheet={sheet} isAnswerSheet={false} />
          {sheet.layout.includeAnswerSheet && (
            <SheetPage sheet={sheet} isAnswerSheet={true} />
          )}
        </div>
      </div>
    </div>
  );
};
