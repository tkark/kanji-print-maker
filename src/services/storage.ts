import type {
  ExportDataPayload,
  KanjiTestSheet,
  UserSettings,
} from '../types';

/**
 * localStorage を用いた設定・テスト履歴の永続化サービス
 */

const STORAGE_KEYS = {
  SETTINGS: 'mykanjitest_settings_v1',
  HISTORY: 'mykanjitest_history_v1',
} as const;

export const CURRENT_SCHEMA_VERSION = 1;
export const MAX_HISTORY_ITEMS = 50;

/** 初期ユーザー設定 */
export const DEFAULT_USER_SETTINGS: UserSettings = {
  schemaVersion: CURRENT_SCHEMA_VERSION,
  apiKey: '',
  modelName: 'gemini-4-hydrogen',
  defaultGrade: '4',
  defaultRubyMode: 'above_grade',
  familyMembers: [],
  sharedTopics: [],
};

/**
 * 設定データのマイグレーションおよび正規化を行う
 */
function migrateSettings(raw: unknown): UserSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_USER_SETTINGS };
  }
  const obj = raw as Partial<UserSettings>;
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    apiKey: typeof obj.apiKey === 'string' ? obj.apiKey : '',
    modelName:
      typeof obj.modelName === 'string' && obj.modelName.trim().length > 0
        ? obj.modelName.trim()
        : DEFAULT_USER_SETTINGS.modelName,
    defaultGrade: obj.defaultGrade ?? DEFAULT_USER_SETTINGS.defaultGrade,
    defaultRubyMode: obj.defaultRubyMode ?? DEFAULT_USER_SETTINGS.defaultRubyMode,
    familyMembers: Array.isArray(obj.familyMembers) ? obj.familyMembers : [],
    sharedTopics: Array.isArray(obj.sharedTopics) ? obj.sharedTopics : [],
  };
}

/** ユーザー設定を読み込む */
export function loadUserSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (!raw) return { ...DEFAULT_USER_SETTINGS };
    const parsed = JSON.parse(raw);
    return migrateSettings(parsed);
  } catch {
    return { ...DEFAULT_USER_SETTINGS };
  }
}

/** ユーザー設定を保存する */
export function saveUserSettings(settings: UserSettings): void {
  const normalized = migrateSettings(settings);
  localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(normalized));
}

/** テスト履歴を読み込む（作成日時の降順） */
export function loadTestHistory(): KanjiTestSheet[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.HISTORY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as KanjiTestSheet[];
  } catch {
    return [];
  }
}

/**
 * テスト履歴を保存する（最大50件。超過時はピン留めされていない古いものから削除）
 */
export function saveTestHistory(history: KanjiTestSheet[]): KanjiTestSheet[] {
  let trimmed = [...history];
  if (trimmed.length > MAX_HISTORY_ITEMS) {
    const pinned = trimmed.filter((item) => item.isPinned);
    const unpinned = trimmed.filter((item) => !item.isPinned);
    const allowedUnpinnedCount = Math.max(0, MAX_HISTORY_ITEMS - pinned.length);
    const keptUnpinned = unpinned.slice(0, allowedUnpinnedCount);
    // 元の順序（新しい順）を保ちつつ結合
    const keepIds = new Set([
      ...pinned.slice(0, MAX_HISTORY_ITEMS).map((i) => i.id),
      ...keptUnpinned.map((i) => i.id),
    ]);
    trimmed = trimmed.filter((item) => keepIds.has(item.id));
  }
  localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(trimmed));
  return trimmed;
}

/** エクスポート用JSON文字列を生成する */
export function exportAppDataToJson(includeApiKey: boolean): string {
  const settings = loadUserSettings();
  const history = loadTestHistory();

  const exportedSettings: ExportDataPayload['settings'] = {
    schemaVersion: settings.schemaVersion,
    modelName: settings.modelName,
    defaultGrade: settings.defaultGrade,
    defaultRubyMode: settings.defaultRubyMode,
    familyMembers: settings.familyMembers,
    sharedTopics: settings.sharedTopics,
  };
  if (includeApiKey) {
    exportedSettings.apiKey = settings.apiKey;
  }

  const payload: ExportDataPayload = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    settings: exportedSettings,
    history,
  };

  return JSON.stringify(payload, null, 2);
}

/** JSON文字列を検証・インポートして localStorage に反映する */
export function importAppDataFromJson(jsonText: string): {
  settings: UserSettings;
  history: KanjiTestSheet[];
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('JSONの形式が正しくありません。ファイル内容を確認してください。');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('インポートデータの形式が不正です。');
  }

  const data = parsed as Partial<ExportDataPayload>;
  if (!data.settings && !Array.isArray(data.history)) {
    throw new Error('設定または履歴データが見つかりませんでした。');
  }

  const currentSettings = loadUserSettings();
  const nextSettings = data.settings
    ? migrateSettings({
        ...data.settings,
        // APIキーがエクスポートに含まれていない場合は現在のAPIキーを維持する
        apiKey:
          typeof data.settings.apiKey === 'string' && data.settings.apiKey.length > 0
            ? data.settings.apiKey
            : currentSettings.apiKey,
      })
    : currentSettings;

  saveUserSettings(nextSettings);

  const nextHistory = Array.isArray(data.history)
    ? saveTestHistory(data.history)
    : loadTestHistory();

  return {
    settings: nextSettings,
    history: nextHistory,
  };
}

/** 全データを初期化する */
export function clearAllAppData(): void {
  localStorage.removeItem(STORAGE_KEYS.SETTINGS);
  localStorage.removeItem(STORAGE_KEYS.HISTORY);
}
