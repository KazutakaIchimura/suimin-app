// Expo Go の画面確認モード（tools/expo-go-preview/README.md）で使う、ヘルスコネクトの偽物。
// iPhone の Expo Go では使われない（iOS は HealthKit の偽物を使う）。アプリが import する名前だけを持つ。
// 列挙値はネイティブを読まない本物のファイルから使う
// @ts-expect-error 型定義のないファイル（列挙値だけを持つ素の JavaScript）。指示は次の1行にだけ効くので、import を1行にする
import * as constants from 'react-native-health-connect/lib/commonjs/constants';

export const { SdkAvailabilityStatus, SleepStageType } = constants;

export const getSdkStatus = async () => 1; // SDK_UNAVAILABLE（画面確認モードでは使わない）
export const initialize = async () => true;
export const getGrantedPermissions = async () => [];
export const requestPermission = async () => [];
export const openHealthConnectSettings = () => {};
export const readRecords = async () => ({ records: [] });
export type ReadRecordsOptions = Record<string, unknown>;
