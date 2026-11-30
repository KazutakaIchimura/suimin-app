// タブに戻ったとき（初めて開いたあとにフォーカスを取り戻したとき）に呼ぶフック（設計書 docs/features/04_visual-design.md の 3.1）。
// 戻った回数は、画面のルートを包む MountOnFirstFocus が RefocusContext で渡す。最初に開いたときは呼ばない
// （画面ができたときの読み込みは各フックの今の useEffect が行うので、最初に2回読まないため）。
// ルーターの外（画面の部品を直接描くテスト）では回数が 0 のままなので、呼ばない（例外も出ない）
import { useContext, useEffect, useEffectEvent } from 'react';

import { RefocusContext } from '@/lib/mount-on-first-focus';

export function useRefocus(onRefocus: () => void): void {
  const refocusCount = useContext(RefocusContext);
  const run = useEffectEvent(onRefocus);
  useEffect(() => {
    if (refocusCount > 0) run();
  }, [refocusCount]);
}
