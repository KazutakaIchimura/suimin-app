// エラー監視（Sentry）の窓口（設計書 docs/features/05_error-monitoring.md の 3.3・3.4）。
// @sentry/react-native を import するのはこのファイルだけ（差し替えられるようにし、送る前に伏せる処理を1か所に集める）。
// 送る処理の失敗は記録も伝播もしない（logging.md 規則3の例外）。logger は import しない（送信の繰り返しを防ぐ）
import * as Sentry from '@sentry/react-native';

import {
  filterBreadcrumb,
  scrubEvent,
  scrubValues,
  toSendableError,
  type ScrubbableBreadcrumb,
  type ScrubbableEvent,
} from '@/lib/error-report-scrub';

export type ErrorReportEnvironment = 'expo-go' | 'development' | 'production';

let started = false;

/** 失敗しても例外を投げない（送る処理はアプリの動作に関係しないため） */
function quietly(run: () => void): void {
  if (!started) return;
  try {
    run();
  } catch {
    // 何もしない
  }
}

/** 追加の情報を伏せる（logger の要約は文字列を素通しするため、二重の守り） */
function scrubbedExtra(extra: Record<string, unknown>): Record<string, unknown> {
  const scrubbed = scrubValues(extra);
  return typeof scrubbed === 'object' && scrubbed !== null
    ? (scrubbed as Record<string, unknown>)
    : {};
}

/** 伏せる処理が例外を投げたら null（送らない・足さない）。SDK は beforeSend の例外を、伏せない別のイベントとして送るため */
function orDrop<T>(scrub: () => T): T | null {
  try {
    return scrub();
  } catch {
    return null;
  }
}

// 送るイベントの user。ip_address が無いと Sentry が接続元 IP から位置（国・都市）を推定するため、決まった値で上書きする
// （設計書 3.2。null では止まらず、'0.0.0.0' で止まることを実機で確かめた）
const ANONYMOUS_USER = { ip_address: '0.0.0.0' };

/** 3.3 の設定で Sentry を起動する。dsn が空・空白だけなら起動しない。起動できたら真 */
export function initErrorReport(input: {
  dsn: string | undefined;
  environment: ErrorReportEnvironment;
}): boolean {
  const dsn = input.dsn?.trim();
  if (!dsn) return false;
  try {
    Sentry.init({
      dsn,
      environment: input.environment,
      sendDefaultPii: false,
      // セッション（release health）・Sentry のログ機能は送らない
      enableAutoSessionTracking: false,
      enableLogs: false,
      // 画面に睡眠データが出ているため
      attachScreenshot: false,
      attachViewHierarchy: false,
      // ネイティブ側のパンくず（iOS・Android）
      enableAutoBreadcrumbTracking: false,
      enableNetworkBreadcrumbs: false,
      enableNetworkEventBreadcrumbs: false,
      enableActivityLifecycleBreadcrumbs: false,
      enableAppLifecycleBreadcrumbs: false,
      enableSystemEventBreadcrumbs: false,
      enableAppComponentBreadcrumbs: false,
      // console・通信のパンくずを止める
      integrations: (defaults) => [
        ...defaults.filter((integration) => integration.name !== 'Breadcrumbs'),
        Sentry.breadcrumbsIntegration({ console: false, xhr: false, fetch: false, sentry: false }),
      ],
      beforeSend: (event) =>
        orDrop(
          () =>
            ({
              ...scrubEvent(event as unknown as ScrubbableEvent),
              user: { ...ANONYMOUS_USER },
            }) as unknown as typeof event,
        ),
      beforeBreadcrumb: (breadcrumb) =>
        orDrop(
          () => filterBreadcrumb(breadcrumb as ScrubbableBreadcrumb) as typeof breadcrumb | null,
        ),
    });
    started = true;
  } catch {
    return false;
  }
  // スコープに置き、beforeSend を通らないネイティブのクラッシュにも効かせる。失敗しても beforeSend が付ける
  try {
    Sentry.setUser({ ...ANONYMOUS_USER });
  } catch {
    // 何もしない
  }
  return true;
}

/** 処理済みのエラーを送る。作り直したエラーに、1回の送信だけのタグと伏せた追加の情報を付ける（スコープは使わない） */
export function reportError(name: string, err: unknown, extra: Record<string, unknown>): void {
  quietly(() => {
    Sentry.captureException(toSendableError(err, name), {
      tags: { 'log.name': name },
      extra: scrubbedExtra(extra),
    });
  });
}

/** エラーを持たない失敗を、error のレベルのメッセージとして送る */
export function reportMessage(name: string, extra: Record<string, unknown>): void {
  quietly(() => {
    Sentry.captureMessage(name, {
      level: 'error',
      tags: { 'log.name': name },
      extra: scrubbedExtra(extra),
    });
  });
}

/** logger の info・warn をパンくずとして足す。ネイティブ側へ写るため、足す時点で伏せる */
export function addLogBreadcrumb(
  level: 'info' | 'warn',
  name: string,
  data: Record<string, unknown>,
): void {
  quietly(() => {
    const breadcrumb = filterBreadcrumb({
      category: 'log',
      level: level === 'warn' ? 'warning' : 'info',
      message: name,
      data,
    });
    if (breadcrumb) Sentry.addBreadcrumb(breadcrumb);
  });
}
