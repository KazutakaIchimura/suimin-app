// 時と分を入れる部品（設計書 docs/features/03_smart-alarm.md の 3.3）。押すと OS の時刻ピッカーを出し、選んだ時と分を返すだけ。
// Android はピッカーを出すとダイアログになり、選ぶか閉じると `onChange` が呼ばれる。iOS もここで閉じる
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { AppText } from '@/lib/ui/app-text';

type Props = {
  /** 行の左に出す名前（例：「就寝予定」。04 の 3.4） */
  name: string;
  /** 読み上げの文字（例：「就寝予定 23:34」） */
  label: string;
  /** 行の右に出す時刻（例：「23:34」） */
  time: string;
  /** ピッカーに出す時刻（UNIX ミリ秒） */
  value: number;
  /** ピッカーの `testID` */
  testID: string;
  onPick: (hour: number, minute: number) => void;
};

export function SmartAlarmTimeInput({ name, label, time, value, testID, onPick }: Props) {
  const [open, setOpen] = useState(false);
  const onChange = (event: DateTimePickerEvent, date?: Date) => {
    setOpen(false);
    if (event.type === 'set' && date !== undefined) onPick(date.getHours(), date.getMinutes());
  };
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <AppText>{name}</AppText>
        <AppText variant="number" color="primary">
          {time}
        </AppText>
      </Pressable>
      {open && (
        <DateTimePicker
          testID={testID}
          mode="time"
          is24Hour
          value={new Date(value)}
          onChange={onChange}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pressed: { opacity: 0.7 },
});
