// 初めて開いたときに画面を作り、タブに戻った回数を子に渡す部品（設計書 docs/features/04_visual-design.md の 3.1）。
// ネイティブのタブは、起動時にまだ開いていないタブの画面も作る。詳細の URL から開くと、下の一覧も先に作る。
// そのままでは「画面ができたとき」と「初めて開いたとき」がずれるので、初めてフォーカスしたときに子を描き、以後は描いたままにする。
// また、初めて開いたあとにフォーカスを取り戻した回数（タブに戻った回数）を RefocusContext で子に渡す（use-refocus.ts が読む）。
// どの機能にも属さない画面の移動の基盤なので src/lib/ に置く
import { useIsFocused } from 'expo-router';
import { createContext, useState, type ReactNode } from 'react';

/** 初めて開いたあとにフォーカスを取り戻した回数。ルーターの外（画面の部品を直接描くテスト）では 0 のまま */
export const RefocusContext = createContext(0);

type FocusState = { seen: boolean; focused: boolean; refocusCount: number };

export function MountOnFirstFocus({ children }: { children: ReactNode }) {
  const focused = useIsFocused();
  const [state, setState] = useState<FocusState>({ seen: focused, focused, refocusCount: 0 });
  // 描画中に状態を更新する React の書き方（前の描画のフォーカスと比べて次の状態を決める）
  if (focused !== state.focused) {
    setState({
      seen: state.seen || focused,
      focused,
      // 一度開いたあと、離れてまたフォーカスしたら1回数える
      refocusCount: focused && state.seen ? state.refocusCount + 1 : state.refocusCount,
    });
  }
  if (!state.seen && !focused) return null;
  return <RefocusContext value={state.refocusCount}>{children}</RefocusContext>;
}
