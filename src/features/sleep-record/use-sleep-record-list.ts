// 一覧画面用の状態（設計書 3.1「連携状態と案内」「読み込み中の表示」・3.4）。
// store の連携状態と DB の睡眠から、案内と整形済みの日ごとの行を作る
import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import { useShallow } from 'zustand/react/shallow';

import {
  formatBreakdown,
  formatDate,
  formatMinutes,
  formatTime,
} from '@/features/sleep-record/sleep-record-format.service';
import { buildGuides } from '@/features/sleep-record/sleep-record-guide.service';
import { localDate } from '@/features/sleep-record/sleep-record-period.service';
import {
  loadDayDetail,
  loadDaySummaries,
} from '@/features/sleep-record/sleep-record-query.service';
import { useSleepRecordStore } from '@/features/sleep-record/sleep-record.store';
import type {
  DayDetail,
  DaySummary,
  Guide,
  GuideAction,
  HealthOs,
  Stage,
} from '@/features/sleep-record/sleep-record.types';
import { now } from '@/lib/clock';
import { createRequestId } from '@/lib/request-id';
import { useRefocus } from '@/lib/use-refocus';

/** 一覧の1行（整形済み） */
export type SleepRecordListRow = {
  wakeDate: string;
  dateLabel: string;
  totalLabel: string;
  timeLabel: string;
  /** 昼寝がなければ `null` */
  napLabel: string | null;
};

/**
 * 一覧のいちばん上の「昨夜」のカード（04 の 3.10.5）。`found` は今朝の分（帰属日が今日の主睡眠）があるとき、
 * `notYet` はまだ届いていないとき
 */
export type SleepRecordLastNight =
  | {
      kind: 'found';
      totalLabel: string;
      timeLabel: string;
      accessibilityLabel: string;
      /** 横棒の区間。ステージなし・1分以上のステージがないときは `null`（横棒を出さない） */
      breakdown: { stage: Stage; minutes: number }[] | null;
      wakeDate: string;
    }
  | { kind: 'notYet' };

export type SleepRecordListState =
  | { kind: 'loading' }
  | {
      kind: 'ready';
      guides: Guide[];
      /** 許可の要求中（「連携する」ボタンを押せなくする） */
      requesting: boolean;
      /** 許可の要求・設定を開くの失敗の表示 */
      errors: string[];
      /** DB の読み取りに失敗したら `null`（「睡眠データを読み込めませんでした」を出す） */
      rows: SleepRecordListRow[] | null;
      /** 昨夜のカード。出さない（読み取りの失敗・睡眠が1件もない）ときは `null` */
      lastNight: SleepRecordLastNight | null;
    };

/** DB の読み取りの結果 */
type ListRead = { kind: 'loaded'; summaries: DaySummary[]; today: DayDetail } | { kind: 'failed' };

/**
 * DB から日ごとの要約一覧と、今日（`today`）の詳細を読む（失敗のログは窓口が出す）。要約が先で、要約が失敗したら詳細は読まない。
 * どちらが失敗しても読み取りの失敗にする。
 * `_trigger` は読み直しのきっかけ（版番号・再試行の回数・今日）で、値は使わない（これが変わったときだけ読み直す）
 */
function readList(today: string, _trigger: string): ListRead {
  try {
    const summaries = loadDaySummaries({ requestId: createRequestId() });
    const detail = loadDayDetail({ wakeDate: today, requestId: createRequestId() });
    return { kind: 'loaded', summaries, today: detail };
  } catch {
    return { kind: 'failed' };
  }
}

/** 昨夜のカード（04 の 3.10.5）。睡眠が1件もないときは出さない */
function toLastNight(read: ListRead): SleepRecordLastNight | null {
  if (read.kind === 'failed' || read.summaries.length === 0) return null;
  if (read.today.kind === 'none') return { kind: 'notYet' };
  const { main, breakdown } = read.today;
  const totalLabel = formatMinutes(main.asleepMinutes);
  const timeLabel = `${formatTime(main.startAt)}〜${formatTime(main.endAt)}`;
  return {
    kind: 'found',
    totalLabel,
    timeLabel,
    accessibilityLabel: `昨夜 ${totalLabel} ${timeLabel}`,
    breakdown:
      formatBreakdown(breakdown)?.map((row) => ({ stage: row.stage, minutes: row.minutes })) ??
      null,
    wakeDate: main.wakeDate,
  };
}

function toRow(day: DaySummary, today: Date): SleepRecordListRow {
  return {
    wakeDate: day.wakeDate,
    dateLabel: formatDate(day.wakeDate, today),
    totalLabel: formatMinutes(day.totalAsleepMinutes),
    timeLabel: `${formatTime(day.mainStartAt)}〜${formatTime(day.mainEndAt)}`,
    napLabel: day.napCount > 0 ? `昼寝 ${day.napCount}件` : null,
  };
}

export function useSleepRecordList() {
  // 「今日」（日付の書き方の年）を描画のたびに取るため、React Compiler の最適化から外す（02・03 のフックと同じ。04 の 3.1）
  'use no memo';
  // タブに戻ったときに描き直す（「今日」を取り直す。04 の 3.1）。DB の読み直しは今のまま版番号が上がったとき
  const [, setRefocusCount] = useState(0);
  useRefocus(() => setRefocusCount((n) => n + 1));
  const store = useSleepRecordStore(
    useShallow((s) => ({
      accessStatus: s.accessStatus,
      syncing: s.syncing,
      lastSyncError: s.lastSyncError,
      dataVersion: s.dataVersion,
      requestingAccess: s.requestingAccess,
      requestAccessFailed: s.requestAccessFailed,
      openSettingsFailed: s.openSettingsFailed,
      sync: s.sync,
      requestAccess: s.requestAccess,
      openSettings: s.openSettings,
    })),
  );
  const [readAttempt, setReadAttempt] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  // 初回の描画と、版番号が上がる（同期が成功する）たび・読み取りの再試行のたびに DB から読む。
  // DB の読み取りは同期関数なので描画の中で読み、読み終える前の表示（「読み込み中」や、誤った空の案内）の間を作らない。
  // 読み直しの間も、それまでの表示から結果だけが入れ替わる
  // 日付が変わったら（タブに戻ったときの描き直しで）今日の詳細を読み直す（04 の 3.10.5）
  const todayDate = localDate(now());
  const readTrigger = `${store.dataVersion}:${readAttempt}:${todayDate}`;
  const read = useMemo(() => readList(todayDate, readTrigger), [todayDate, readTrigger]);

  const { sync, requestAccess, openSettings } = store;
  const onAction = useCallback(
    (action: GuideAction) => {
      switch (action) {
        case 'requestAccess':
          return void requestAccess();
        case 'openSettings':
          return void openSettings();
        case 'retryAccess':
        case 'retrySync':
          return void sync();
      }
    },
    [sync, requestAccess, openSettings],
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await sync();
    } finally {
      setRefreshing(false);
    }
  }, [sync]);

  const retryRead = useCallback(() => setReadAttempt((n) => n + 1), []);

  let state: SleepRecordListState;
  if (store.accessStatus === null) {
    state = { kind: 'loading' };
  } else {
    const os: HealthOs = Platform.OS === 'android' ? 'android' : 'ios';
    const errors: string[] = [];
    if (store.requestAccessFailed) errors.push('連携の要求に失敗しました');
    if (store.openSettingsFailed) {
      errors.push(
        'ヘルスコネクトの設定を開けませんでした。設定アプリからヘルスコネクトを開いてください',
      );
    }
    const today = now();
    state = {
      kind: 'ready',
      guides: buildGuides({
        os,
        status: store.accessStatus,
        // 読み取りに失敗したときは、睡眠がないとは言えないので「睡眠データがありません」を出さない
        hasSessions: read.kind === 'failed' || read.summaries.length > 0,
        syncing: store.syncing,
        syncFailed: store.lastSyncError !== null,
      }),
      requesting: store.requestingAccess,
      errors,
      rows: read.kind === 'loaded' ? read.summaries.map((d) => toRow(d, today)) : null,
      lastNight: toLastNight(read),
    };
  }

  /** 行のタップ：その日の詳細へ移る */
  const openDay = (wakeDate: string) => router.push(`/sleep/${wakeDate}`);

  return { state, refreshing, onRefresh, onAction, retryRead, openDay };
}
