import React, { useCallback, useEffect, useState } from 'react';
import {
  PenTool,
  Printer,
  History,
  Settings,
  BookOpenCheck,
} from 'lucide-react';
import type {
  AnswerStatus,
  AppTab,
  FamilyBlendLevel,
  GradeLevel,
  KanjiInputItem,
  KanjiQuestion,
  KanjiTestSheet,
  RubyMode,
  UserSettings,
} from './types';
import {
  createDefaultTestTitle,
  generateId,
  joinSegmentsText,
} from './utils/kanjiUtils';
import {
  loadTestHistory,
  loadUserSettings,
  saveTestHistory,
  saveUserSettings,
} from './services/storage';
import {
  generateKanjiQuestions,
  regenerateSingleQuestion,
  type GenerationProgress,
} from './services/gemini';
import { ToastContainer, type ToastMessage } from './components/common/Toast';
import { CreateTestTab } from './components/input/CreateTestTab';
import { PreviewAndEditTab } from './components/preview/PreviewAndEditTab';
import { HistoryTab } from './components/history/HistoryTab';
import { SettingsTab } from './components/settings/SettingsTab';

const DEFAULT_ITEMS: KanjiInputItem[] = Array.from({ length: 10 }, () => ({
  id: generateId(),
  inputKanji: '',
  type: 'writing',
}));

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('create');
  const [settings, setSettings] = useState<UserSettings>(() =>
    loadUserSettings()
  );
  const [history, setHistory] = useState<KanjiTestSheet[]>(() =>
    loadTestHistory()
  );
  const [currentSheetId, setCurrentSheetId] = useState<string | null>(
    () => loadTestHistory()[0]?.id ?? null
  );

  // 作成フォーム状態
  const [draftTitle, setDraftTitle] = useState('');
  const [draftGrade, setDraftGrade] = useState<GradeLevel>(
    () => loadUserSettings().defaultGrade
  );
  const [draftRubyMode, setDraftRubyMode] = useState<RubyMode>(
    () => loadUserSettings().defaultRubyMode
  );
  const [draftBlendLevel, setDraftBlendLevel] =
    useState<FamilyBlendLevel>('medium');
  const [draftItems, setDraftItems] = useState<KanjiInputItem[]>(DEFAULT_ITEMS);

  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] =
    useState<GenerationProgress | null>(null);
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [regenError, setRegenError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback(
    (type: ToastMessage['type'], text: string) => {
      const id = generateId();
      setToasts((prev) => [...prev, { id, type, text }]);
      // エラー時は自動で消去せず、ユーザーが閉じるまで永続表示する
      if (type !== 'error') {
        setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, 4000);
      }
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // 設定変更時に localStorage へ保存
  const handleUpdateSettings = (next: UserSettings) => {
    setSettings(next);
    saveUserSettings(next);
  };

  // 履歴変更時に localStorage へ保存
  const updateHistory = (updater: (prev: KanjiTestSheet[]) => KanjiTestSheet[]) => {
    setHistory((prev) => {
      const next = saveTestHistory(updater(prev));
      return next;
    });
  };

  // インポート／初期化後のリロード
  const handleDataImported = () => {
    const nextSettings = loadUserSettings();
    const nextHistory = loadTestHistory();
    setSettings(nextSettings);
    setHistory(nextHistory);
    setDraftGrade(nextSettings.defaultGrade);
    setDraftRubyMode(nextSettings.defaultRubyMode);
    setCurrentSheetId(nextHistory[0]?.id ?? null);
  };

  const currentSheet =
    history.find((s) => s.id === currentSheetId) ?? null;

  // 新規テスト生成
  const handleGenerateTest = async () => {
    const validItems = draftItems.filter(
      (i) => i.inputKanji.trim().length > 0
    );
    if (validItems.length === 0) {
      notify('error', 'ターゲット漢字を1つ以上入力してください。');
      return;
    }

    setCreateError(null);
    setIsGenerating(true);
    setGenerationProgress({
      phase: 'connecting',
      completedCount: 0,
      totalCount: validItems.length,
    });
    try {
      const questions = await generateKanjiQuestions({
        apiKey: settings.apiKey,
        modelName: settings.modelName,
        items: validItems,
        grade: draftGrade,
        defaultRubyMode: draftRubyMode,
        blendLevel: draftBlendLevel,
        familyMembers: settings.familyMembers,
        sharedTopics: settings.sharedTopics,
        onProgress: (progress) => setGenerationProgress(progress),
      });

      const newSheet: KanjiTestSheet = {
        id: generateId(),
        title: draftTitle.trim() || createDefaultTestTitle(),
        createdAt: new Date().toISOString(),
        grade: draftGrade,
        questions,
        layout: {
          direction: 'vertical',
          orientation: 'portrait',
          writingRubyScript: 'hiragana',
          includeAnswerSheet: true,
          showHeaderMeta: true,
        },
      };

      updateHistory((prev) => [newSheet, ...prev]);
      setCurrentSheetId(newSheet.id);
      setActiveTab('preview');
      notify('success', `${questions.length}問の漢字テストを作成しました。`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : '問題の生成に失敗しました。';
      setCreateError(msg);
    } finally {
      setIsGenerating(false);
      setGenerationProgress(null);
    }
  };

  // プレビュー・編集画面でのシート更新
  const handleUpdateCurrentSheet = (nextSheet: KanjiTestSheet) => {
    updateHistory((prev) =>
      prev.map((s) => (s.id === nextSheet.id ? nextSheet : s))
    );
  };

  // 1問だけ再生成
  const handleRegenerateSingleQuestion = async (
    question: KanjiQuestion,
    hint?: string
  ) => {
    if (!currentSheet) return;
    setRegenError(null);
    setRegeneratingId(question.id);
    try {
      const regenerated = await regenerateSingleQuestion({
        apiKey: settings.apiKey,
        modelName: settings.modelName,
        question,
        previousSentence: joinSegmentsText(question.segments),
        grade: currentSheet.grade,
        blendLevel: draftBlendLevel,
        familyMembers: settings.familyMembers,
        sharedTopics: settings.sharedTopics,
        hint,
      });

      handleUpdateCurrentSheet({
        ...currentSheet,
        questions: currentSheet.questions.map((q) =>
          q.id === question.id ? regenerated : q
        ),
      });
      notify('success', `「${question.inputKanji}」の問題を再生成しました。`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : '再生成に失敗しました。';
      setRegenError(msg);
    } finally {
      setRegeneratingId(null);
    }
  };

  // 履歴画面での正誤記録更新（再テストで〇になったら元問題の×も解消する）
  const handleUpdateAnswerStatus = (
    sheetId: string,
    questionId: string,
    status: AnswerStatus
  ) => {
    updateHistory((prev) => {
      let resolvedSourceId: string | undefined;
      const updated = prev.map((sheet) => {
        if (sheet.id !== sheetId) return sheet;
        return {
          ...sheet,
          questions: sheet.questions.map((q) => {
            if (q.id !== questionId) return q;
            if (status === 'correct' && q.sourceQuestionId) {
              resolvedSourceId = q.sourceQuestionId;
            }
            return { ...q, answerStatus: status };
          }),
        };
      });

      if (!resolvedSourceId) return updated;

      // 再テストで正解になった場合、元の履歴の未克服ステータスも解消する
      return updated.map((sheet) => ({
        ...sheet,
        questions: sheet.questions.map((q) =>
          q.id === resolvedSourceId && q.answerStatus === 'incorrect'
            ? { ...q, answerStatus: 'correct' }
            : q
        ),
      }));
    });
  };

  const handleTogglePin = (sheetId: string) => {
    updateHistory((prev) =>
      prev.map((s) => (s.id === sheetId ? { ...s, isPinned: !s.isPinned } : s))
    );
  };

  const handleDeleteSheet = (sheetId: string) => {
    updateHistory((prev) => prev.filter((s) => s.id !== sheetId));
    if (currentSheetId === sheetId) {
      setCurrentSheetId(null);
    }
    notify('info', 'テスト履歴を削除しました。');
  };

  // 再テスト（同じ問題文でそのまま作成：API通信なし）
  const handleCreateRetestSameSentence = (
    questions: KanjiQuestion[],
    defaultTitle: string
  ) => {
    const clonedQuestions: KanjiQuestion[] = questions.map((q) => ({
      ...q,
      id: generateId(),
      answerStatus: 'ungraded',
      sourceQuestionId: q.id,
    }));

    const newSheet: KanjiTestSheet = {
      id: generateId(),
      title: defaultTitle || `${createDefaultTestTitle()}（再テスト）`,
      createdAt: new Date().toISOString(),
      grade: draftGrade,
      questions: clonedQuestions,
      layout: currentSheet?.layout ?? {
        direction: 'vertical',
        orientation: 'portrait',
        writingRubyScript: 'hiragana',
        includeAnswerSheet: true,
        showHeaderMeta: true,
      },
    };

    updateHistory((prev) => [newSheet, ...prev]);
    setCurrentSheetId(newSheet.id);
    setActiveTab('preview');
    notify(
      'success',
      `同じ問題文で ${clonedQuestions.length}問の再テストを作成しました。`
    );
  };

  // 再テスト（同じ漢字で新しい例文を生成：作成タブへ渡す）
  const handleCreateRetestNewSentence = (questions: KanjiQuestion[]) => {
    const nextItems: KanjiInputItem[] = questions.map((q) => ({
      id: generateId(),
      inputKanji: q.inputKanji,
      type: q.type,
      previousSentence: joinSegmentsText(q.segments),
      sourceQuestionId: q.id,
    }));

    setDraftItems(nextItems);
    setDraftTitle(`${createDefaultTestTitle()}（再テスト）`);
    setActiveTab('create');
    notify(
      'info',
      `間違い ${nextItems.length}問を作成フォームにセットしました。「問題を生成する」を押してください。`
    );
  };

  // 初回起動時にタイトル空欄プレースホルダ等は自動対応済み
  useEffect(() => {
    document.title = 'MyKanjiTest - パーソナライズ漢字テストメーカー';
  }, []);

  const navItems: Array<{
    id: AppTab;
    label: string;
    icon: React.FC<{ className?: string }>;
  }> = [
    { id: 'create', label: '作成', icon: PenTool },
    { id: 'preview', label: 'プレビュー', icon: Printer },
    { id: 'history', label: '履歴・再テスト', icon: History },
    { id: 'settings', label: '設定', icon: Settings },
  ];

  return (
    <div className="app-root min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      {/* ヘッダー（PC向け上部タブ含む・印刷時は非表示） */}
      <header className="no-print sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
              <BookOpenCheck className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-base tracking-tight text-slate-900">
                MyKanjiTest
              </span>
              <span className="hidden sm:inline-block ml-2 text-xs text-slate-400">
                パーソナライズ漢字テストメーカー
              </span>
            </div>
          </div>

          {/* PC用ナビゲーションタブ */}
          <nav className="hidden sm:flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-700 font-bold'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* メインコンテンツ */}
      <main className="app-main flex-1 px-3 sm:px-4 pt-4 pb-20 sm:pb-8">
        {activeTab === 'create' && (
          <CreateTestTab
            settings={settings}
            items={draftItems}
            onChangeItems={setDraftItems}
            title={draftTitle}
            onChangeTitle={setDraftTitle}
            grade={draftGrade}
            onChangeGrade={setDraftGrade}
            rubyMode={draftRubyMode}
            onChangeRubyMode={setDraftRubyMode}
            blendLevel={draftBlendLevel}
            onChangeBlendLevel={setDraftBlendLevel}
            isGenerating={isGenerating}
            generationProgress={generationProgress}
            errorMessage={createError}
            onClearError={() => setCreateError(null)}
            onGenerate={handleGenerateTest}
            onGoToSettings={() => setActiveTab('settings')}
          />
        )}

        {activeTab === 'preview' && (
          <PreviewAndEditTab
            sheet={currentSheet}
            regeneratingId={regeneratingId}
            errorMessage={regenError}
            onClearError={() => setRegenError(null)}
            onUpdateSheet={handleUpdateCurrentSheet}
            onRegenerateQuestion={handleRegenerateSingleQuestion}
            onGoToCreate={() => setActiveTab('create')}
          />
        )}

        {activeTab === 'history' && (
          <HistoryTab
            history={history}
            onOpenSheetInPreview={(sheet) => {
              setCurrentSheetId(sheet.id);
              setActiveTab('preview');
            }}
            onUpdateAnswerStatus={handleUpdateAnswerStatus}
            onTogglePin={handleTogglePin}
            onDeleteSheet={handleDeleteSheet}
            onCreateRetestSameSentence={handleCreateRetestSameSentence}
            onCreateRetestNewSentence={handleCreateRetestNewSentence}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsTab
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onDataImported={handleDataImported}
            onNotify={notify}
          />
        )}
      </main>

      {/* スマホ向け下部固定ナビゲーション（印刷時は非表示） */}
      <nav className="no-print sm:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-slate-200 flex items-center justify-around h-16 px-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center flex-1 h-full gap-1 text-[11px] font-medium ${
                isActive ? 'text-indigo-600 font-bold' : 'text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export default App;
