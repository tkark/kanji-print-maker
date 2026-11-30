import type {
  FamilyBlendLevel,
  FamilyMember,
  GradeLevel,
  KanjiInputItem,
  KanjiQuestion,
  RubyMode,
  TextSegment,
} from '../types';
import {
  generateId,
  getGradeLabel,
  joinSegmentsText,
  katakanaToHiragana,
} from '../utils/kanjiUtils';

/**
 * Google Gemini REST API クライアント・プロンプトビルダー・Structured Outputs スキーマ定義
 */

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const REQUEST_TIMEOUT_MS = 90000;
const MAX_RETRIES = 3;
const BASE_RETRY_DELAY_MS = 2000;

/** リトライ可能なHTTPステータスか判定する（429混雑・5xx一時障害） */
function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

/** 指数バックオフ＋ジッターの待機時間(ms)を算出する */
function calculateBackoffMs(attempt: number, retryAfterHeader: string | null): number {
  if (retryAfterHeader) {
    const seconds = Number(retryAfterHeader);
    if (!Number.isNaN(seconds) && seconds > 0) {
      return Math.min(seconds * 1000, 30000);
    }
  }
  const jitter = Math.floor(Math.random() * 1000);
  return BASE_RETRY_DELAY_MS * Math.pow(2, attempt) + jitter;
}

/** 指定ミリ秒待機する */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** 問題生成APIのレスポンス要素型 */
interface GeminiGeneratedQuestionRaw {
  inputKanji: string;
  targetKanji: string;
  targetReading: string;
  usedFamilyContext: boolean;
  note?: string;
  segments: Array<{
    text: string;
    ruby?: string;
    isTarget: boolean;
    isAboveGrade: boolean;
  }>;
}

interface GeminiBatchResponseRaw {
  questions: GeminiGeneratedQuestionRaw[];
}

/** Structured Outputs 用 JSON Schema */
const QUESTION_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    questions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          inputKanji: { type: 'STRING' },
          targetKanji: { type: 'STRING' },
          targetReading: { type: 'STRING' },
          usedFamilyContext: { type: 'BOOLEAN' },
          note: { type: 'STRING' },
          segments: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                text: { type: 'STRING' },
                ruby: { type: 'STRING' },
                isTarget: { type: 'BOOLEAN' },
                isAboveGrade: { type: 'BOOLEAN' },
              },
              required: ['text', 'isTarget', 'isAboveGrade'],
            },
          },
        },
        required: [
          'inputKanji',
          'targetKanji',
          'targetReading',
          'usedFamilyContext',
          'segments',
        ],
      },
    },
  },
  required: ['questions'],
};

/** 家族要素の混ぜ具合の説明文を生成する */
function getBlendLevelDescription(level: FamilyBlendLevel): string {
  switch (level) {
    case 'none':
      return '家族や趣味の要素は一切使わず、一般的な子ども向けの自然な例文を作成してください。';
    case 'low':
      return '全体の約3割（10問中3問程度）の問題に、家族メンバーや共通の興味を自然に織り込んでください。残りは一般的な例文にしてください。';
    case 'medium':
      return '全体の約5〜6割の問題に、家族メンバーや共通の興味を自然に織り込んでください。特定の1人に偏らず分散させてください。';
    case 'high':
      return '可能な限り多く（8割以上）の問題に、家族メンバーや共通の興味を自然に織り込んでください。ただし漢字の意味や品位が損なわれる無理な組み合わせは避け、不自然な場合は一般的な例文を優先してください。';
  }
}

/** System Instruction を構築する */
function buildSystemInstruction(
  grade: GradeLevel,
  blendLevel: FamilyBlendLevel,
  familyMembers: FamilyMember[],
  sharedTopics: string[]
): string {
  const gradeLabel = getGradeLabel(grade);
  const familyDesc =
    familyMembers.length > 0
      ? familyMembers
        .map(
          (m) =>
            `- ${m.name}（続柄: ${m.role || '家族'} / 好きなこと・特徴: ${m.interests || '特になし'}）`
        )
        .join('\n')
      : '登録なし';

  const topicsDesc =
    sharedTopics.length > 0 ? sharedTopics.join('、') : '登録なし';

  return `あなたは日本の小学校・中学校の国語教師であり、子どもが楽しく学べるパーソナライズ漢字テストを作成する専門家です。
以下のルールを厳格に守って JSON を出力してください。

【対象学年】
${gradeLabel}

【家族・興味プロフィール】
家族メンバー:
${familyDesc}
共通の興味・シチュエーション:
${topicsDesc}

【家族要素の混ぜ具合】
${getBlendLevelDescription(blendLevel)}

【作問・構造化ルール（最重要）】
1. 指定された「ターゲット漢字（inputKanji）」を、日本語の熟語・用法として完全に自然な文脈で使用すること（例：「無比」→「正確無比なタイピング」、「六臂」→「八面六臂の大活躍」）。四字熟語や慣用句の一部である場合は、その自然なまとまりを活かして作問すること。
2. 送り仮名を含む語句（例：「走る」「美しい」）や補足読み付き（例：「工夫(くふう)」）が指定された場合、漢字部分のみ（例：「走」「美」「工夫」）を targetKanji とし、segments 内でもその漢字部分のみを isTarget: true とすること。送り仮名（例：「る」「しい」）は直後の通常セグメント（isTarget: false）として分離すること。
3. 1問の segments 配列の中には、isTarget: true のセグメントを必ず「1箇所のみ」配置すること。
4. targetReading には targetKanji の正しい読みを「ひらがな」で出力すること（例：「むひ」「ろっぴ」「はし」）。
5. ユーザーが後から1問ごとにルビON/OFFを切り替えられるよう、問題文中で漢字を含む「すべての」セグメント（対象外漢字を含む）に対して、ひらがなの ruby と、対象学年（${gradeLabel}）における未習漢字かどうかの判定 isAboveGrade（boolean）を必ず付与すること。対象学年に満たない難しい漢字は isAboveGrade: true、対象学年までに習う漢字は isAboveGrade: false とする（「指定なし」の場合は一般的な小学生基準で未習判定するか false とする）。
6. プリントの1行（インラインマス目込み）に美しく収まるよう、問題文全体の文字数は「12〜28文字程度」を目安に簡潔に構成すること。
7. previousSentence（前回の例文）が指定されている場合は、前回とは全く異なるシチュエーション・文脈で新しい問題文を作成すること。
8. note にはその語彙の簡単な意味解説（15〜30文字程度）を添えること。
9. できるだけ対象学年の子どもの興味を引く例文を工夫すること。`;
}

/** タイムアウト付き fetch ラッパー */
async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs: number = REQUEST_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        'Gemini API への通信がタイムアウトしました（90秒）。問題数を減らすか、通信環境をご確認のうえ再試行してください。'
      );
    }
    throw new Error(
      'Gemini API へ接続できませんでした。ネットワーク接続をご確認ください。'
    );
  } finally {
    clearTimeout(timer);
  }
}

/** HTTPステータスに応じた日本語エラーメッセージを生成する */
async function handleGeminiHttpError(res: Response): Promise<never> {
  let detail = '';
  try {
    const errJson = await res.json();
    detail = errJson?.error?.message ? ` (${errJson.error.message})` : '';
  } catch {
    // テキスト取得失敗時は無視
  }

  if (res.status === 400 || res.status === 401 || res.status === 403) {
    throw new Error(
      `APIキーが無効か、アクセス権限がありません（ステータス ${res.status}）。設定タブで Gemini API キーをご確認ください。${detail}`
    );
  }
  if (res.status === 404) {
    throw new Error(
      `指定されたモデル名が見つかりません（ステータス 404）。設定タブのモデル名をご確認ください。${detail}`
    );
  }
  if (res.status === 429 || res.status === 503) {
    throw new Error(
      `現在サーバーが混雑しているか、利用制限に達しています（ステータス ${res.status}）。自動リトライを行いましたが解消しなかったため、少し時間を置いてから再度お試しください。${detail}`
    );
  }
  throw new Error(
    `Gemini API でエラーが発生しました（ステータス ${res.status}）。${detail}`
  );
}

/**
 * Gemini API 接続テストを実行する
 */
export async function testGeminiConnection(
  apiKey: string,
  modelName: string
): Promise<string> {
  const key = apiKey.trim();
  const model = modelName.trim() || 'gemini-4-hydrogen';
  if (!key) {
    throw new Error('APIキーが入力されていません。');
  }

  const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: '「OK」とだけ返答してください。' }] }],
      generationConfig: { maxOutputTokens: 16 },
    }),
  });

  if (!res.ok) {
    await handleGeminiHttpError(res);
  }

  return `接続成功（モデル: ${model}）`;
}

/** 生レスポンスをアプリの KanjiQuestion 型へ安全に変換・正規化する */
function normalizeGeneratedQuestion(
  raw: GeminiGeneratedQuestionRaw,
  inputItem: KanjiInputItem,
  defaultRubyMode: RubyMode
): KanjiQuestion {
  const segments: TextSegment[] = (raw.segments || []).map((seg) => ({
    text: String(seg.text ?? ''),
    ruby: seg.ruby ? katakanaToHiragana(String(seg.ruby)) : undefined,
    isTarget: Boolean(seg.isTarget),
    isAboveGrade: Boolean(seg.isAboveGrade),
  }));

  // 万一 isTarget: true が1つもない場合のフォールバック
  const hasTarget = segments.some((s) => s.isTarget);
  if (!hasTarget && segments.length > 0) {
    const cleanTarget = raw.targetKanji || inputItem.inputKanji;
    const targetIdx = segments.findIndex((s) => s.text.includes(cleanTarget));
    if (targetIdx >= 0) {
      segments[targetIdx].isTarget = true;
    } else {
      segments.unshift({
        text: cleanTarget,
        ruby: katakanaToHiragana(raw.targetReading || ''),
        isTarget: true,
        isAboveGrade: false,
      });
    }
  }

  return {
    id: generateId(),
    inputKanji: inputItem.inputKanji,
    type: inputItem.type,
    targetKanji: raw.targetKanji || inputItem.inputKanji,
    targetReading: katakanaToHiragana(raw.targetReading || ''),
    segments,
    rubyMode: defaultRubyMode,
    usedFamilyContext: Boolean(raw.usedFamilyContext),
    answerStatus: 'ungraded',
    sourceQuestionId: inputItem.sourceQuestionId,
    note: raw.note,
  };
}

export interface GenerationProgress {
  phase: 'connecting' | 'retrying' | 'streaming';
  completedCount: number;
  totalCount: number;
  latestKanji?: string;
  latestSentence?: string;
  retryAttempt?: number;
  maxRetries?: number;
  retryWaitSec?: number;
}

export interface GenerateQuestionsParams {
  apiKey: string;
  modelName: string;
  items: KanjiInputItem[];
  grade: GradeLevel;
  defaultRubyMode: RubyMode;
  blendLevel: FamilyBlendLevel;
  familyMembers: FamilyMember[];
  sharedTopics: string[];
  extraHint?: string;
  onProgress?: (progress: GenerationProgress) => void;
}

/**
 * ストリーミング中の JSON テキストから完成済みの問題オブジェクト（{...}）を順次抽出する
 */
function extractCompletedQuestionObjects(
  jsonBuffer: string,
  alreadyExtractedCount: number
): GeminiGeneratedQuestionRaw[] {
  const arrStart = jsonBuffer.indexOf('[');
  if (arrStart < 0) return [];

  const results: GeminiGeneratedQuestionRaw[] = [];
  let inString = false;
  let escaped = false;
  let depth = 0;
  let objStart = -1;
  let foundCount = 0;

  for (let i = arrStart + 1; i < jsonBuffer.length; i++) {
    const ch = jsonBuffer[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\' && inString) {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;

    if (ch === '{') {
      if (depth === 0) {
        objStart = i;
      }
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0 && objStart >= 0) {
        if (foundCount >= alreadyExtractedCount) {
          const slice = jsonBuffer.slice(objStart, i + 1);
          try {
            const parsedObj = JSON.parse(slice) as GeminiGeneratedQuestionRaw;
            results.push(parsedObj);
          } catch {
            // 不完全または解析不能な断片はスキップし、最終パースに委ねる
          }
        }
        foundCount++;
        objStart = -1;
      }
    } else if (ch === ']' && depth === 0) {
      break;
    }
  }

  return results;
}

/**
 * 複数のターゲット漢字から問題リストを一括生成する（SSEストリーミング＋進捗通知対応）
 */
export async function generateKanjiQuestions(
  params: GenerateQuestionsParams
): Promise<KanjiQuestion[]> {
  const key = params.apiKey.trim();
  if (!key) {
    throw new Error(
      'Gemini API キーが設定されていません。設定タブから API キーを登録してください。'
    );
  }
  if (params.items.length === 0) {
    throw new Error('ターゲット漢字を1つ以上入力してください。');
  }

  const model = params.modelName.trim() || 'gemini-4-hydrogen';
  const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(key)}`;

  const systemInstruction = buildSystemInstruction(
    params.grade,
    params.blendLevel,
    params.familyMembers,
    params.sharedTopics
  );

  const itemsPayload = params.items.map((item, idx) => ({
    index: idx + 1,
    inputKanji: item.inputKanji,
    questionType: item.type === 'writing' ? '書き取り' : '読み',
    ...(item.previousSentence ? { previousSentence: item.previousSentence } : {}),
  }));

  const userPrompt = [
    `以下の ${params.items.length} 件のターゲット漢字について、順番通りに漢字テストの問題を作成してください。`,
    params.extraHint ? `追加の指示: ${params.extraHint}` : '',
    JSON.stringify(itemsPayload, null, 2),
  ]
    .filter(Boolean)
    .join('\n\n');

  params.onProgress?.({
    phase: 'connecting',
    completedCount: 0,
    totalCount: params.items.length,
  });

  // 無通信タイムアウト（チャンク受信のたびに延長）＋ 指数バックオフ付きリトライ
  let res: Response | null = null;
  let timeoutTimer: ReturnType<typeof setTimeout> | null = null;
  let controller = new AbortController();

  const resetTimeout = () => {
    if (timeoutTimer) clearTimeout(timeoutTimer);
    timeoutTimer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  };

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    controller = new AbortController();
    resetTimeout();

    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemInstruction }],
          },
          contents: [
            {
              role: 'user',
              parts: [{ text: userPrompt }],
            },
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            responseSchema: QUESTION_RESPONSE_SCHEMA,
            temperature: 0.7,
          },
        }),
      });
    } catch (err) {
      if (timeoutTimer) clearTimeout(timeoutTimer);
      if (err instanceof DOMException && err.name === 'AbortError') {
        if (attempt < MAX_RETRIES) {
          const waitMs = calculateBackoffMs(attempt, null);
          params.onProgress?.({
            phase: 'retrying',
            completedCount: 0,
            totalCount: params.items.length,
            retryAttempt: attempt + 1,
            maxRetries: MAX_RETRIES,
            retryWaitSec: Math.ceil(waitMs / 1000),
          });
          await sleep(waitMs);
          continue;
        }
        throw new Error(
          'Gemini API への通信がタイムアウトしました（90秒）。問題数を減らすか、通信環境をご確認のうえ再試行してください。'
        );
      }
      if (attempt < MAX_RETRIES) {
        const waitMs = calculateBackoffMs(attempt, null);
        params.onProgress?.({
          phase: 'retrying',
          completedCount: 0,
          totalCount: params.items.length,
          retryAttempt: attempt + 1,
          maxRetries: MAX_RETRIES,
          retryWaitSec: Math.ceil(waitMs / 1000),
        });
        await sleep(waitMs);
        continue;
      }
      throw new Error(
        'Gemini API へ接続できませんでした。ネットワーク接続をご確認ください。'
      );
    }

    if (res.ok) {
      break;
    }

    if (timeoutTimer) clearTimeout(timeoutTimer);
    if (isRetryableStatus(res.status) && attempt < MAX_RETRIES) {
      const waitMs = calculateBackoffMs(
        attempt,
        res.headers.get('Retry-After')
      );
      params.onProgress?.({
        phase: 'retrying',
        completedCount: 0,
        totalCount: params.items.length,
        retryAttempt: attempt + 1,
        maxRetries: MAX_RETRIES,
        retryWaitSec: Math.ceil(waitMs / 1000),
      });
      await sleep(waitMs);
      continue;
    }

    await handleGeminiHttpError(res);
  }

  if (!res || !res.body) {
    if (timeoutTimer) clearTimeout(timeoutTimer);
    throw new Error('ストリーミング応答の読み取りに失敗しました。');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let sseBuffer = '';
  let accumulatedJsonText = '';
  let completedCount = 0;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      resetTimeout();
      sseBuffer += decoder.decode(value, { stream: true });

      const lines = sseBuffer.split(/\r?\n/);
      // 末尾の未完了行は次回チャンクへ持ち越す
      sseBuffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const jsonPayload = trimmed.slice(5).trim();
        if (!jsonPayload || jsonPayload === '[DONE]') continue;

        try {
          const chunk = JSON.parse(jsonPayload);
          const partText = chunk?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (typeof partText === 'string' && partText.length > 0) {
            accumulatedJsonText += partText;

            const newlyCompleted = extractCompletedQuestionObjects(
              accumulatedJsonText,
              completedCount
            );
            if (newlyCompleted.length > 0) {
              completedCount += newlyCompleted.length;
              const lastRaw = newlyCompleted[newlyCompleted.length - 1];
              const lastSentence = Array.isArray(lastRaw.segments)
                ? joinSegmentsText(
                    lastRaw.segments.map((s) => ({ text: String(s.text ?? '') }))
                  )
                : '';

              params.onProgress?.({
                phase: 'streaming',
                completedCount: Math.min(completedCount, params.items.length),
                totalCount: params.items.length,
                latestKanji: lastRaw.inputKanji || lastRaw.targetKanji,
                latestSentence: lastSentence,
              });
            } else if (completedCount === 0) {
              params.onProgress?.({
                phase: 'streaming',
                completedCount: 0,
                totalCount: params.items.length,
              });
            }
          }
        } catch {
          // 個別SSEチャンクのパース失敗は無視して継続
        }
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        'Gemini API からの応答が途絶えタイムアウトしました（90秒）。再試行してください。'
      );
    }
    throw new Error('ストリーミング受信中にネットワークエラーが発生しました。');
  } finally {
    if (timeoutTimer) clearTimeout(timeoutTimer);
  }

  if (!accumulatedJsonText.trim()) {
    throw new Error(
      'Gemini API から有効な問題データが返却されませんでした。もう一度お試しください。'
    );
  }

  let parsed: GeminiBatchResponseRaw;
  try {
    parsed = JSON.parse(accumulatedJsonText) as GeminiBatchResponseRaw;
  } catch {
    throw new Error(
      'AIの出力をJSONとして解析できませんでした。もう一度生成をお試しください。'
    );
  }

  if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) {
    throw new Error(
      '生成された問題リストが空でした。入力内容をご確認のうえ再試行してください。'
    );
  }

  return params.items.map((item, idx) => {
    const rawQ = parsed.questions[idx] ?? parsed.questions[0];
    return normalizeGeneratedQuestion(rawQ, item, params.defaultRubyMode);
  });
}

/**
 * 1問だけ再生成する（任意の簡易ヒント付き）
 */
export async function regenerateSingleQuestion(params: {
  apiKey: string;
  modelName: string;
  question: KanjiQuestion;
  previousSentence: string;
  grade: GradeLevel;
  blendLevel: FamilyBlendLevel;
  familyMembers: FamilyMember[];
  sharedTopics: string[];
  hint?: string;
}): Promise<KanjiQuestion> {
  const inputItem: KanjiInputItem = {
    id: params.question.id,
    inputKanji: params.question.inputKanji,
    type: params.question.type,
    previousSentence: params.previousSentence,
    sourceQuestionId: params.question.sourceQuestionId,
  };

  const results = await generateKanjiQuestions({
    apiKey: params.apiKey,
    modelName: params.modelName,
    items: [inputItem],
    grade: params.grade,
    defaultRubyMode: params.question.rubyMode,
    blendLevel: params.blendLevel,
    familyMembers: params.familyMembers,
    sharedTopics: params.sharedTopics,
    extraHint: params.hint
      ? `この問題は以下の要望を反映して作り直してください: ${params.hint}`
      : '前回とは異なる新しい例文を作成してください。',
  });

  return {
    ...results[0],
    // 元の問題IDやルビモード・正誤状態は必要に応じて引き継ぐ
    id: params.question.id,
    rubyMode: params.question.rubyMode,
  };
}
