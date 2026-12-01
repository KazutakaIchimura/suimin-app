// エラー監視の起動の1行（設計書 docs/features/05_error-monitoring.md の 3.4）。
// src/app/_layout.tsx が副作用のための import 1行で読み込み、最初の描画より前に1回だけ動く（モジュールは1回しか評価されない）。
// 環境変数・Expo Go か・開発中かを読むのはここだけにし、起動の決まりは error-report-start.ts に置く
import { isRunningInExpoGo } from 'expo';

import { startErrorReport } from '@/lib/error-report-start';

startErrorReport({
  dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
  isExpoGo: isRunningInExpoGo(),
  isDev: __DEV__,
});
