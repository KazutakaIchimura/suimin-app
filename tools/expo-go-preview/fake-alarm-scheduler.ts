// Expo Go の画面確認モード（tools/expo-go-preview/README.md）で使う、react-native-alarm-scheduler の偽物。
// アプリ（src/）が使う関数だけを持ち、予約・予定をメモリに持つだけ（アラームは鳴らない。アプリを閉じると消える）

type Occurrence = {
  occurrenceId: string;
  alarmId: string;
  scheduledFor: number;
  relationship: 'primary' | 'deferred' | 'followUp';
  phase: 'scheduled' | 'ringing' | 'completed' | 'cancelled';
};

let scheduled: { id: string; timestamp: number }[] = [];
let occurrences: Occurrence[] = [];

const PERMISSION = {
  platform: 'ios',
  status: 'authorized',
  canScheduleExactAlarms: true,
  canOpenSettings: true,
};

const AlarmScheduler = {
  getPermissionsAsync: async () => ({ ...PERMISSION }),
  requestPermissionsAsync: async () => ({ ...PERMISSION }),
  openAlarmSettingsAsync: async () => false,
  openFullScreenIntentSettingsAsync: async () => false,
  scheduleAlarmAsync: async (input: { id: string; timestamp: number }) => {
    scheduled.push({ id: input.id, timestamp: input.timestamp });
    occurrences.push({
      occurrenceId: input.id,
      alarmId: input.id,
      scheduledFor: input.timestamp,
      relationship: 'primary',
      phase: 'scheduled',
    });
    return { ...input, hour: 0, minute: 0, title: '', weekdays: [], platform: 'ios' };
  },
  cancelAlarmAsync: async (id: string) => {
    scheduled = scheduled.filter((a) => a.id !== id);
    occurrences = occurrences.filter((o) => o.alarmId !== id);
    return true;
  },
  getScheduledAlarmsAsync: async () => scheduled.map((a) => ({ ...a })),
  getAlarmOccurrencesAsync: async (alarmId?: string) =>
    occurrences
      .filter((o) => alarmId === undefined || o.alarmId === alarmId)
      .map((o) => ({ ...o })),
  getCurrentAlarmContextAsync: async () => null,
  getPendingNativeAlarmHandoffAsync: async () => null,
  clearPendingNativeAlarmHandoffAsync: async () => {},
  resolveAlarmOccurrenceAsync: async () => {
    throw new Error('画面確認モードではスヌーズできません');
  },
  addListener: () => ({ remove: () => {} }),
};

export default AlarmScheduler;
export { AlarmScheduler };
