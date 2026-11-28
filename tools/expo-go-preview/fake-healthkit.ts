// Expo Go の画面確認モード（tools/expo-go-preview/README.md）で使う、HealthKit の偽物。
// アプリ（src/）が使う関数・列挙値だけを持ち、見本の睡眠（直近20日、毎晩）を返す。本物のヘルスケアは読まない

/** HealthKit の睡眠の値（本物の `CategoryValueSleepAnalysis` と同じ数値） */
export const CategoryValueSleepAnalysis = {
  inBed: 0,
  asleepUnspecified: 1,
  awake: 2,
  asleepCore: 3,
  asleepDeep: 4,
  asleepREM: 5,
} as const;

/** 許可の要求の状態（本物の `AuthorizationRequestStatus` と同じ数値） */
export const AuthorizationRequestStatus = { unknown: 0, shouldRequest: 1, unnecessary: 2 } as const;

export const isHealthDataAvailable = () => true;
export const getRequestStatusForAuthorization = async () => AuthorizationRequestStatus.unnecessary;
export const requestAuthorization = async () => true;

const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;

/** 見本の1晩：前日 23:00 就寝、覚醒10分のあと、浅い・深い・レムを繰り返す（レムの終わりの間隔は約95分） */
function nightOf(wakeDayMidnight: number, index: number) {
  const parts: [number, number][] = [
    [CategoryValueSleepAnalysis.awake, 10 + (index % 3)],
    [CategoryValueSleepAnalysis.asleepCore, 40],
    [CategoryValueSleepAnalysis.asleepDeep, 35],
    [CategoryValueSleepAnalysis.asleepREM, 20],
    [CategoryValueSleepAnalysis.asleepCore, 45],
    [CategoryValueSleepAnalysis.asleepDeep, 30],
    [CategoryValueSleepAnalysis.asleepREM, 20],
    [CategoryValueSleepAnalysis.asleepCore, 60],
    [CategoryValueSleepAnalysis.asleepREM, 25],
    [CategoryValueSleepAnalysis.asleepCore, 50 + (index % 4) * 10],
    [CategoryValueSleepAnalysis.awake, 5],
  ];
  let at = wakeDayMidnight - 60 * MIN;
  return parts.map(([value, minutes], i) => {
    const sample = {
      uuid: `preview-${wakeDayMidnight}-${i}`,
      value,
      startDate: new Date(at),
      endDate: new Date(at + minutes * MIN),
      sourceRevision: { source: { name: '見本', bundleIdentifier: 'preview.sample' } },
    };
    at += minutes * MIN;
    return sample;
  });
}

/** 睡眠のサンプル：直近20日（今日を含む）の見本のうち、期間に入るもの */
export async function queryCategorySamples(
  _type: string,
  options: { filter?: { date?: { startDate?: Date; endDate?: Date } } },
) {
  const start = options.filter?.date?.startDate?.getTime() ?? 0;
  const end = options.filter?.date?.endDate?.getTime() ?? Date.now();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const samples = [];
  for (let d = 0; d < 20; d += 1) {
    samples.push(...nightOf(today.getTime() - d * DAY, d));
  }
  return samples.filter((s) => s.startDate.getTime() < end && s.endDate.getTime() > start);
}
