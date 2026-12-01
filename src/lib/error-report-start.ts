// 環境を決めて Sentry を起動し、logger に送り先を登録する（設計書 docs/features/05_error-monitoring.md の 3.2・3.4）。
// 読み込んだだけでは何もしない（起動の1行は error-report-init.ts）
import {
  addLogBreadcrumb,
  initErrorReport,
  reportError,
  reportMessage,
  type ErrorReportEnvironment,
} from '@/lib/error-report';
import { setLogReporter } from '@/lib/logger';

let started = false;

/** どの実行環境から送るか。Expo Go（画面確認モード）・開発ビルド・リリースビルド */
export function errorReportEnvironmentOf(input: {
  isExpoGo: boolean;
  isDev: boolean;
}): ErrorReportEnvironment {
  if (input.isExpoGo) return 'expo-go';
  return input.isDev ? 'development' : 'production';
}

/**
 * Sentry を起動し、起動できたときだけ logger の送り先を登録する。
 * 起動できたあとは何もしない。起動しなかった（dsn が空・init の失敗）ときは、次の呼び出しで起動を試みる
 */
export function startErrorReport(input: {
  dsn: string | undefined;
  isExpoGo: boolean;
  isDev: boolean;
}): void {
  if (started) return;
  started = initErrorReport({ dsn: input.dsn, environment: errorReportEnvironmentOf(input) });
  if (started) {
    setLogReporter({ error: reportError, message: reportMessage, breadcrumb: addLogBreadcrumb });
  }
}
