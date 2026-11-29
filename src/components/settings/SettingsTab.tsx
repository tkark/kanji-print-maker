import React, { useRef, useState } from 'react';
import {
  Key,
  Eye,
  EyeOff,
  PlugZap,
  Users,
  Plus,
  Trash2,
  Tag,
  Download,
  Upload,
  RotateCcw,
  Check,
  Loader2,
} from 'lucide-react';
import type {
  FamilyMember,
  GradeLevel,
  RubyMode,
  UserSettings,
} from '../../types';
import { generateId } from '../../utils/kanjiUtils';
import { testGeminiConnection } from '../../services/gemini';
import {
  clearAllAppData,
  exportAppDataToJson,
  importAppDataFromJson,
} from '../../services/storage';

interface SettingsTabProps {
  settings: UserSettings;
  onUpdateSettings: (next: UserSettings) => void;
  onDataImported: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const PRESET_MODELS: Array<{ id: string; label: string }> = [
  { id: 'gemini-4-hydrogen', label: 'gemini-4-hydrogen（推奨）' },
  { id: 'gemini-4-argon', label: 'gemini-4-argon' },
  { id: 'gemini-4-carbon', label: 'gemini-4-carbon' },
  { id: 'gemini-4-neon', label: 'gemini-4-neon' },
  { id: 'gemini-3.8-flash', label: 'gemini-3.8-flash' },
  { id: 'gemini-flash-latest', label: 'gemini-flash-latest' },
];

/**
 * 設定タブ：Gemini API設定・家族プロフィール管理・JSON入出力・初期化
 */
export const SettingsTab: React.FC<SettingsTabProps> = ({
  settings,
  onUpdateSettings,
  onDataImported,
  onNotify,
}) => {
  const [showApiKey, setShowApiKey] = useState(false);
  const [isTestingConn, setIsTestingConn] = useState(false);
  const [connResult, setConnResult] = useState<string | null>(null);
  const [includeApiKeyInExport, setIncludeApiKeyInExport] = useState(false);
  const [newTopic, setNewTopic] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  // 新規家族メンバーフォーム用状態
  const [memberName, setMemberName] = useState('');
  const [memberRole, setMemberRole] = useState('');
  const [memberInterests, setMemberInterests] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleTestConnection = async () => {
    setIsTestingConn(true);
    setConnResult(null);
    try {
      const msg = await testGeminiConnection(settings.apiKey, settings.modelName);
      setConnResult(msg);
      onNotify('success', msg);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : '接続テストに失敗しました。';
      setConnResult(message);
      onNotify('error', message);
    } finally {
      setIsTestingConn(false);
    }
  };

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    const name = memberName.trim();
    if (!name) {
      onNotify('error', '名前・呼び方を入力してください。');
      return;
    }
    const newMember: FamilyMember = {
      id: generateId(),
      name,
      role: memberRole.trim(),
      interests: memberInterests.trim(),
    };
    onUpdateSettings({
      ...settings,
      familyMembers: [...settings.familyMembers, newMember],
    });
    setMemberName('');
    setMemberRole('');
    setMemberInterests('');
    onNotify('success', `${name} さんを家族プロフィールに追加しました。`);
  };

  const handleRemoveMember = (id: string) => {
    onUpdateSettings({
      ...settings,
      familyMembers: settings.familyMembers.filter((m) => m.id !== id),
    });
  };

  const handleAddTopic = () => {
    const t = newTopic.trim();
    if (!t) return;
    if (settings.sharedTopics.includes(t)) {
      setNewTopic('');
      return;
    }
    onUpdateSettings({
      ...settings,
      sharedTopics: [...settings.sharedTopics, t],
    });
    setNewTopic('');
  };

  const handleRemoveTopic = (topic: string) => {
    onUpdateSettings({
      ...settings,
      sharedTopics: settings.sharedTopics.filter((t) => t !== topic),
    });
  };

  const handleExportJson = () => {
    const json = exportAppDataToJson(includeApiKeyInExport);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStr = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `mykanjitest-backup-${dateStr}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('success', 'バックアップJSONファイルをダウンロードしました。');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      importAppDataFromJson(text);
      onDataImported();
      onNotify('success', '設定と履歴データをインポートしました。');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'インポートに失敗しました。';
      onNotify('error', msg);
    } finally {
      e.target.value = '';
    }
  };

  const handleClearAll = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    clearAllAppData();
    onDataImported();
    setConfirmClear(false);
    setConnResult(null);
    onNotify('info', 'すべてのローカルデータを初期化しました。');
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-8">
      {/* Gemini API 設定 */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <Key className="w-5 h-5 text-indigo-600" />
          <h2 className="text-base font-bold text-slate-800">
            Gemini API 設定（BYOK）
          </h2>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed">
          APIキーはお使いのブラウザの localStorage のみに保存され、Google Gemini
          API 以外の外部サーバーへ送信されることはありません。
        </p>

        <div className="space-y-3">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Gemini API キー
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type={showApiKey ? 'text' : 'password'}
                  value={settings.apiKey}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, apiKey: e.target.value })
                  }
                  placeholder="AIza..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 pr-10 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowApiKey((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label={showApiKey ? 'APIキーを隠す' : 'APIキーを表示'}
                >
                  {showApiKey ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={isTestingConn || !settings.apiKey.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed shrink-0 transition-colors"
              >
                {isTestingConn ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <PlugZap className="w-4 h-4" />
                )}
                接続テスト
              </button>
            </div>
            {connResult && (
              <p className="mt-1.5 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                {connResult}
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              使用モデル名
            </label>
            <div className="flex flex-col gap-2">
              <input
                type="text"
                value={settings.modelName}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, modelName: e.target.value })
                }
                placeholder="gemini-4-hydrogen"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none"
              />
              <div className="flex flex-wrap gap-1.5">
                {PRESET_MODELS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ ...settings, modelName: m.id })
                    }
                    className={`px-2.5 py-1.5 rounded-lg text-xs border transition-colors ${
                      settings.modelName === m.id
                        ? 'bg-indigo-50 border-indigo-400 text-indigo-700 font-semibold'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                デフォルトの対象学年
              </label>
              <select
                value={settings.defaultGrade}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    defaultGrade: e.target.value as GradeLevel,
                  })
                }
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
              <label className="block text-sm font-medium text-slate-700 mb-1">
                デフォルトのルビ設定
              </label>
              <select
                value={settings.defaultRubyMode}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    defaultRubyMode: e.target.value as RubyMode,
                  })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:border-indigo-500 outline-none"
              >
                <option value="above_grade">未習漢字のみON</option>
                <option value="all">すべてON</option>
                <option value="none">すべてOFF</option>
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* 家族・興味プロフィール設定 */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-5">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <Users className="w-5 h-5 text-emerald-600" />
          <h2 className="text-base font-bold text-slate-800">
            家族・興味プロフィール
          </h2>
        </div>

        {/* 登録済み家族リスト */}
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-slate-700">
            家族メンバー（{settings.familyMembers.length}名）
          </h3>
          {settings.familyMembers.length === 0 ? (
            <p className="text-xs text-slate-500 bg-slate-50 rounded-xl p-3 border border-dashed border-slate-200">
              まだ家族メンバーが登録されていません。下のフォームから追加すると、問題文に名前や好きなことが自然に登場します。
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {settings.familyMembers.map((member) => (
                <div
                  key={member.id}
                  className="flex items-start justify-between gap-2 p-3 rounded-xl border border-slate-200 bg-slate-50/70"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-slate-800 truncate">
                        {member.name}
                      </span>
                      {member.role && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                          {member.role}
                        </span>
                      )}
                    </div>
                    {member.interests && (
                      <p className="text-xs text-slate-600 mt-1 break-words">
                        {member.interests}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveMember(member.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 shrink-0"
                    aria-label={`${member.name}を削除`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 家族追加フォーム */}
        <form
          onSubmit={handleAddMember}
          className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 space-y-2.5"
        >
          <p className="text-xs font-semibold text-slate-700">
            新しいメンバーを追加
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={memberName}
              onChange={(e) => setMemberName(e.target.value)}
              placeholder="名前・呼び方（例：ゆうと、お父さん）"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500"
            />
            <input
              type="text"
              value={memberRole}
              onChange={(e) => setMemberRole(e.target.value)}
              placeholder="続柄（例：長男・小4、愛犬）"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={memberInterests}
              onChange={(e) => setMemberInterests(e.target.value)}
              placeholder="好きなこと・特徴（例：サッカー、ピアノ、恐竜）"
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 shrink-0"
            >
              <Plus className="w-4 h-4" />
              追加
            </button>
          </div>
        </form>

        {/* 共通の興味・シチュエーション */}
        <div className="space-y-2.5 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-1.5">
            <Tag className="w-4 h-4 text-emerald-600" />
            <h3 className="text-sm font-semibold text-slate-700">
              共通の興味・シチュエーション
            </h3>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddTopic();
                }
              }}
              placeholder="例：キャンプ、プログラミング、猫、夏休み"
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-500"
            />
            <button
              type="button"
              onClick={handleAddTopic}
              className="px-4 py-2 rounded-xl bg-slate-800 text-white text-sm font-medium hover:bg-slate-900 shrink-0"
            >
              追加
            </button>
          </div>
          {settings.sharedTopics.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {settings.sharedTopics.map((topic) => (
                <span
                  key={topic}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium"
                >
                  {topic}
                  <button
                    type="button"
                    onClick={() => handleRemoveTopic(topic)}
                    className="hover:text-rose-600"
                    aria-label={`${topic}を削除`}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* データ管理 */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <h2 className="text-base font-bold text-slate-800 border-b border-slate-100 pb-3">
          データ管理（エクスポート / インポート / 初期化）
        </h2>
        <p className="text-xs text-slate-600">
          PCとスマートフォン間で家族プロフィールやテスト履歴を移行できます。
        </p>

        <div className="space-y-3">
          <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={includeApiKeyInExport}
              onChange={(e) => setIncludeApiKeyInExport(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            エクスポートJSONに Gemini API キーを含める（移行時のみ推奨）
          </label>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 text-white text-sm font-medium hover:bg-slate-900"
            >
              <Download className="w-4 h-4" />
              JSONエクスポート
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50"
            >
              <Upload className="w-4 h-4" />
              JSONインポート
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              className="hidden"
            />
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            すべての設定・履歴をブラウザから消去します。
          </p>
          <div className="flex items-center gap-2">
            {confirmClear && (
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-600 hover:bg-slate-50"
              >
                キャンセル
              </button>
            )}
            <button
              type="button"
              onClick={handleClearAll}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                confirmClear
                  ? 'bg-rose-600 text-white hover:bg-rose-700'
                  : 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
              }`}
            >
              {confirmClear ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  本当に初期化する
                </>
              ) : (
                <>
                  <RotateCcw className="w-3.5 h-3.5" />
                  全データを初期化
                </>
              )}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
