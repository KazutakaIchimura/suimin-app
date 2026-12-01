// エラー監視へ送る前に、睡眠データらしき値を伏せる純粋関数（設計書 docs/features/05_error-monitoring.md の 3.2・3.3）。
// Sentry の型には依存せず、使う項目だけの型を持つ

// Drizzle の「Failed query: ... params: ...」の値（睡眠の時刻）。行をまたいで後ろをすべて消す
const PARAMS = /params:[\s\S]*$/;
// ISO 形式の日時・日付。秒・ミリ秒・Z・時差まで1つにまとめる
const ISO_DATE =
  /(?<!\d)\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?(?!\d)/g;
// `/` 区切りの日付（年あり・年なし・月日のあとの4桁の年）。前後が数字のものは数字の一部なので当てない
const SLASH_DATE = /(?<!\d)(?:\d{4}\/)?\d{1,2}\/\d{1,2}(?:\/\d{4}(?!\d))?(?!\d)/g;
// 英語の曜日・月名（略称と正式名）
const WEEKDAY = '(?:Mon|Tue|Tues|Wed|Thu|Thur|Thurs|Fri|Sat|Sun)(?:day|sday|nesday|rsday|urday)?';
const MONTH =
  '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
// 英語の月名の日付（`Nov 25`・`Nov 25, 2026`・`25 Nov 2026`、前に曜日）。前後が英数字のときは当てない
const EN_DATE = new RegExp(
  `(?<![A-Za-z0-9])(?:${WEEKDAY},?\\s+)?` +
    `(?:${MONTH}\\.?\\s+\\d{1,2}(?!\\d)(?:,?\\s+\\d{4}(?!\\d))?|\\d{1,2}\\s+${MONTH}\\.?(?:\\s+\\d{4}(?!\\d))?)` +
    '(?![A-Za-z0-9])',
  'g',
);
// 日本語の日付（`2026年11月25日`・`11月25日`）
const JA_DATE = /(?<!\d)(?:\d{4}年)?\d{1,2}月\d{1,2}日/g;
// 日本語の時刻・長さ（`23時10分`・`7時間32分`・`32分`）。時間・分は桁数を問わない
const JA_TIME = /\d+時間(?:\d+分)?|(?<!\d)\d{1,2}時(?:\d{1,2}分)?|\d+分/g;
// 時刻 H:MM・HH:MM・HH:MM:SS（範囲は見ない）
const TIME = /(?<!\d)\d{1,2}:\d{2}(?::\d{2})?(?!\d)/g;
// エポックミリ秒・秒の時刻
const LONG_NUMBER = /\d{10,}/g;

/** エラーの文言から、Drizzle の SQL の値・日付・時刻・エポックの時刻を伏せる。文字列でない値・空文字はそのまま返す */
export function scrubMessage<T>(text: T): T {
  if (typeof text !== 'string' || text === '') return text;
  return text
    .replace(PARAMS, 'params: [omitted]')
    .replace(ISO_DATE, '[date]')
    .replace(EN_DATE, '[date]')
    .replace(SLASH_DATE, '[date]')
    .replace(JA_DATE, '[date]')
    .replace(JA_TIME, '[date]')
    .replace(TIME, '[date]')
    .replace(LONG_NUMBER, '[number]') as T;
}

// スタックの行（`at fn (<場所>:<行>:<列>)` または `at <場所>:<行>:<列>`。<場所> は `/` か `.` を含む）。
// 行:列 を時刻として伏せないよう、そのまま写す
const STACK_FRAME = /^\s*at (?:.* \([^()]*[/.][^()]*:\d+:\d+\)|[^\s()]*[/.][^\s()]*:\d+:\d+)$/;
// cause をたどる段の上限（自分自身を指す cause でも止まる）
const MAX_CAUSE_DEPTH = 3;

/** スタックのうち、文言の行（1行目の `<種類>: <文言>` と、文言が改行を含むときの続きの行）だけを伏せる */
function scrubStack(stack: string): string {
  return stack
    .split('\n')
    .map((line) => (STACK_FRAME.test(line) ? line : scrubMessage(line)))
    .join('\n');
}

/** stack を自分のキーとして定義する（Hermes で stack が Error.prototype のアクセサでも、代入せずに効かせる） */
function defineStack(e: Error, stack: string | undefined): void {
  Object.defineProperty(e, 'stack', { value: stack, writable: true, configurable: true });
}

/** stack を持たない Error（`new Error()` が自動で持つ、送る処理の中を指すスタックを消す） */
function errorWithoutStack(message: string): Error {
  const e = new Error(message);
  delete (e as { stack?: string }).stack;
  // delete が効かない（stack を Error.prototype から出している）ときは undefined を定義する
  if (e.stack !== undefined) defineStack(e, undefined);
  return e;
}

/**
 * Error の形（`name` と `message` がどちらも文字列）なら、`name`・`message`・`stack`（文言の行を伏せる）・`cause`（同じ作り直し）
 * だけを写した新しい Error を返す。Error の形でなければ undefined。読み取りで例外が起きたら、そのまま投げる
 */
function rebuild(value: unknown, depth: number): Error | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const source = value as { name?: unknown; message?: unknown; stack?: unknown; cause?: unknown };
  // 先にすべて読む（読み取りの例外を、作り始める前に起こす）
  const name = source.name;
  const message = source.message;
  if (typeof name !== 'string' || typeof message !== 'string') return undefined;
  const stack = source.stack;
  const cause = depth < MAX_CAUSE_DEPTH ? source.cause : undefined;

  const e = errorWithoutStack(message);
  if (name !== e.name) e.name = name;
  if (typeof stack === 'string') defineStack(e, scrubStack(stack));
  const rebuiltCause = rebuild(cause, depth + 1);
  if (rebuiltCause) e.cause = rebuiltCause;
  return e;
}

/**
 * 送るエラーを作り直す（3.2）。元のエラーのほかの値（Drizzle の `params` など）は写さない。
 * Error の形でない値・読み取りで例外が起きる値は、中身を写さず `fallbackName` を文言にした Error にする
 */
export function toSendableError(err: unknown, fallbackName: string): Error {
  try {
    return rebuild(err, 0) ?? errorWithoutStack(fallbackName);
  } catch {
    return errorWithoutStack(fallbackName);
  }
}

/** 送るイベントのうち、伏せる項目だけの型 */
export type ScrubbableEvent = Record<string, unknown>;
/** パンくずのうち、使う項目だけの型 */
export type ScrubbableBreadcrumb = Record<string, unknown> & { category?: string };

const OMITTED = '[omitted]';

/** ふつうのオブジェクト（null・配列でない）か */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 読み取り・変換で例外が起きたら [omitted] にする（伏せずに残さない） */
function orOmitted(read: () => unknown): unknown {
  try {
    return read();
  } catch {
    return OMITTED;
  }
}

/**
 * オブジェクトを写し、`transforms` にあるキーは変換して写す。`drop` のキーは写さない。
 * 受け取ったものは書き換えない。読み取りで例外が起きたキーは [omitted]（getter を持つ非列挙のキーも見る）
 */
function copyWith(
  source: Record<string, unknown>,
  transforms: Record<string, (value: unknown) => unknown> = {},
  drop: readonly string[] = [],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of Object.getOwnPropertyNames(source)) {
    if (drop.includes(key)) continue;
    const transform = transforms[key];
    out[key] = orOmitted(() => (transform ? transform(source[key]) : source[key]));
  }
  return out;
}

/** 文言：文字列は伏せ、undefined はそのまま、それ以外は [omitted] */
function scrubText(value: unknown): unknown {
  if (value === undefined) return undefined;
  return typeof value === 'string' ? scrubMessage(value) : OMITTED;
}

// これ以上の絶対値の数値は時刻とみなして伏せる（整数部が10桁以上。エポック秒・ミリ秒）
const LONG_NUMBER_MIN = 1e9;

/** 値：文字列は伏せ、大きな数値は [number]、ほかの数値・真偽値・null・undefined はそのまま、それ以外は [omitted] */
function scrubValue(value: unknown): unknown {
  if (typeof value === 'string') return scrubMessage(value);
  if (value === null || value === undefined) return value;
  if (typeof value === 'number') return Math.abs(value) >= LONG_NUMBER_MIN ? '[number]' : value;
  if (typeof value === 'boolean') return value;
  return OMITTED;
}

/** パンくずの data・イベントの extra の値を伏せる（3.3）。ふつうのオブジェクトでなければ全体を [omitted] にする */
export function scrubValues(record: unknown): unknown {
  if (!isPlainObject(record)) return OMITTED;
  const out: Record<string, unknown> = {};
  for (const key of Object.getOwnPropertyNames(record)) {
    out[key] = orOmitted(() => scrubValue(record[key]));
  }
  return out;
}

/** 値が undefined ならそのまま、それ以外は `transform` を通す（キーがあって undefined のものに [omitted] を足さない） */
function unlessUndefined(transform: (value: unknown) => unknown): (value: unknown) => unknown {
  return (value) => (value === undefined ? undefined : transform(value));
}

/** ふつうのオブジェクトなら `transform` を通し、形が違えば [omitted]（undefined はそのまま） */
function ifPlainObject(
  transform: (value: Record<string, unknown>) => unknown,
): (value: unknown) => unknown {
  return unlessUndefined((value) => (isPlainObject(value) ? transform(value) : OMITTED));
}

/** 配列なら `transform` を通し、形が違えば [omitted]（undefined はそのまま） */
function ifArray(transform: (value: unknown[]) => unknown): (value: unknown) => unknown {
  return unlessUndefined((value) => (Array.isArray(value) ? transform(value) : OMITTED));
}

/**
 * 分類 `log`（logger が足したもの）だけを残し、`message`・`data` を伏せて返す。ほかは null（3.3）。
 * `category` を読むと例外を投げるときは、そのまま投げる（呼ぶ側で扱う）
 */
export function filterBreadcrumb(breadcrumb: ScrubbableBreadcrumb): ScrubbableBreadcrumb | null {
  if (breadcrumb.category !== 'log') return null;
  return copyWith(breadcrumb, {
    message: scrubText,
    data: unlessUndefined(scrubValues),
  }) as ScrubbableBreadcrumb;
}

/**
 * 送る前のイベントを伏せる（beforeSend。3.3）。受け取ったものは書き換えず、新しいイベントを返す。
 * イベントのキーの一覧を取ると例外を投げるときは、そのまま投げる（呼ぶ側で扱う）
 */
export function scrubEvent(event: ScrubbableEvent): ScrubbableEvent {
  return copyWith(
    event,
    {
      message: scrubText,
      exception: ifPlainObject((exception) =>
        copyWith(exception, {
          values: ifArray((values) =>
            values.map((v) => (isPlainObject(v) ? copyWith(v, { value: scrubText }) : OMITTED)),
          ),
        }),
      ),
      breadcrumbs: ifArray((breadcrumbs) =>
        breadcrumbs
          .map((b) => (isPlainObject(b) ? filterBreadcrumb(b) : null))
          .filter((b) => b !== null),
      ),
      extra: unlessUndefined(scrubValues),
      contexts: ifPlainObject((contexts) =>
        copyWith(contexts, {
          device: ifPlainObject((device) => copyWith(device, {}, ['name'])),
        }),
      ),
    },
    ['user', 'request'],
  );
}
