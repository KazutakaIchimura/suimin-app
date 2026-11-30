# 見た目と画面の移動（タブ・配色・アイコン）

## 1. 概要
- アプリ全体の見た目を整える。01〜03 の画面は色・文字の大きさ・余白の指定がほぼなく、OS の既定の文字が並ぶだけだった
- 下にネイティブのタブ（`expo-router/native-tabs` の `NativeTabs`）を置き、「記録」「推移」「アラーム」の3つの画面を切り替える。iOS 26 では OS 標準の Liquid Glass のタブバーになる
- 配色は OS のライト・ダークの設定に合わせて切り替える（2組の配色）
- アイコンは `expo-symbols` で出す（iOS は SF Symbols、Android は Material Symbols）。書体は OS 標準
- 画面上部の見出し（ヘッダー）を日本語にする（今はルート名の `index`・`chart`・`alarm`・`sleep/[date]` がそのまま出ている）
- 時刻・睡眠時間などの数字を大きく出し、ボタン・カードを押せる見た目にする。睡眠ステージの内訳に色の横棒を足す
- 業務ロジック（同期・集計・候補の計算・アラームの設定）は変えない。変えるのは、画面の部品・ルートの置き場所・画面用のフック（返す値の形、タブに戻ったときの読み直し）と、03 の整形サービスに足す分けた文言の関数だけ

## 2. 背景
- 人間が 2026-11-29 に Expo Go（画面確認モード）で iPhone から画面を見て「非常に殺風景」と判断した。要件（`docs/requirement.md`）の機能は 01〜03 でそろったので、毎日使える見た目にする
- 方向は人間が 2026-11-30 に、比較を見て決めた
  - 配色：OS のライト・ダークに合わせる（ダーク固定・ライト固定は選ばなかった）
  - 画面の移動：下にタブを置く（今のまま一覧から各画面へ進む形は選ばなかった）
  - タブの方式：ネイティブのタブ（JS の `Tabs` は選ばなかった。iOS 26 の Liquid Glass にしたいため）
  - アイコン：`expo-symbols`（`@expo/vector-icons` は SDK 58 のドキュメントで「非推奨になる予定」とされている）
  - 書体：OS 標準（独自の書体は入れない）
  - 一覧の「週・月の推移」ボタンはタブと重なるので消す。アラームの入口（設定中のアラームの時刻）は一覧の上に残す
  - 日ごとの詳細は「記録」タブの中で開く（タブは出したまま）
- 画面構成は、実機で使って変える可能性がある（PR #1 への人間のコメント）。今回も、判定・文言・整形はフックとサービスに置いたまま、画面の部品は表示と操作の受け付けだけにする

## 3. 詳細設計

### 3.1 画面の移動
- 下のタブは3つ。ラベルとアイコン（`NativeTabs.Trigger.Icon` の `sf`＝iOS、`md`＝Android の Material Symbols）

| タブ | ルートのグループ | 最初の画面（URL） | アイコン（iOS／Android） |
| --- | --- | --- | --- |
| 記録 | `(record)` | 一覧（`/`） | `bed.double.fill`／`bed` |
| 推移 | `(chart)` | 週・月のグラフ（`/chart`） | `chart.bar.fill`／`bar_chart` |
| アラーム | `(alarm)` | アラーム（`/alarm`） | `alarm.fill`／`alarm` |

- ネイティブのタブにはヘッダーがないため、タブごとに Stack を入れ子にする（SDK 58 の native-tabs のドキュメント）。詳細（`/sleep/<帰属日>`）は「記録」の Stack に置く
- URL は今と同じ（グループの名前は URL に出ない）。そのため、今の移動の関数（`router.push('/sleep/…')`・`router.navigate('/alarm')`）と E2E のディープリンクは変えない
- 移動の動き（2026-11-30、Jest の `renderRouter` で使い捨てのテストを書いて確かめた）
  - アラームのタブ（`/alarm`）で `router.back()` すると、前に開いていたタブ（例：一覧 `/`）に戻る（タブの履歴で戻る。2026-11-30 に Jest で確かめた）。Android の端末の戻るボタンの動きは別で、3.9 の実機で確かめる
  - グラフの日を押すと（`router.push('/sleep/<帰属日>')`）、「記録」タブに切り替わって詳細が開く。戻ると「記録」の一覧に戻る（グラフには戻らない。人間が了承）
  - アラームの入口を押す・アプリを開いた理由（03 のスヌーズ）で `router.navigate('/alarm')` すると、「アラーム」タブに切り替わる。続けて呼んでも積み増さない
  - 詳細の URL から開くと、詳細の下に一覧が入る（戻ると一覧）。「記録」の Stack の最初の画面を一覧にする（`unstable_settings` の `anchor: 'index'`（SDK 58 では `initialRouteName` は非推奨で、警告が出る））
- 一覧の「週・月の推移」ボタンと、フックの `openChart` は消す（タブで移る）
- タブを切り替えても、一度開いた各タブの画面は作り直さない（ネイティブのタブの動き）。グラフで選んだ期間などは、タブを行き来しても残る（2026-11-30、Jest で画面の状態が残ることを確かめた）

#### タブに戻ったとき（フォーカス）
- 01〜03 のフックは「画面を開く＝画面を作る」前提で、画面ができたときに読み直し、描画のときに「今」を取っている。タブでは画面が残るため、戻っても描き直されず、「今から寝る」の候補が前に開いた時刻のままになる。そこで、タブの画面に戻ったとき（expo-router の `useFocusEffect`。最初に開いたときも呼ばれる）の2回目以降（タブに戻ったとき）を、今の「画面を開いたとき」と同じに扱う（2026-11-30、ネイティブのタブで Jest でも戻るたびに呼ばれることを確かめた）
  - ネイティブのタブは、起動時にまだ開いていないタブの画面も作る。また、詳細の URL から開くと、下の一覧も先に作る（どちらも 2026-11-30 に Jest で確かめた。`/` で起動するとアラームの画面も作られ、フォーカスは移ったときに来る）。そのままでは「画面ができたとき」と「最初に開いたとき」がずれ、アラームの画面の読み込みが起動時に走り、候補は起動時の今のままになる
  - そこで、各画面の中身を「初めてフォーカスしたときに作り、そのあとは残す」部品（`src/lib/mount-on-first-focus.tsx` の `MountOnFirstFocus`。`useIsFocused` で初めて `true` になったら子を描き、以後は描いたままにする）で包む。`src/app/` の各画面のルートファイルが、features の画面の部品をこれで包んで描画する。これで「画面ができたとき＝初めて開いたとき」になり、01〜03 の「画面を開いたとき」の前提が保たれる（2026-11-30 に Jest で確かめた：どのタブも、詳細の URL から開いた下の一覧も、画面ができたのと同じときに最初のフォーカスが来る）
  - 画面ができたときの読み込み（今の `useEffect`）は残し、タブに戻ったとき（初めて開いたあとにフォーカスを取り戻したとき）だけ読み直す。最初に開いたときに2回読まないため
  - 戻った回数は、画面のルートを包む `MountOnFirstFocus` が `useIsFocused` で数え、React の context（`RefocusContext`）で子に渡す。各フックは `src/lib/use-refocus.ts` の `useRefocus(処理)` で、回数が増えたときに処理を呼ぶ（`useEffectEvent` で最新の処理を呼ぶ）。各フックで `useFocusEffect` を直接使わないのは、ルーターを通さずに画面の部品を描く既存の中間テスト（DB の読み取りの失敗を起こすもの）で `useNavigation` が「ナビゲーションが見つからない」例外を投げるため（2026-11-30 の実装で分かった。expo-router のテスト用の `render` の中では出ないが、素の RNTL の `render` では出る）。context なら、ルーターの外では既定の 0 のままで、何も呼ばない
  - 描き直しは、フックの中の「戻った回数」の状態を増やして起こす（`'use no memo'` のフックは描画のたびに「今」を取るので、描き直せば新しい今になる）
  - 前面に戻ったとき（`AppState` の `background` → `active`）の今の処理はそのまま残す（アプリを閉じずに別のアプリから戻ったとき用。タブに戻ったときとは別のきっかけで、両方で動く）
  - 03 `use-smart-alarm.ts`：戻ったときに、設定中のアラームを読み直し（`reloadNext`）、使う値を読み直し（読み直しのきっかけの回数を増やす）、描き直す（「今」を取り直すので、今から寝るの候補・就寝予定の既定が新しい時刻になる）
  - 03 `use-smart-alarm-entry.ts`：「記録」タブに戻ったときに、設定中のアラームを読み直す
  - 01 `use-sleep-record-list.ts`・`use-sleep-record-detail.ts`、02 `use-sleep-record-chart.ts`：戻ったときに描き直す（「今日」を取り直す。日付の書き方・グラフの範囲・未来の日が新しい今日になる）。一覧と詳細のフックには今 `'use no memo'` がないので足す（React Compiler が描画中の `now()` をキャッシュすると、描き直しても今日が変わらないため。02・03 のフックと同じ）。DB の読み直しは今のまま（版番号が上がったとき）
  - そのまま残すもの：選んだ就寝予定・起きたい時刻、グラフで選んだ期間（入力した値は残す。就寝予定は過ぎたら今に戻る 03 の規則のまま）。操作の結果の案内は今も store に持っていて画面を開き直しても残るので、今のまま（次の操作か 03 の規則で消える）

### 3.2 配色
- OS の設定（`useColorScheme`）がダークならダーク、それ以外（ライト・不明）はライトの配色を使う。`app.json` の `userInterfaceStyle` は今のまま `automatic`。Android の開発ビルドに要る `expo-system-ui` は導入済み
- 配色は純粋なデータ（`src/lib/ui/app-theme.ts`）として持ち、画面の部品は名前（役割）で色を使う。色の値を部品に直書きしない

| 役割 | ライト | ダーク | 使う場所 |
| --- | --- | --- | --- |
| `background` | `#F5F6FB` | `#0E1330` | 画面の背景 |
| `surface` | `#FFFFFF` | `#1A2147` | カード・ヘッダー |
| `surfaceMuted` | `#ECEEF7` | `#232B57` | 選んでいない切り替えボタン・横棒の下地 |
| `border` | `#DDE1EE` | `#2C3566` | カードの線・区切り |
| `text` | `#1B1F3B` | `#E8EAF6` | 本文・数字 |
| `textMuted` | `#5A6080` | `#A9AFD1` | 補足・見出しの小さな文字 |
| `primary` | `#4F5BD5` | `#8FA2FF` | 差し色・選んだタブ・ボタン |
| `onPrimary` | `#FFFFFF` | `#0E1330` | `primary` の上の文字 |
| `danger` | `#C62845` | `#FF7A8A` | 失敗の表示 |
| `chartBar` | `#4F5BD5` | `#8FA2FF` | グラフの棒（睡眠時間） |
| `chartBand` | `#8E7CC3` | `#B9A6F0` | グラフの帯（就寝〜起床） |
| `stageDeep` | `#3B4BC8` | `#5C6CFF` | ステージ「深い」 |
| `stageLight` | `#7C8CF0` | `#9AA8FF` | ステージ「浅い」 |
| `stageRem` | `#B07CE8` | `#C79BFF` | ステージ「REM」 |
| `stageAwake` | `#F0A35E` | `#FFB877` | ステージ「覚醒」 |
| `stageUnspecified` | `#A3A8BF` | `#7A809E` | ステージ「不明」 |

- 文字の見やすさ：文字に使う組み合わせ（`text`・`textMuted`・`primary`・`danger` と `background`・`surface`、`text`・`textMuted`・`primary` と `surfaceMuted`（`secondary` のボタン・選んでいない切り替え・昼寝のラベル）、`onPrimary` と `primary`）は、ライト・ダークとも WCAG AA のコントラスト比 4.5:1 以上にする（2026-11-30 に計算して全組み合わせ 4.79 以上を確認。テスト U12-2 で守る）
- expo-router の `ThemeProvider`（`'expo-router'` から import。SDK 56 以降）に、配色から作ったナビゲーションの色（`primary`・`background`・`card`＝`surface`・`text`・`border`・`notification`＝`danger`）を渡す。ヘッダー・画面の背景・戻るボタンの色がこれで決まる。iOS 26 のネイティブのタブ・Stack で白い背景が一瞬出るのもこれで防ぐ（SDK 58 のドキュメント）
- タブバーの色：選んだタブのアイコン・ラベルは `primary`（`NativeTabs` の `tintColor`）。iOS 26 ではタブバーの背景は Liquid Glass になる（ドキュメントで、iOS 26 では背景色の指定が効かないとされている）。背景色 `surface` は OS を分けずに渡し、効くのは Android と iOS 18 以前だけ（impl レビューで明記）。選んでいないタブのアイコン・ラベルは `textMuted`
- 起動時の DB の準備の失敗（`src/lib/migration-gate.tsx`）の表示も、配色の `background`・`text` を使う。`MigrationGate` は `AppThemeProvider` の外にあるため、失敗の表示の部品が `useAppTheme()` を直接呼ぶ（OS の設定を読むだけなので、ナビゲーションの色は要らない）

### 3.3 文字と部品
- 書体は OS 標準。文字の種類を5つに決め、画面の部品はこの名前で使う（`src/lib/ui/app-text.tsx`）

| 種類 | 大きさ・太さ | 使う場所 |
| --- | --- | --- |
| `display` | 34・太字・数字の幅をそろえる（`fontVariant: ['tabular-nums']`） | 設定中のアラームの時刻、詳細の合計睡眠時間 |
| `number` | 22・太字・数字の幅をそろえる | 一覧の睡眠時間、候補の時刻、平均の値 |
| `heading` | 17・太字 | 節の見出し（「今から寝る」など） |
| `body` | 15 | 本文・ボタンの文字 |
| `caption` | 13・`textMuted` | 補足（時刻の範囲・使う値の説明・目盛り） |

- 文字の大きさは OS の文字サイズ設定に合わせて大きくなる（React Native の既定のまま。止めない）
- 共通の部品（`src/lib/ui/`）
  - カード（`app-card.tsx`）：`surface` の背景・角丸 16・内側の余白 16。押せるカードは押している間だけ薄くする（`Pressable` の `pressed` で不透明度 0.7。押している一瞬だけなので、文字の見やすさの組み合わせには入れない）。押せないとき（`disabled`）は押しても何もせず、読み上げの状態を `disabled` にし、不透明度 0.4 にする。押せるカードは右端に「›」のアイコン（`chevron.right`／`chevron_right`）
  - ボタン（`app-button.tsx`）：種類は `primary`（塗り）・`secondary`（`surfaceMuted` の塗り）・`text`（文字だけ）。押せないとき（`disabled`）は薄くする（不透明度 0.4）。押せる範囲は縦 44 以上
  - アイコン（`app-icon.tsx`）：`expo-symbols` の `SymbolView` に、iOS と Android の名前（`name={{ ios, android }}`）と色（配色の役割の名前で受け取り、既定は `textMuted`。値は `useAppTheme()` から引く）・大きさ（既定 20）を渡すだけ。読み上げの対象にしない（意味は隣の文字で伝える）
  - 失敗・案内のカード（`app-notice.tsx`）：左にアイコン、右に文言とボタン。種類は `info`（`primary` のアイコン）・`error`（`danger` のアイコン）
- 画面の余白：画面の左右 16、カードの間 12、節の間 24

### 3.4 画面ごとの見た目
案内・ボタンの文言、読み上げの文字、出す条件は 01〜03 の設計書のとおりで、変えない（変えるのは並べ方と見た目。見た目のために足す見出しと分けた文字は、この節と 3.5 に書く）。文言を2つの文字に分けて出すところは、読み上げの文字（`accessibilityLabel`）を今の1本の文字のままにする（読み上げと、文言でボタンを探す既存のテストと E2E を変えないため）。押せない部品（設定中のアラームのカードの文字の部分・平均のカード）も、`accessible` で1つの要素にまとめて同じ読み上げの文字を付ける（分けた文字がそれぞれ別の要素として読み上げられないように）。`accessible` でまとめると子の要素は読み上げ・操作から外れるので、まとめるのは文字だけの View にし、ボタン（設定中のアラームのカードの「解除」など）はその外の別の要素に置く。

#### 記録（一覧、`/`）
- ヘッダー「睡眠の記録」
- いちばん上にアラームの入口のカード（押せるカード）：アラームのアイコン（`alarm.fill`／`alarm`）、小さな「アラーム」と、大きな（`number`）時刻または「未設定」。読み込み中・読み取りの失敗は「アラーム」だけ（03 の 3.4 のとおり）。読み上げの文字は今の「アラーム 6:58」「アラーム 未設定」「アラーム」
- 連携状態の案内は案内のカード（`info`）。同期の失敗・読み取りの失敗は失敗のカード（`error`）。「再試行」などのボタンは `primary`
- 日ごとの行はカード（押せるカード）：上に日付（`caption`）、大きな睡眠時間（`number`）、その下に就寝〜起床の時刻（`caption`）。昼寝があれば「昼寝 …」を小さなラベル（`surfaceMuted` の角丸）で出す
- 読み込み中は、画面の中央に `ActivityIndicator`（`primary`）と「読み込み中」

#### 詳細（`/sleep/<帰属日>`）
- ヘッダー「睡眠の詳細」
- いちばん上に日付（`heading`、一覧と同じ 01 の `formatDate`。例「11月29日（土）」）
- 主睡眠のカード：大きな合計睡眠時間（`display`）、就寝〜起床の時刻（`caption`）
- ステージ内訳のカード：色の横棒（高さ 12、角丸。ステージごとに分の長さの比（`flex` に分を渡す）で、深い→浅い→REM→覚醒→不明の順に並べる。01 の内訳の並びのまま）。割合（%）は四捨五入のため合計が 99・101 になりうるので長さには使わず、分の比にして横棒の幅いっぱいにちょうど収める。01 の内訳は1分未満のステージを出さないので、長さ 0 の区間はできない。横棒の下に、ステージごとの行（色の丸・今の文言「深い 1時間30分 20%」）を出す。横棒は読み上げの対象にしない（行の文言で伝える）。ステージがなければ今のまま「ステージ情報なし」
- 昼寝は「昼寝」の見出しの下にカードで並べる（時刻・睡眠時間）
- 日付が正しくない・データなし・読み取りの失敗は、画面の中央にアイコンと文言（失敗のときは「再試行」の `primary` ボタン）

#### 推移（`/chart`）
- ヘッダー「睡眠の推移」
- 週・月の切り替えは、横に並べた2つのボタン（選んだほうは `primary` の塗り・`onPrimary` の文字、選んでいないほうは `surfaceMuted`）。読み上げの「選択中」（`accessibilityState.selected`）は今のまま
- 期間の移動は、左右の矢印のアイコンボタン（`chevron.left`／`chevron_left`、`chevron.right`／`chevron_right`）と、中央の期間の見出し（`heading`）。ボタンの読み上げの名前は今の「前の週」「次の月」など。押せないときは薄くする
- 平均は3つの小さなカード（平均睡眠・就寝・起床）を横に並べ、上に小さな名前（`caption`）、下に値（`number`）。読み上げの文字は今の「平均 7時間25分」「就寝 23:40」「起床 7:05」
- グラフはカードの中に置き、棒は `chartBar`、帯は `chartBand`、目盛りと日付の文字は `textMuted`（グラフの画面の部品が `useAppTheme()` から色を引き、棒・帯の色を描画の部品へ props で渡す。目盛り・日付の文字は画面の部品の中の文字なので、画面の部品が `textMuted` を使う。描画の部品は今のまま計算しない）
- 期間に睡眠がないときは、カードの中にアイコンと今の文言

#### アラーム（`/alarm`）
- ヘッダー「アラーム」
- 設定中のアラームのカード：小さな「次のアラーム」と、大きな時刻（`display`。今日でなければ日付、スヌーズなら「（スヌーズ）」を時刻の下に `caption`）。設定されていなければ「アラームは設定されていません」（`body`）。「解除」は `secondary` のボタン。読み上げの文字は今の「次のアラーム 6:58」
- 操作の結果と案内（設定した・失敗した・許可がないなど）は案内のカード（失敗は `error`、それ以外は `info`）
  - （impl レビューで追加）失敗かどうかは、03 の store（`smart-alarm.store.ts`）が結果を入れるときに `failed` として一緒に決め、フックが `resultKind`（`'error' | 'info'`）として返す。画面の部品は受け取った値を案内のカードへ渡すだけ。失敗（`error`）：予約の失敗（例外・`invalid`・許可の要求の例外）、予約のあとの取り消しの失敗、「その時刻は過ぎています」、許可がない・使えない端末（`blocked`。アラームは設定されていない）、解除の失敗、スヌーズの失敗（再試行のあり・なしとも）、「設定を開けませんでした」が足されたとき（成功の文言と並んでいても `error`）。許可がないときに「設定を開く」で設定が開けても、アラームは設定されていないので `error` のまま。失敗でない（`info`）：設定の成功（全画面の許可の案内が並ぶときも含む）、解除の成功、スヌーズの成功
- 使う値の説明（「入眠 14分（標準値…）・1サイクル 90分…」）は、情報のアイコン（`info.circle`／`info`）と `caption` で出す
- 「今から寝る」「起床時刻を指定」は節の見出し（`heading`）。候補はカード（押せるカード）：大きな時刻（`number`）と、その右に説明（`caption`。例「4サイクル・6時間14分後」「希望の時刻・8時間30分」）。読み上げの文字は今の「5:14 4サイクル（6時間14分後）」
- 就寝予定・起きたい時刻の入力は、カードの中の行：左に名前（「就寝予定」「起きたい時刻」）、右に時刻（`number`、`primary`）。読み上げの文字は今の「就寝予定 23:34」。押すと今のまま OS の時刻ピッカー
- 操作中（`busy`）は候補のカード・解除のボタンを `disabled` にする（押せないのは今のまま。見た目は薄くなる）

### 3.5 画面用のフックが返す値の形の変更
見た目のために、文言を分けて返す。分け方は純粋関数（サービス層）で決める。今の1本の文字を作る関数（`formatCandidate`・`formatNextAlarm`・`formatEntry`）は変えず、読み上げの文字に使い続ける（既存の単体テストがそのまま守る）。分けた値の関数は新しく足し、期待する文字を完全一致で単体テストする。分けた値をつないでも今の文字にはならない（区切りが「・」とかっこで違う）ので、読み上げには使わない

- 03 `src/features/smart-alarm/smart-alarm-format.service.ts`
  - 追加 `formatCandidateParts(candidate, mode)`：`{ time: '5:14', detail: '4サイクル・6時間14分後' }`（起床時刻を指定は「後」なし、希望の時刻は「希望の時刻・8時間30分」）。`formatCandidate` は今の文字のまま
  - 追加 `formatNextAlarmParts(next, now)`：`{ caption: '次のアラーム', time: '6:58', note: '11月30日（月）' | '（スヌーズ）' | '11月30日（月）（スヌーズ）' | null }`。設定なしは `null`。`formatNextAlarm` は今の文字のまま
  - 追加 `formatEntryParts(state, now)`：`{ caption: 'アラーム', value: '6:58' | '11月30日（月） 6:58' | '6:58（スヌーズ）' | '11月30日（月） 6:58（スヌーズ）' | '未設定' | null }`（読み込み中・失敗は `value: null`）。`formatEntry` は今の文字のまま
- 03 `use-smart-alarm.ts`：候補のボタン（`CandidateButton`）に `time`・`detail` を足す（`label` は読み上げ用に残す）。`nextParts` を足す（`nextLabel` は読み上げ用に残す）
  - （impl レビューで追加）`resultKind`（`'error' | 'info'`。3.4「アラーム」）と、結果のカードを出すか（`hasResult`）を足す。03 の store の結果（`OperationResult`）に `failed` を足す
- 03 `use-smart-alarm-entry.ts`：`parts` を足す（`label` は読み上げ用に残す）
- 01 `use-sleep-record-detail.ts`：`found` に `dateLabel`（01 の `formatDate`。今日は `@/lib/clock` の `now()` を描画のたびに取り、他のフックと同じく `'use no memo'` にする）を足す。`breakdown` を文字の配列から `{ stage, label, minutes }` の配列にする（`label` は今の文字「深い 1時間30分 20%」、`minutes` は 01 のサービスが返す分のまま）。横棒の長さは `minutes` の比にする
- 01 `use-sleep-record-list.ts`：`openChart` を消す
- 02 `use-sleep-record-chart.ts`：変えない（平均は今も `total`・`bed`・`wake` を分けて返している。色は配色で、画面の状態ではないので、フックでは扱わない）
- 画面の部品は、受け取った値を並べるだけ。色はどの部品も `useAppTheme()` の配色から引く（ステージの色は、ステージの名前から配色の役割を引く対応表 `STAGE_COLOR_ROLE` を `src/features/sleep-record/sleep-record-stage-color.ts` に1つだけ置き、横棒の部品と詳細の画面の色の丸の両方が使う。表示だけの対応（配色の役割の名前を返すだけ）で、業務の判定ではない）

### 3.6 ファイル構成と責務

#### 設定・依存
- `npx expo install expo-symbols`（SDK 58 の推奨版 ~58.0.5。Android・iOS・Expo Go に対応）
- ネイティブのタブは expo-router（導入済みの 58.0.32）の `expo-router/native-tabs`。追加のパッケージはない（中で `react-native-screens` を使う。導入済み）
- `app.json` は変えない（`userInterfaceStyle: automatic` のまま）
- 画面確認モード（`tools/expo-go-preview/`、`metro.config.js`）は変えない。`expo-symbols` は SDK 58 のドキュメントで Expo Go の対応が明記されている。ネイティブのタブは Expo Go の対応の記載がないが、中で使う `react-native-screens` は Expo Go に入っているので、偽物に差し替えずに動く見込み（3.9 で確かめる）

#### 共通の見た目（`src/lib/ui/`。新規）
どの機能にも属さない見た目の基盤として `src/lib/` に置く（3.8、architecture.md の `src/lib/` の説明）。
- `src/lib/ui/app-theme.ts`：ライト・ダークの配色（3.2 の表）と、OS の設定から配色を選ぶ純粋関数 `themeOf(scheme)`、ナビゲーションの色を作る純粋関数 `navigationThemeOf(theme, base)`（`base` は expo-router の `DefaultTheme`・`DarkTheme`。`app-theme-provider.tsx` が渡す）。React に依存しない
- `src/lib/ui/use-app-theme.ts`：`useColorScheme()` を読み、`themeOf` の配色を返すフック
- `src/lib/ui/app-theme-provider.tsx`：expo-router の `ThemeProvider` に `navigationThemeOf` の値を渡すだけ
- `src/lib/ui/app-text.tsx`・`src/lib/ui/app-card.tsx`・`src/lib/ui/app-button.tsx`・`src/lib/ui/app-icon.tsx`・`src/lib/ui/app-notice.tsx`：3.3 の部品。表示と操作の受け付けだけ
- `src/lib/ui/app-tabs.tsx`：タブ（`NativeTabs` と `NativeTabs.Trigger`）。タブの名前・ラベル・アイコンの名前は props で受け取って並べるだけ（ラベルなどの文字は `src/app/_layout.tsx` が渡す。`src/lib/ui/` に文言を置かないため）。色は配色から
- `src/lib/ui/app-stack.tsx`：タブの中の Stack。受け取った画面の名前と見出し（`src/app/` の各グループの `_layout.tsx` が渡す）で `Stack.Screen` を並べるだけ

#### 初めて開いたときに画面を作る部品（`src/lib/mount-on-first-focus.tsx`・`src/lib/use-refocus.ts`。新規）
- `src/lib/use-refocus.ts`：3.1 の `useRefocus`。`RefocusContext` の回数が増えたとき（タブに戻ったとき）に処理を呼ぶ
- 3.1 の `MountOnFirstFocus`（タブに戻った回数を `RefocusContext` で子に渡す）。どの機能にも属さない画面の移動の基盤なので `src/lib/` に置く（見た目ではないので `src/lib/ui/` には置かない）

#### 起動時の DB の準備（`src/lib/migration-gate.tsx`）
- 失敗の表示に `useAppTheme()` の `background`・`text` を使う（文言・ログは変えない）

#### 画面ルート（`src/app/`）
ルートのファイルは今と同じく部品を描画するだけ。各画面のルートファイル（`index.tsx`・`sleep/[date].tsx`・`chart.tsx`・`alarm.tsx`）は、features の画面の部品を `MountOnFirstFocus` で包んで描画する。
- `src/app/_layout.tsx`：`MigrationGate`・同期・アプリを開いた理由の部品の中に `AppThemeProvider` と `AppTabs` を置き、3.1 のタブの名前・ラベル・アイコンの名前を渡す（今の `<Stack />` を置き換える）。値を渡して描画するだけで、処理は書かない
- `src/app/(record)/_layout.tsx`（新規）：`AppStack`（`index`「睡眠の記録」・`sleep/[date]`「睡眠の詳細」）と `unstable_settings = { anchor: 'index' }`
- `src/app/(record)/index.tsx`・`src/app/(record)/sleep/[date].tsx`：今の `index.tsx`・`sleep/[date].tsx` を移し、画面の部品を `MountOnFirstFocus` で包む
- `src/app/(chart)/_layout.tsx`（新規）：`AppStack`（`chart`「睡眠の推移」）。`src/app/(chart)/chart.tsx`：今の `chart.tsx` を移す
- `src/app/(alarm)/_layout.tsx`（新規）：`AppStack`（`alarm`「アラーム」）。`src/app/(alarm)/alarm.tsx`：今の `alarm.tsx` を移す

#### 睡眠記録（`src/features/sleep-record/`）
- `src/features/sleep-record/sleep-record-list-screen.tsx`：3.4 の一覧の見た目。「週・月の推移」ボタンを消す
- `src/features/sleep-record/sleep-record-access-guide.tsx`：案内のカード・ボタンの見た目
- `src/features/sleep-record/sleep-record-detail-screen.tsx`：3.4 の詳細の見た目
- `src/features/sleep-record/sleep-record-stage-color.ts`（新規）：ステージの名前から配色の役割（`stageDeep` など）を引く対応表。横棒と内訳の行の色の丸が使う
- `src/features/sleep-record/sleep-record-stage-bar.tsx`（新規）：ステージ内訳の色の横棒。`{ stage, minutes }` の配列を受け取り、分を `flex` にして並べるだけ
- `src/features/sleep-record/sleep-record-chart-screen.tsx`：3.4 の推移の見た目。`useAppTheme()` の `chartBar`・`chartBand` を描画の部品に渡し、目盛り・日付の文字は `textMuted`
- `src/features/sleep-record/sleep-record-chart-canvas.tsx`：棒・帯の色を props（`barColor`・`bandColor`）で受け取る（今の固定の色を消す）
- `src/features/sleep-record/use-sleep-record-detail.ts`・`src/features/sleep-record/use-sleep-record-list.ts`：3.5 のとおり。3.1 の「タブに戻ったとき」の描き直し
- `src/features/sleep-record/use-sleep-record-chart.ts`：3.1 の「タブに戻ったとき」の描き直し（`'use no memo'` は今もある）

#### スマートアラーム（`src/features/smart-alarm/`）
- `src/features/smart-alarm/smart-alarm-format.service.ts`：3.5 の分けた値の関数
- `src/features/smart-alarm/use-smart-alarm.ts`・`src/features/smart-alarm/use-smart-alarm-entry.ts`：3.5 のとおり。3.1 の「タブに戻ったとき」の読み直し
  - （impl レビューで追記）「戻ったとき」は、`MountOnFirstFocus` がフォーカスを失って戻った回数で決めるので、タブの切り替えだけでなく、同じタブの Stack で詳細から一覧へ戻ったときも含む（一覧の入口は、詳細から戻るたびに設定中のアラームを読み直す。害はない）
- `src/features/smart-alarm/smart-alarm-screen.tsx`・`src/features/smart-alarm/smart-alarm-entry.tsx`・`src/features/smart-alarm/smart-alarm-time-input.tsx`：3.4 のアラームの見た目

#### テスト
- `tests/integration/helpers/load-app.ts`：`warmUpApp` が読み込むルートのパスを新しい置き場所にする
- `tests/setup/native-render-mocks.js`（既存。描画をネイティブで行うライブラリの差し替え）：`expo-symbols` が Jest で描けるか手順1で確かめ、描けなければ何も描かない部品に差し替える（testing.md の「OS の部品を出すライブラリ」と同じ扱い。描く絵は実機で確かめる）。ネイティブのタブは Jest で描けることを確かめ済み（3.1）なので差し替えない

#### E2E（`tests/e2e/`）
- `tests/e2e/chart-flow.yaml`：「週・月の推移」を押す代わりに、タブの「推移」を押す
- `tests/e2e/alarm-flow.yaml`・`tests/e2e/alarm-ring.yaml`：入口を押す `tapOn: 'アラーム.*'` が、タブの「アラーム」にも当たりうる。入口に `testID`（`smart-alarm-entry`）を付け、`id` で押す。設定中のアラームの文字を確かめる `assertVisible: 'アラーム.* ${output.time}'`（`alarm-flow.yaml`）・`'次のアラーム .*（スヌーズ）'`（`alarm-ring.yaml`）は、読み上げの文字を1つの要素にまとめる（3.4）ので今の文字のまま当たる見込み。当たらなければ `id` で探して文字を確かめる形に直す
- `tests/e2e/subflows/clear-alarm.yaml`：入口を待つ `extendedWaitUntil visible: 'アラーム.*'` と押す `tapOn: 'アラーム.*'` が、タブのラベル・ヘッダーの「アラーム」に当たりうる（入口が読み込まれる前に満たされる）。`id: smart-alarm-entry` で待って押す形に直す
- アラームの画面から一覧へ戻る `back`（`alarm-flow.yaml`・`subflows/clear-alarm.yaml`）：タブでは、アラームの画面は「アラーム」タブの最初の画面になり、Android の戻るボタンの動き（記録タブに戻るか、アプリが閉じるか）はドキュメントで確かめられない。E2E はタブの「記録」を押す形（`tapOn: 記録`）に直し、戻るボタンの動きは 3.9 の実機で確かめる
- `tests/e2e/seed/README.md`：E4 の説明「一覧から『週・月の推移』を開き」を「タブの『推移』を開き」に直す
- 新しいフローは足さない（見た目の確かめは 3.9 の実機の確認で目で見る）

### 3.7 ログ
- 新しいログはない（見た目と移動だけで、失敗する処理を足さないため）

### 3.8 自分で決めたこと（2026-11-30 人間が了承）
- 共通の見た目の部品を `src/lib/ui/` に置く。architecture.md は「複数機能で共有したい処理は、安易に共通化せず、まず各機能に置く」とするが、配色と部品は全画面でそろえることが目的なので、どの機能にも属さない基盤として `src/lib/` に置く。architecture.md の `src/lib/` の説明に「見た目の基盤（配色・共通の部品）」を足した（chore で main へ反映）
- タブとタブの中の Stack の宣言（`app-tabs.tsx`・`app-stack.tsx`）も `src/lib/ui/` に置き、`src/app/` は描画するだけにする
- 3.2 の配色の値・3.3 の文字の大きさ・3.1 のアイコンの名前（実機で見て変えてよい）
- 詳細のヘッダーは固定の「睡眠の詳細」にし、日付は画面の中に出す（ヘッダーに日付を出すと、画面ごとに見出しを作る処理が要るため）
- ヘッダーの大きな見出し（iOS の large title）は使わない（タブの切り替えで見出しの高さが変わらないように。実機で見て変えてよい）
- （実機の確認で追加、2026-11-30）ヘッダーは透けない形（`headerTransparent: false`、背景は `surface`）にする。iOS 26 では指定がないと Liquid Glass の透けたヘッダーになり、画面の中身がヘッダーの下から始まる。一覧の上の入口のカードと見出しが電波の表示に重なった（Expo Go・iPhone で人間が確認）。expo-router の Stack は、背景の指定がないときだけ透けたヘッダーにする（`useHeaderConfigProps` の `usesSystemBackground`）ため、明示して止める。ヘッダーの見た目はネイティブの値なので Jest では確かめず、実機で確かめる（3.9）
- 推移の画面で選んだ期間は、タブを行き来しても残す（ネイティブのタブの既定の動き）
- （2ラウンド目で追加、2026-11-30 人間が了承）アラームの画面で選んだ就寝予定・起きたい時刻も、タブを行き来しても残す（今は画面を開き直すと既定に戻る）。過ぎた就寝予定は 03 の規則で今に戻る
- （2ラウンド目で追加）タブのラベル・ヘッダーの見出しの文字は `src/app/` のレイアウトから `src/lib/ui/` の部品へ渡し、`src/lib/ui/` に文言を置かない
- （impl レビューで追記）`MountOnFirstFocus`（`src/lib/mount-on-first-focus.tsx`）は「初めて開いたときに子を作る」と「戻った回数を `RefocusContext` で子に渡す」の2つを持つ。どちらも同じ `useIsFocused` の状態の移り変わり（初めて開いた・離れた・戻った）から決まり、分けると同じ状態を2か所で数えることになるため、1つの部品の担当を「画面のフォーカスの移り変わりを子に伝える」とまとめて1ファイルに置く（architecture.md の1ファイル1責務との関係を確認したうえでの判断）
- （impl レビューで追記）アラームの画面の就寝予定・起きたい時刻の行の右の時刻（`bedtime.time`・`wake.time`）は、01 の `formatTime`（sleep-record の整形サービス。他機能のサービス層なので参照してよい）をフックで呼んで作る。読み上げの文字（`formatBedtimeLabel` など）と同じ関数で時刻を作るので、ずれない

### 3.9 実機で確かめること（ドキュメントにない・Jest で確かめられない）
- Expo Go（`npm run preview:go`）でネイティブのタブが出ること（ドキュメントに Expo Go の対応の記載がない。出なければ人間に報告して、JS の `Tabs` にするか相談する）
- iOS 26 の Liquid Glass のタブバー、選んだタブの色、ラベル・アイコン（SF Symbols と Material Symbols の名前が存在すること）
- ライト・ダークを端末の設定で切り替えたとき、全画面・ヘッダー・タブ・グラフ・時刻ピッカーの色が切り替わること。白い背景が一瞬出ないこと
- OS の文字サイズを大きくしたとき、カードの中の文字が切れないこと
- ステージの横棒・候補のカード・平均のカードの並び（狭い画面・月表示）
- グラフの日を押すと記録タブの詳細が開き、戻ると一覧に戻ること
- ヘッダーの見出しが日本語（「睡眠の記録」「睡眠の詳細」「睡眠の推移」「アラーム」）で出ること
- Android の戻るボタンを、アラーム・推移のタブの最初の画面で押したときの動き（記録タブに戻るか、アプリが閉じるか）。記録タブの詳細で押すと一覧に戻ること
- ステージの横棒の区間の長さが分の比になっていること
- E2E の `alarm-flow.yaml` が候補の時刻を `copyTextFrom: '.*4サイクル（.*後）'` で写し取る経路：候補を時刻と説明に分けた押せるカードにしたので、写し取れる文字が変わりうる（読み上げの文字の1要素なら今のまま）。最初の E2E の実行で確かめ、変わっていれば `id` で探す形に直す（`seed/README.md` の確認リストに載せた）
- 見えていないタブの画面（作られたまま残る）の文字に、E2E の `assertVisible`・`tapOn` が当たらないこと（Android の読み上げの木に出るか）。当たるなら `id` で探す形に直す

## 4. テスト影響範囲
- URL は変わらないので、`renderRouter` の `initialUrl` と移動先の確かめ（`getPathname`）は変えない。`warmUpApp` の読み込むパスだけ直す
- `tests/integration/features/sleep-record/sleep-record-list-screen.test.tsx`：「週・月の推移」ボタンのテスト（02 の I6-10、T043 など）を消す。ボタンを数える T151 から「週・月の推移」を除く記述を消す。「アラームの入口が『週・月の推移』より上」を「アラームの入口が案内より上」に直す
- `tests/integration/features/sleep-record/sleep-record-chart-screen.test.tsx`：一覧の「週・月の推移」を押して `/chart` へ移るテスト（I6-1）を、`/chart` を開く（またはタブの移動の `router.navigate('/chart')`）に直す。平均を `getByText('平均 …')` で探すところは、読み上げの文字（`getByLabelText`）で探すように直す
- `tests/integration/features/sleep-record/sleep-record-detail-screen.test.tsx`：内訳の行は文言が同じなので変わらない見込み。`breakdown` の型が変わるのはフックの中だけ
- `tests/integration/features/smart-alarm/smart-alarm-screen.test.tsx`・`smart-alarm-entry.test.tsx`・`use-smart-alarm-handoff.test.tsx`：候補・入口はボタンの名前（読み上げの文字）で探しているので変わらない見込み。「次のアラーム …」を `getByText` で探すところは `getByLabelText` に直す
- `tests/unit/features/smart-alarm/smart-alarm-format.service.test.ts`：分けた値の関数が増える（既存の項目は変わらない）
- 操作中（`busy`）に候補・解除が押せないことを確かめる 03 の既存のテスト（`toBeDisabled`）：`AppCard`・`AppButton` は `disabled` を `Pressable` と読み上げの状態に渡す（I14-7）ので、そのまま通る見込み
- E2E：3.6 の `chart-flow.yaml`・`alarm-flow.yaml`（入口を押すところと `assertVisible: 'アラーム.* ${output.time}'`）・`alarm-ring.yaml`（入口を押すところと `assertVisible: '次のアラーム .*（スヌーズ）'`）・`subflows/clear-alarm.yaml`（入口を待って押すところと `back`）・`alarm-flow.yaml` の `back`・`seed/README.md`
- 01〜03 の中間テスト：ヘッダーの見出しの文字（今の `index` など）を確かめているテストはない（2026-11-30 に確認）
- タブの画面が残ることの影響：`renderRouter` の中では、一度開いたタブの画面は隠れても描かれたまま残り、`getByText`・`getByRole` に当たる（2026-11-30 に Jest で確かめた。隠れた画面の文字も `includeHiddenElements` なしで当たる）。まだ開いていないタブは `MountOnFirstFocus` で作らないので当たらない。そのため、複数のタブを開く既存のテスト（一覧の入口からアラームの画面へ移って戻るもの、グラフから詳細へ移るもの（02 の T030）など）で、同じ文字・同じ名前のボタンが2つ以上になったら、画面ごとの `testID`（`sleep-record-list`・`sleep-record-chart-scroll` など既存のもの。なければ画面の部品の外枠に足す）を `within` で囲んで探すように直す。どのテストが当たるかは、手順3でルートを移したあとに全テストを走らせて洗い出す
- ルーターを通さずに画面の部品を描く既存の中間テスト（`sleep-record-list-screen.test.tsx`・`sleep-record-detail-screen.test.tsx`・`sleep-record-chart-screen.test.tsx`・`smart-alarm-screen.test.tsx` の DB の読み取りの失敗を起こすもの）：画面ができたときの読み込みを残すので、そのまま通る見込み。ルーターの外では `useRefocus` は何も呼ばない（3.1。`useFocusEffect` を直接使うと例外になるので使わない）
- `/alarm` から `router.back()` で `/` に戻る既存のテスト（`smart-alarm-entry.test.tsx` の T153、`smart-alarm-screen.test.tsx`、`use-smart-alarm-handoff.test.tsx`）：タブの履歴で `/` に戻ることを確かめたので、そのまま通る見込み
- 「画面を閉じて開き直すと新しい値になる」前提の既存のテスト（`smart-alarm-screen.test.tsx` の T119）：タブでは画面を作り直さないが、戻ったときに読み直す（3.1）ので、期待はそのまま通る見込み。テストの名前と説明を「タブに戻る」に直す。通らなければ、作業を止めて 3.1 の読み直しの対象を見直す
- `tests/integration/lib/migration-gate.test.tsx`：失敗の表示の文言は変えないので変わらない見込み

## 5. 新規テストケース

### 単体（`tests/unit/`）
- U12 配色（`src/lib/ui/app-theme.ts`）
  - U12-1 `themeOf`：`'dark'` はダーク、`'light'`・`null`・`undefined`（不明。導入済みの React Native の型は `'light' | 'dark'` で、`'unspecified'` は来ない）はライトの配色
  - U12-2 文字の見やすさ：ライト・ダークとも、3.2 の文字に使う組み合わせのコントラスト比が 4.5 以上（WCAG の相対輝度の式で計算する）
  - U12-3 `navigationThemeOf`：`primary`・`background`・`card`・`text`・`border`・`notification` に配色の値が入り、`dark` がダークの配色のときだけ `true`。フォントなど他の値は expo-router の `DefaultTheme`・`DarkTheme` のまま
- U13 分けた文言（`smart-alarm-format.service.ts`）
  - U13-1 `formatCandidateParts`：今から寝る（「4サイクル・6時間14分後」）、起床時刻を指定のサイクル（「後」なし）、希望の時刻（「希望の時刻・8時間30分」）。境界：時間がちょうど◯時間（分が 0。01 の `formatMinutes` の書き方のまま）、1時間未満、時刻が 0:00・9:05（時は0埋めなし・分は2桁）。期待する `time`・`detail` の文字と完全に一致する。今の `formatCandidate` の文字は変わらない（既存のテストのまま）
  - U13-2 `formatNextAlarmParts`：設定なしは `null`。今日の時刻（`note` なし）、明日の時刻（日付）、スヌーズ（「（スヌーズ）」）、明日のスヌーズ（日付と「（スヌーズ）」）。日付の境目：今 23:59 でアラーム 0:00 は明日なので日付付き、今 0:00 でアラーム 23:59 は今日なので日付なし
  - U13-3 `formatEntryParts`：読み込み中・読み取りの失敗は `value: null`、未設定は「未設定」、今日・明日・スヌーズ・明日のスヌーズの値。日付の境目（U13-2 と同じ：今 23:59・アラーム 0:00 は日付付き、今 0:00・アラーム 23:59 は日付なし）。`caption` はいつも「アラーム」

### 中間（`tests/integration/`）
- I12 タブと移動（`renderRouter` で実際の `src/app/` を読み込む。新規 `tests/integration/app/app-tabs.test.tsx`）
  - I12-1 `/` を開くと一覧、`router.navigate('/chart')` でグラフ、`router.navigate('/alarm')` でアラームの画面が出る（URL と画面の文言）。`/` に戻ると一覧が出る
  - I12-2 グラフの睡眠のある日のボタンを押すと `/sleep/<帰属日>` の詳細が出て、戻ると（`router.back()`）一覧（`/`）が出る
  - I12-3 `/sleep/<帰属日>` から開いて戻ると一覧が出る（記録の Stack の最初の画面が一覧）
  - （I12-1〜I12-4 は、ルートを移す前の今の作りでも通りうる。テストリストを作るときに、どの期待で Red になるか（タブのグループの `_layout.tsx` がないと `/chart` の Stack がない、など）を書き、Red にならないものは「移したあとも動きが変わらないことを守るテスト」と明記する）
  - I12-4 一覧のアラームの入口を押すと `/alarm` に移り、もう一度 `/` から押しても戻る回数が増えない（`router.back()` 1回で一覧）
  - I12-5 タブを行き来しても、グラフで選んだ期間（月・前の月）と、アラームの画面で選んだ就寝予定・起きたい時刻が残る（グラフ → 一覧 → グラフで見出しが同じ）
  - I12-6 アラームのタブを離れて時計を進め（`jest.setSystemTime`）、アラームのタブに戻ると、今から寝るの候補の時刻が新しい今から計算したものになり、就寝予定の既定も新しい今になる
  - I12-7 アラームのタブを離れている間に設定中のアラームが変わり（アラームのライブラリの偽物に予約を足す）、戻ると新しい時刻が出る。「記録」タブに戻ると、一覧の入口も新しい時刻になる。最初に開いたときの読み込みは、設定中のアラームも使う値も1回だけ（画面ができたときと `useFocusEffect` で2回読まない）
  - I12-8 グラフのタブを離れている間に日付が変わり、戻ると新しい今日で描き直す（見出しは選んでいた期間のまま。新しい今日で変わるのは、後ろへ移れる範囲（「次の週」が押せるか）と未来の日の判定）
  - I12-9 一覧を開いて年をまたぐまで時計を進め（12月31日 → 1月1日）、記録タブに戻ると、行の日付が年付きの書き方に変わる
  - I12-10 タブに戻ったときの設定中のアラームの読み直しが失敗すると（アラームのライブラリの偽物が失敗する）、アラームの画面は読み取りの失敗の文言と「再試行」を出し、前の時刻を出さない。一覧の入口は「アラーム」だけになる
  - I12-11 就寝予定を選んでからタブを離れ、その時刻を過ぎてから戻ると、就寝予定が今に戻り、起床時刻を指定の候補が今から計算したものになる（03 の規則。きっかけがタブに戻ったとき）
  - I12-12 タブに戻ったときの使う値の読み直しが失敗すると（テスト用DBを閉じる）、標準値と「睡眠の記録を読み込めなかったため、標準値を使っています」に切り替わり、前の値（本人の実績）を出さない
  - I12-13 `/` で起動して時計を進め、初めてアラームのタブに移ると、移ったときの今から計算した候補が出る（起動時の今ではない）。設定中のアラームと使う値は、移ったときに1回だけ読む（起動時には読まない。アラームのライブラリの偽物の呼ばれた回数）
  - I12-14 詳細の URL から開いて時計を日付が変わるまで進め、戻ると、一覧の行の日付が戻ったときの今日を基準にした書き方になる（一覧は戻ったときに初めて作られる）
  - I12-15 詳細を開いて年をまたぐまで時計を進め、記録タブに戻ると、日付の見出しが年付きの書き方に変わる
- I15 初めて開いたときに画面を作る部品（新規 `tests/integration/lib/mount-on-first-focus.test.tsx`。`renderRouter` で2つのタブのルートを作って確かめる）
  - I15-1 まだ開いていないタブの子は描かれない（子の文字が出ず、子のフックも動かない）。初めてそのタブへ移ると描かれ、別のタブへ移っても子は残る（作り直さない：子の状態が残る）
- I13 見た目の配色（新規 `tests/integration/lib/ui/use-app-theme.test.tsx`）
  - I13-1 OS の設定がダークのとき `useAppTheme()` はダークの配色、ライトのときライトの配色を返す。受け取る値が変わると、新しい値から配色を選び直す（`useColorScheme` は OS から来る値なので差し替える。OS の設定が変わったときに描き直すきっかけは React Native の `useColorScheme` が持つので、実機で確かめる（3.9））
- I14 画面の値・共通の部品（I14-7 以外は既存のファイルに足す）
  - I14-1 詳細：日付の見出しが 01 の `formatDate` の文字で出る（時刻を固定し、今年の日付は年なし・去年の日付は年付き）。内訳の行が今の文言のまま出て、横棒の区間（区間ごとの `testID` `sleep-record-stage-segment-<ステージ>`）が内訳の順・内訳の行と同じ数だけ出る。境界：ステージが1つだけ（100%）のとき1区間だけ。割合の合計が 100 にならない丸め（例：3つが 33.3% ずつで合計 99%）でも3区間出る。1分未満のステージは内訳の行にも横棒にも出ない。区間の長さ（分の比の `flex`）はスタイルなので確かめず、実機で見る（3.9）。ステージがなければ横棒は出ず「ステージ情報なし」
  - I14-8 （impl レビューで追加）アラームの画面の結果の案内のカードの種類が、失敗のとき `error`、それ以外のとき `info` になる（3.4「アラーム」の一覧のとおり）。結果がないときはカードを出さない。種類はアイコン（読み上げの対象外）でしか見えないため、`AppNotice` に `testID` を渡せるようにし（渡したときだけ、種類を後ろに付けた `<testID>-error`・`<testID>-info` を付ける）、アラームの画面の結果のカードにだけ `smart-alarm-result` を渡して確かめる（一覧の案内のカードは対象外で、他のタブの画面が残っていても当たらない）。アラームの画面の設定中のアラームの読み取りの失敗と、使う値の読み取りの失敗は、今のまま案内のカードにしない（文字の色だけ。03 のまま）ので、数に入らない
  - I14-2 アラームの画面：候補のカードに時刻と説明が分けて出て、ボタンの名前（読み上げの文字）は今の「5:14 4サイクル（6時間14分後）」。設定中のアラームの時刻が出て、読み上げの文字は「次のアラーム …」。同じカードの「解除」は、役割 `button`・名前「解除」で取れて、押すと解除される（まとめた文字の要素に吸収されない）
  - I14-3 一覧の入口：時刻（または「未設定」）が分けて出て、ボタンの名前は今の「アラーム …」。`testID` が `smart-alarm-entry`
  - I14-4 推移の平均：3つのカードの読み上げの文字が「平均 …」「就寝 …」「起床 …」で、値が DB のデータどおり
  - I14-5 グラフの描画の部品（`SleepRecordChartCanvas`。差し替えないアプリの部品）が受け取る棒・帯の色の props が、配色の `chartBar`・`chartBand` になる（ダークの設定ではダークの値）。確かめ方は 02 の I6-11 と同じく、描画された要素から Fiber をたどって部品の props を読む（`sleep-record-chart-screen.test.tsx` の `propsOf`）。`victory-native`・Skia の差し替え（何も描かない）は変えない。描画の部品の中で色が `Bar`・`Rect` に渡ることは、Jest では描かないため実機で見る（3.9）
  - I14-6 一覧に「週・月の推移」ボタンが出ない（読み込み中・連携の案内あり・睡眠0件・行あり・一覧の読み取りの失敗のどれでも）
  - I14-7 共通の部品：ボタンと押せるカードは、押すと `onPress` が呼ばれ、役割が `button`。`disabled` のときは押しても `onPress` が呼ばれず、読み上げの状態が `disabled`

### E2E（`tests/e2e/`、Maestro。コンテナ内では実行しない。Android のみ）
- E4（直し）：タブの「推移」を押してグラフを開き、日を押すと詳細が出る
- E5・E6（直し）：入口を `id: smart-alarm-entry` で待って押す（`subflows/clear-alarm.yaml` を含む）。アラームの画面から一覧へは、タブの「記録」を押して戻る

### テストの対象外
- 色・角丸・余白・文字の大きさ・アイコンの絵：Jest では描いた見た目を確かめない（testing.md の「スタイルに依存しない」）。配色の値と見やすさは U12 で守り、見た目は 3.9 の実機の確認で目で見る
- タブのラベル・アイコン・タブを押す操作：ネイティブのタブはラベルを文字ではなくネイティブの値で渡すため、Jest では押せない。タブの移動は `router.navigate` で確かめ（I12）、タブを押す操作は E2E（E4）と実機で確かめる
- ヘッダーの見出しの文字：ネイティブの値で渡すため、実機で確かめる
- 認可：アカウントがなく、端末の中の本人のデータだけを扱うため、認可のテストはない

### テストのファイル
- U12：`tests/unit/lib/ui/app-theme.test.ts`
- U13：`tests/unit/features/smart-alarm/smart-alarm-format.service.test.ts`（既存に足す）
- I12：`tests/integration/app/app-tabs.test.tsx`
- I13：`tests/integration/lib/ui/use-app-theme.test.tsx`
- I15：`tests/integration/lib/mount-on-first-focus.test.tsx`
- I14-7：`tests/integration/lib/ui/app-button.test.tsx`（ボタン）・`tests/integration/lib/ui/app-card.test.tsx`（押せるカード）
- I14-8：03 の `smart-alarm-screen.test.tsx`（設定・解除）・`use-smart-alarm-handoff.test.tsx`（スヌーズ）。I14-1・I14-6：01 の `sleep-record-detail-screen.test.tsx`・`sleep-record-list-screen.test.tsx`、I14-2・I14-3：03 の `smart-alarm-screen.test.tsx`・`smart-alarm-entry.test.tsx`、I14-4・I14-5：02 の `sleep-record-chart-screen.test.tsx`（既存に足す）
- E4〜E6：`tests/e2e/chart-flow.yaml`・`alarm-flow.yaml`・`alarm-ring.yaml`・`subflows/clear-alarm.yaml`・`seed/README.md`（既存を直す）

## 6. 実装順
1. 設定：`npx expo install expo-symbols`。Jest で `SymbolView` が描けるか確かめ、描けなければ `tests/setup/` で差し替える（`NativeTabs` は描けると確かめ済みで差し替えない。もし描けなくなっていたら、作業を止めて人間に報告する）。全テストが通ったままであることを確かめる
2. 配色：U12 → `src/lib/ui/app-theme.ts`、I13 → `use-app-theme.ts`。続けて `src/lib/migration-gate.tsx` の失敗の表示を配色にする（既存の `migration-gate.test.tsx` が通ったままであることを確かめる）
3. ルートの置き場所とタブ：I12-1〜I12-5 → `src/lib/ui/app-tabs.tsx`・`app-stack.tsx`・`app-theme-provider.tsx`、`src/app/` の移動と各グループの `_layout.tsx`、`src/app/_layout.tsx`、`tests/integration/helpers/load-app.ts` の `warmUpApp`。I14-6 → 一覧の「週・月の推移」と `use-sleep-record-list.ts` の `openChart` を消し、既存のテストを 4 のとおり直す
3a. タブに戻ったとき：I15-1・I12-13・I12-14 を書いて Red を確かめる → `src/lib/mount-on-first-focus.tsx` を作り、`src/app/` の各画面のルートファイルで包む（I15-1 が Green）→ I12-6・I12-7・I12-10・I12-11・I12-12・I12-13 → `src/features/smart-alarm/use-smart-alarm.ts`・`use-smart-alarm-entry.ts` → I12-8 → `src/features/sleep-record/use-sleep-record-chart.ts` → I12-9・I12-14 → `use-sleep-record-list.ts`（`'use no memo'` を足す）
4. 共通の部品：I14-7 → `src/lib/ui/app-button.tsx`・`app-card.tsx`（操作のある部品だけ先に作る。`app-text.tsx`・`app-icon.tsx`・`app-notice.tsx` は、手順6で使う画面のテスト（I14-1〜I14-3）が Red になってから、その画面の手順の中で作る）
5. 分けた文言：U13 → `smart-alarm-format.service.ts`
6. 画面の見た目：記録（I14-3 → `smart-alarm-entry.tsx`・`use-smart-alarm-entry.ts` の `parts`、`sleep-record-list-screen.tsx`・`sleep-record-access-guide.tsx`）→ 詳細（I14-1・I12-15 → `use-sleep-record-detail.ts` の `dateLabel`・`breakdown`・戻ったときの描き直し、`sleep-record-stage-bar.tsx`・`sleep-record-detail-screen.tsx`）→ 推移（I14-4・I14-5 → `sleep-record-chart-screen.tsx`・`sleep-record-chart-canvas.tsx`）→ アラーム（I14-2 → `use-smart-alarm.ts` の `time`・`detail`・`nextParts`、`smart-alarm-screen.tsx`・`smart-alarm-time-input.tsx`）。画面ごとに既存のテストが通ったままであることを確かめる
7. E2E：4 のとおりフローを直す（実行はエミュレータのある環境で行う）
8. Expo Go（`npm run preview:go`）で人間が iPhone のライト・ダークの両方で見る（3.9）

## 7. コミット前テスト実行
- `npm test`（単体・中間）
- `npm run lint`
- `npx tsc --noEmit`
- `npx drizzle-kit generate` を実行して、`drizzle/` に差分が出ないこと（DB は変えない）
- `npx expo export --platform android` と `--platform ios` で本体の JS をまとめられること
- E2E（`maestro test --include-tags=android tests/e2e`）は、エミュレータのある環境で、マージ前に実行できる環境があれば実行する。実行できなかった場合は PR 本文にその旨を書く

## 8. スコープ外
- アプリのアイコン・起動画面（スプラッシュ）の見た目
- 独自の書体
- アニメーション（画面の切り替えの既定の動き以外）
- 配色をアプリの中で選ぶ設定（OS の設定に従うだけ）
- タブの数を増やす・設定画面を作る
- グラフの絵の描き方の変更（色以外。棒・帯の形・目盛りの位置は 02 のまま）
- 読み上げの文字・案内やボタンの文言・出す条件の変更（01〜03 の設計書のまま。例外は 3.1 の「タブに戻ったとき」：就寝予定・起きたい時刻がタブを行き来しても残ること、戻ったときに読み直すこと）。見た目のために足すもの（タブのラベル「記録」「推移」「アラーム」、ヘッダーの見出し、詳細の日付の見出しと「昼寝」の見出し、平均のカードの小さな名前「平均睡眠」「就寝」「起床」（読み上げは今の「平均 …」のまま）、候補の説明の分けた文字「4サイクル・6時間14分後」、「次のアラーム」「アラーム」の小さな名前、就寝予定・起きたい時刻の行の名前「就寝予定」「起きたい時刻」）は 3.4・3.5 のとおり足す
- iOS の E2E（01〜03 と同じく、iOS を確かめられる環境が決まるまで）
- iPad・横向き

## テストリスト
<!-- tdd スキル手順1で記入する。1項目に「種別（単体/中間/E2E）・前提・操作・期待結果・対応する新規テストケース」 -->
- 並びは「6. 実装順」の手順どおり。項目の ID は `T` ＋ 3桁の番号（この設計書の中での番号。手順ごとに区切りを空けたので通し番号ではなく、レビューで足した項目は空いている番号を使う）。「対応」は 5 の新規テストケースの番号
- 今の1本の文字の関数（`formatCandidate`・`formatNextAlarm`・`formatEntry`）は変えないので、03 の既存の単体テストがそのまま守る（新しい項目は足さない）
- 共通の前提
  - TZ は `Asia/Tokyo`（01 の `globalSetup` で固定）。日付は `YYYY-MM-DD`、時刻は JST で書く
  - 単体は今を引数で渡す。中間は `jest.setSystemTime` で固定する（`beforeEach` で毎回入れ直す）。「時計を進める」は、テストの途中で `jest.setSystemTime` をその時刻に入れ直すこと
  - 中間は 01〜03 の補助（`load-app.ts` の `loadApp`・`cleanupApp`・`warmUpApp`、テスト用DB、`seed-s.ts` のシード S・C・E、`alarm-mocks.ts` の偽物と `seedAlarm`、`time-picker.ts` の `pickTime`、`capture-logs.ts`）を使い、画面は `renderRouter` で実際の `src/app/` を読み込む。差し替えるのは 01〜03 の境界（ヘルスケア・アラーム・`expo-crypto`・時刻ピッカー・`victory-native`・Skia）と、OS から来る値（`useColorScheme`・`Platform.OS`・`AppState`）、手順1で決める `expo-symbols` だけ
  - タブの移動は `router.navigate('/')`・`router.navigate('/chart')`・`router.navigate('/alarm')`（`act` の中）で行う（ネイティブのタブは Jest で押せないため。3.1）。「タブを離れる」は別のタブへ `router.navigate` すること、「戻る」はそのタブへもう一度 `router.navigate` すること
  - 分けて出す文言（候補・設定中のアラーム・入口・平均）は、手順6で2つの文字に分かれる。そのため、それらを1本の文字で確かめる項目（特に「出ない」の確かめ）は、`getByText` ではなく読み上げの文字（ボタンは `getByRole('button', { name })`、それ以外は `getByLabelText`）で探す。手順6のあとも同じ探し方で通る
  - 一度開いたタブの画面は隠れても描かれたまま残り、文字の検索に当たる（3.1・4）。複数のタブを開く項目では、画面ごとの `testID`（一覧 `sleep-record-list`、グラフ `sleep-record-chart-scroll`、アラームの画面 `smart-alarm-screen`、詳細 `sleep-record-detail`。ないものは手順3・6で画面の部品の外枠に足す）を `within` で囲んで探す
  - アラームの「今」の既定は `2026-11-28T23:34:00+09:00`（土）、標準値（DB に睡眠がない）。そのときの候補は 03 のテストリストの共通の前提のとおり（今から寝る `5:48` 4サイクル（6時間14分後）・`7:18` 5サイクル（7時間44分後）・`8:48` 6サイクル（9時間14分後）、起床時刻を指定 `4:18` 3サイクル（4時間44分）・`5:48` 4サイクル（6時間14分）・`7:00` 希望の時刻（7時間26分））
  - 睡眠記録・グラフの「今」の既定は `2026-11-25T12:00:00+09:00`（水）（01・02 と同じ）。シード S の 11/25 の主睡眠のステージは 深い 90分・浅い 280分・REM 62分・覚醒 20分（合計 452分）で、内訳は「深い 1時間30分 20%」「浅い 4時間40分 62%」「REM 1時間2分 14%」「覚醒 20分 4%」
  - アプリを開いた理由（03 のスヌーズ）は、特に書かない限りなし（偽物の既定）。起動時に `getAlarmOccurrencesAsync` を呼ぶのは一覧の入口だけ
  - 「設定中のアラームの読み取り」はアラームのライブラリの偽物の `getAlarmOccurrencesAsync`（03 の `listOccurrences` が呼ぶ）。呼ばれた回数はその偽物の記録で数える
  - 標準値の使う値の文字は「入眠 14分（標準値。あと 14日分の記録で切り替わります）・1サイクル 90分（標準値。あと 14日分の記録で切り替わります）」、シード E の文字は「入眠 8分（あなたの記録）・1サイクル 90分（標準値。あと 1日分の記録で切り替わります）」（03 のテストリストのとおり）
  - 配色の値は 3.2 の表のとおり
  - 偽物の失敗・保留の設定とテスト用DBを閉じた状態は、そのテストの中だけに効かせる（`afterEach` で `cleanupApp`・偽物を既定に戻す `resetAlarmMocks`・テスト用DBの作り直しを行う。閉じた DB でも `cleanupApp` が通ること）
  - テスト専用の睡眠（T088〜T090）は、01 の詳細のテストの `seedSession`（DB に SQL で直接入れる。ステージの長さはミリ秒で渡すので 30秒も表せる）で入れる。起動時の同期で DB を書き換えないよう、01 の同じテストと同じく、ヘルスケアの偽物は同じ睡眠を返すか、同期で消えない作り（01 のステージなしの睡眠のテストと同じ前提）にする
  - DB への問い合わせの回数は、テスト用DBの `sqlite.prepare` を `jest.spyOn` で記録し、SQL に `sleep_sessions` を含むものを数える（DB は境界なので記録してよい。値は差し替えない）

### 手順1 設定
| ID | 前提 | 操作 | 期待結果 | 対応 |
| --- | --- | --- | --- | --- |
| T001 | （テストを書く項目ではなく、設定を足したあとの確認）`npx expo install expo-symbols`。Jest で `SymbolView` を1つ描く使い捨てのテストで、描けるか（例外が出ないか）を確かめ、描けなければ `tests/setup/native-render-mocks.js` に何も描かない部品の差し替えを足す | `npm test`、`npx tsc --noEmit`、`npx expo export --platform android` | 01〜03 の全件が成功のまま（件数も変わらない）。型チェックとまとめが通る。差し替えたかどうかと理由を、この行の後ろに追記する | 手順1 |
  - T001 の結果（2026-11-30）：`expo-symbols` ~58.0.5 を入れた。`SymbolView` は Jest で差し替えなしに描ける（ネイティブの要素 `ViewManagerAdapter_SymbolModule` として出る）ので、`tests/setup/` は変えない。全719件成功・Android のまとめ成功。型チェックは、画面確認モードの偽物（`tools/expo-go-preview/fake-health-connect.ts`）の main からある不具合で2件失敗していたため、chore（`chore/fix-preview-typecheck`）で直して main へ入れ、通るようになった

### 手順2 配色（単体）：`tests/unit/lib/ui/app-theme.test.ts`
| ID | 前提 | 操作 | 期待結果 | 対応 |
| --- | --- | --- | --- | --- |
| T010 | なし | `themeOf('dark')` | 3.2 の表のダークの列の16の値と完全に一致する | U12-1 |
| T011 | なし | `themeOf('light')`・`themeOf(null)`・`themeOf(undefined)` | どれも 3.2 の表のライトの列の16の値と完全に一致する | U12-1 |
| T012 | テストの中に WCAG の相対輝度とコントラスト比の計算（テスト用の補助関数）を置く | 補助関数で `#000000` と `#FFFFFF`、`#4F5BD5` と `#4F5BD5`、`#767676` と `#FFFFFF`、`#777777` と `#FFFFFF` を計算する | 21、1、4.54（小数2桁で）、4.48（小数2桁で）。中間の灰色で線形化の式の誤りも見つけ、4.5 の両側（4.54 は合格・4.48 は不合格）を確かめる | U12-2 |
| T013 | T012 の補助関数 | ライト・ダークそれぞれで、`text`・`textMuted`・`primary`・`danger` と `background`・`surface`、`text`・`textMuted`・`primary` と `surfaceMuted`、`onPrimary` と `primary` の12組を計算する | ライト・ダーク合わせて24組すべて 4.5 以上（失敗したら、どの配色のどの組かが分かる名前で落ちる。`it.each`） | U12-2 |
| T014 | なし | `navigationThemeOf(themeOf('light'), DefaultTheme)`（元にするナビゲーションの配色は引数で渡す。`app-theme.ts` を React に依存させないため。呼ぶのは `app-theme-provider.tsx`） | `dark` が `false`。`colors` は `primary` `#4F5BD5`・`background` `#F5F6FB`・`card` `#FFFFFF`・`text` `#1B1F3B`・`border` `#DDE1EE`・`notification` `#C62845`。`fonts` は expo-router の `DefaultTheme.fonts` と同じ | U12-3 |
| T015 | なし | `navigationThemeOf(themeOf('dark'), DarkTheme)` | `dark` が `true`。`colors` はダークの同じ6つの値。`fonts` は `DarkTheme.fonts` と同じ | U12-3 |

### 手順2 配色のフック（中間）：`tests/integration/lib/ui/use-app-theme.test.tsx`
| ID | 前提 | 操作 | 期待結果 | 対応 |
| --- | --- | --- | --- | --- |
| T016 | `react-native` の `useColorScheme` を差し替え、`'dark'` を返す | `renderHook(useAppTheme)` | 返す配色が `themeOf('dark')` と完全に一致する（`toEqual`） | I13-1 |
| T017 | 差し替えが `'light'` を返す | `renderHook(useAppTheme)` → 差し替えを `'dark'` に変えて `rerender` → `null` に変えて `rerender` | 返す配色が `themeOf('light')` → `themeOf('dark')` → `themeOf('light')` と完全に一致する（`toEqual`）。（OS の設定が変わったときに描き直すきっかけは React Native の `useColorScheme` に任せる。ここで確かめるのは、受け取った値から配色を選び直すこと） | I13-1 |
| T018 | （テストを書く項目ではなく、変更後の確認）`src/lib/migration-gate.tsx` の失敗の表示に `useAppTheme()` の `background`・`text` を使う（手順2で行う） | `npm test -- tests/integration/lib/migration-gate.test.tsx` | 既存の項目が全件成功のまま（文言・ログは変えない） | 4 |
  - T018 の結果（2026-11-30）：既存の3件が成功のまま

### 手順3 ルートの置き場所とタブ（中間）：`tests/integration/app/app-tabs.test.tsx`
| ID | 前提 | 操作 | 期待結果 | 対応 |
| --- | --- | --- | --- | --- |
| T020 | シード S、今は既定（11/25 12:00）、連携状態 `ready` | `/` で開く → `/chart` へ → `/alarm` へ → `/` へ | 順に、URL `/` で一覧の行「11月25日（水）」、`/chart` で見出し「11月23日（月）〜11月29日（日）」、`/alarm` で「アラームは設定されていません」、`/` で一覧の行「11月25日（水）」。（今の Stack でも通る。ルートを移したあとも URL と画面が変わらないことを守るテスト） | I12-1 |
| T021 | T020 と同じ | `/chart` で開く → 11/25 の日のボタン（読み上げの説明は 02 の `formatDayLabel` の文字）を押す → `router.back()` | 押すと URL `/sleep/2026-11-25` で詳細の「7時間12分」が出る。戻ると URL `/` で一覧の行が出る（グラフには戻らない）。（今の Stack ではグラフに戻るので Red） | I12-2 |
| T022 | T020 と同じ | `/sleep/2026-11-25` で開く → `router.back()` | 詳細が出たあと、戻ると URL `/` で一覧の行が出る。（今の作りでは詳細の下に一覧がなく戻れないので Red） | I12-3 |
| T023 | T020 と同じ、アラームなし | `/` で開く → 入口（`testID` `smart-alarm-entry`）を押す → `router.back()` → もう一度入口を押す → `router.back()` | 1回目・2回目とも押すと URL `/alarm`、戻ると URL `/`。2回目のあと `router.canGoBack()` が `false`（積み増さない）。（今の Stack でも通る。回帰を守るテスト） | I12-4 |
| T028 | T020 と同じ、アラームなし | `/` で開く → `router.navigate('/alarm')` を戻らずに2回続けて呼ぶ → `router.back()` | URL `/alarm` のあと、`router.back()` 1回で URL `/`（03 のスヌーズで開いたときの経路でも積み増さない）。（今の Stack でも通る。回帰を守るテスト） | I12-4 |
| T024 | シード C（10/30 の睡眠がある）、今は既定 | `/chart` で開く → 「月」→「前の月」→ `/` へ → `/chart` へ | 戻ったあとも見出しが「2026年10月」で、「月」が選択中（`accessibilityState.selected`）。（今の Stack では `/chart` を作り直して今週に戻るので Red） | I12-5 |
| T025 | アラームの今は既定、標準値 | `/alarm` で開く → 就寝予定を `23:50`・起きたい時刻を `6:30` に選ぶ（`pickTime`）→ `/` へ → `/alarm` へ | 戻ったあとも「就寝予定 23:50」「起きたい時刻 6:30」のボタンが出る。（今の Stack では作り直して既定に戻るので Red） | I12-5 |
| T027 | （テストを書く項目ではなく、ルートを移し既存のテストを 4 のとおり直したあとの確認） | `npm test` | 01〜03 の既存のテストが、4 に書いた直し（「週・月の推移」のテストを消す、`within` で囲む、テストの名前を「タブに戻る」に直す）だけで全件成功する。直したテストの一覧をこの行の後ろに追記する | 4 |
  - T027 の結果（2026-11-30）：ルートを移すと、ネイティブのタブが起動時に全部のタブの画面を作るため、既存のテストが多数落ちた。手順3a の T030（`MountOnFirstFocus`）を先に作って各画面のルートを包み、そのうえで確かめた。また `unstable_settings.initialRouteName` は SDK 58 で非推奨の警告が出る（03 の「警告が出ない」テストが落ちた）ので `anchor` にした。直した既存のテスト：`sleep-record-list-screen.test.tsx` の 02 の T025・T026・T027・T047（「週・月の推移」のテスト）を 04 の T026 に置き換え、3.1 の表どおりのボタンのテストから「週・月の推移」を除く処理を消し、03 の T090 を「アラームの入口が案内のボタンより上」に、「header なしで描画」から「週・月の推移」の確かめを消した。`sleep-record-chart-screen.test.tsx` の 02 の T028 を、`router.navigate('/chart')` で移る形に直した。03 の T119（開き直すと新しい値）は手順3a の読み直しまで落ちる（想定どおり）。それ以外の全件は成功

`tests/integration/features/sleep-record/sleep-record-list-screen.test.tsx`（既存に足す）
| ID | 前提 | 操作 | 期待結果 | 対応 |
| --- | --- | --- | --- | --- |
| T026 | 次の5つの状態（01 の既存のテストと同じ作り方）：連携状態の取得中（読み込み中）、連携の案内あり（iOS の `notDetermined`）、`ready` で睡眠0件、`ready` でシード S、一覧の読み取りの失敗（01 の I4-9 と同じくルーターを通さずに描画の前にテスト用DBを閉じる） | 一覧を描く | どの状態でも「週・月の推移」という名前のボタンも文字も出ない（`it.each`）。あわせて、その状態で出るはずのものが出ていること：読み込み中は「読み込み中」、連携の案内ありは「ヘルスケアと連携する」ボタン、睡眠0件は「睡眠データがありません。」で始まる案内、シード S は行「11月25日（水）」、読み取りの失敗は「睡眠データを読み込めませんでした」と「再試行」 | I14-6 |

### 手順3a タブに戻ったとき（中間）
`tests/integration/lib/mount-on-first-focus.test.tsx`
| ID | 前提 | 操作 | 期待結果 | 対応 |
| --- | --- | --- | --- | --- |
| T030 | `renderRouter` に、ネイティブのタブ（タブ A・B）と、それぞれの画面を `MountOnFirstFocus` で包んだテスト用のルートを渡す。B の子は作られた回数（最初の `useEffect` が動いた回数＝マウントの回数。描画の回数ではない）を数え、押すと数が増えるボタン（「B 0」の文字）を持つ | A で開く → B へ → B のボタンを押す → A へ → B へ | A で開いた直後は B の子の文字が出ず、作られた回数 0。B へ移ると「B 0」が出て作られた回数 1。押すと「B 1」。A へ移って B へ戻っても「B 1」のまま、作られた回数 1 のまま（作り直さない） | I15-1 |

`tests/integration/app/app-tabs.test.tsx`（手順3と同じファイルに足す）
| ID | 前提 | 操作 | 期待結果 | 対応 |
| --- | --- | --- | --- | --- |
| T031 | アラームの今は既定（11/28 23:34）、標準値、アラームなし | `/` で開く → 時計を `2026-11-29T00:04` に進める → `/alarm` へ | 今から寝るの候補が `6:18` 4サイクル（6時間14分後）・`7:48` 5サイクル（7時間44分後）・`9:18` 6サイクル（9時間14分後）、「就寝予定 0:04」（起動時の 23:34 の候補は出ない：`queryByRole('button', { name: '5:48 4サイクル（6時間14分後）' })` が `null`。分けた文字ではなく読み上げの文字で探す） | I12-13 |
| T032 | アラームの今は既定、DB は空。ヘルスケアの偽物は睡眠を返さない（空）、連携状態は `ready` | `/` で開く（「睡眠データがありません。」で始まる案内が出る＝起動時の同期が終わるまで待つ）→ シード E を DB に入れる → `/alarm` へ | 使う値の文字がシード E のもの（「入眠 8分（あなたの記録）…」）。起動時に読んでいれば標準値になるので、移ったときに読んだことが分かる | I12-13 |
| T033 | アラームの今は既定、アラームなし | `/` で開く（入口に「アラーム 未設定」が出るまで待つ）→ `getAlarmOccurrencesAsync` の呼ばれた回数を記録 → `/alarm` へ（「アラームは設定されていません」が出るまで待つ） | `/` の時点の回数がちょうど 1（入口の分だけ。アラームの画面は起動時に読まない）。`/alarm` へ移って増えた回数がちょうど 1（画面ができたときと最初のフォーカスで2回読まない） | I12-7・I12-13 |
| T042 | アラームの今は既定、標準値（DB は空）。ヘルスケアの偽物は睡眠を返さない（空）、連携状態は `ready`。問い合わせの回数を記録 | `/` で開く（「睡眠データがありません。」で始まる案内が出る＝起動時の同期が終わるまで待つ）→ `/chart` へ（見出しが出るまで待つ）→ 回数 a0 → `/alarm` へ → 回数 a1 → `/chart` へ → 回数 a2 → `/alarm` へ → 回数 a3。どの移動も `act` の中で行い、`act` が終わって（描き直しとフォーカスの処理が流れきって）から `flushPromises` を一度流して数える。使う値の読み込みは描画の中の同期の読み取り（03 の 3.3）なので、`act` が終われば終わっている。念のため a1・a3 は、回数が直前より増えるまで `waitFor` で待ってから、もう一度 `flushPromises` して数える | `a1 - a0`（最初に開いたときの使う値の読み込み）が 1 以上で、`a3 - a2`（戻ったときの1回の読み直し）と同じ（最初に2回読んでいれば2倍になる）。`a2 - a1` は 0（一度作ったグラフは、版番号が上がらない限り戻っても DB を読み直さない。使う値も読まない） | I12-7・I12-13 |
| T034 | アラームの今は既定、標準値 | `/alarm` で開く → `/` へ → 時計を `2026-11-29T00:04` に進める → `/alarm` へ | 戻ったあと、今から寝るの候補が `6:18`・`7:48`・`9:18`（T031 と同じ文字）、「就寝予定 0:04」、起床時刻を指定の候補が `4:48` 3サイクル（4時間44分）・`6:18` 4サイクル（6時間14分）・`7:00` 希望の時刻（6時間56分）。前の候補は出ない（`queryByRole('button', { name: '5:48 4サイクル（6時間14分後）' })` が `null`） | I12-6 |
| T035 | アラームの今は既定、アラームなし | `/alarm` で開く（「アラームは設定されていません」）→ `/chart` へ → 偽物に `2026-11-29T06:48` のアラームを足す（`seedAlarm`）→ `/alarm` へ | `/alarm` に戻ると読み上げの文字「次のアラーム 11月29日（日） 6:48」の要素が出る（`getByLabelText`。一覧は開いていないので、入口の読み直しではなく、アラームの画面の読み直しの結果） | I12-7 |
| T043 | アラームの今は既定、アラームなし | `/` で開く（入口「アラーム 未設定」）→ `/chart` へ → `seedAlarm` で `2026-11-29T06:48` を足す → `/` へ（`/alarm` は通らない） | 入口のボタンの名前が「アラーム 11月29日（日） 6:48」になる（記録タブに戻ったときの入口の読み直し） | I12-7 |
| T044 | アラームの今は既定、`2026-11-29T06:48` のアラームあり | `/` で開く（入口「アラーム 11月29日（日） 6:48」）→ `/chart` へ → `getAlarmOccurrencesAsync` を毎回失敗にする → `/` へ（`/alarm` は通らない） | 入口のボタンの名前が「アラーム」だけになり、前の時刻は出ない | I12-10 |
| T036 | アラームの今は既定、`2026-11-29T06:48` のアラームあり | `/alarm` で開く（読み上げの文字「次のアラーム 11月29日（日） 6:48」の要素が出る）→ `/chart` へ → `getAlarmOccurrencesAsync` を毎回失敗にする → `/alarm` へ | 「アラームの状態を読み込めませんでした」と「再試行」が出て、前の時刻は出ない（`queryByLabelText('次のアラーム 11月29日（日） 6:48')` が `null`。入口の失敗は T044） | I12-10 |
| T037 | アラームの今は既定、標準値 | `/alarm` で開く → 就寝予定を `23:50` に選ぶ → `/chart` へ → 時計を `2026-11-29T00:10` に進める → `/alarm` へ | 「就寝予定 0:10」（過ぎたので今に戻る）、起床時刻を指定の候補が `4:54` 3サイクル（4時間44分）・`6:24` 4サイクル（6時間14分）・`7:00` 希望の時刻（6時間50分） | I12-11 |
| T045 | アラームの今は既定（23:34）、標準値 | `/alarm` で開く → 就寝予定を `23:50` に選ぶ → `/chart` へ → 時計を `2026-11-28T23:45` に進める → `/alarm` へ | 「就寝予定 23:50」が残る（まだ過ぎていない）。今から寝るの候補は新しい今 23:45 から計算したもの（`5:59` 4サイクル（6時間14分後）・`7:29` 5サイクル（7時間44分後）・`8:59` 6サイクル（9時間14分後）） | I12-11 |
| T038 | 11/28 23:34 の時点でシード E | `/alarm` で開く（シード E の使う値）→ `/chart` へ → テスト用DBを閉じる → `/alarm` へ | 使う値が標準値の文字になり、「睡眠の記録を読み込めなかったため、標準値を使っています」が出る。シード E の文字は出ない。今から寝るの候補は標準値のもの（`5:48`・`7:18`・`8:48`） | I12-12 |
| T039 | シード C に帰属日 `2026-11-30` の主睡眠（就寝 11/29 23:00・420分）を足す（ネイティブの読み取りも同じ睡眠を返す）。今は `2026-11-29T12:00`（日） | `/chart` で開く → `/` へ → 時計を `2026-11-30T09:00`（月）に進める → `/chart` へ → 「次の週」を押す | 開いたときは見出し「11月23日（月）〜11月29日（日）」で「次の週」が押せない。戻ったあとは同じ見出しのまま「次の週」が押せる。押すと見出し「11月30日（月）〜12月6日（日）」で、日ごとのボタンの1つ目（11/30）は押せて、2つ目〜7つ目（12/1〜12/6、未来の日）は押せない（12/1〜12/6 は睡眠がないので描き直さなくても押せない。補助の確かめで、描き直しを見分けるのは「次の週」と 11/30 が押せること） | I12-8 |
| T040 | シード S、今は `2026-12-31T12:00` | `/` で開く（行「11月25日（水）」）→ `/chart` へ → 時計を `2027-01-01T09:00` に進める → `/` へ | 行の日付が「2026年11月25日（水）」に変わる | I12-9 |
| T041 | シード S、今は `2026-12-31T12:00` | `/sleep/2026-11-25` で開く → 時計を `2027-01-01T09:00` に進める → `router.back()` | URL `/` で、行の日付が「2026年11月25日（水）」（一覧は戻ったときに初めて作られ、その時の今日で書く） | I12-14 |
| T047 | アラームの今は既定、DB は空（T032 と同じく偽物は空、`ready`） | `/alarm` で開く（標準値の文字）→ `/chart` へ → シード E を DB に入れる → `/alarm` へ | 使う値の文字がシード E のものになる（戻ったときに読み直した結果が出る）。今から寝るの候補は入眠 8分から計算したもの（`5:42` 4サイクル（6時間8分後）・`7:12` 5サイクル（7時間38分後）・`8:42` 6サイクル（9時間8分後）） | I12-7 |
| T046 | （テストを書く項目ではなく、手順3a のあとの確認） | `npm test` | 01〜03 の既存のテスト（前面に戻ったときの処理、03 の T119、`use-smart-alarm-handoff`、ルーターを通さずに DB の読み取りの失敗を起こすもの）が全件成功する。直したテストの一覧をこの行の後ろに追記する | 4 |
  - T046 の結果（2026-11-30）：全777件成功。03 の T119（開き直すと新しい値）も、タブに戻ったときの読み直しで通った。テストの名前は「開き直す」のままにした（直すのは手順6の見た目のときにまとめる）。最初は各フックで `useFocusEffect` を使ったが、ルーターを通さずに画面の部品を描く既存の5件が「ナビゲーションが見つからない」例外で落ちたため、`RefocusContext` で戻った回数を渡す形にした（3.1 を直した）。T035・T036 で設定中のアラームを読み上げの文字で探すため、`smart-alarm-screen.tsx` の設定中のアラームの文字に `accessibilityLabel` だけを先に付けた（見た目は手順6）。一覧のフックの `'use no memo'` は、外しても T040 は通る（今の作りでは Compiler が今日を覚えない）が、予防として残す

### 手順4 共通の部品（中間）：`tests/integration/lib/ui/app-button.test.tsx`・`tests/integration/lib/ui/app-card.test.tsx`
| ID | 前提 | 操作 | 期待結果 | 対応 |
| --- | --- | --- | --- | --- |
| T050 | `AppButton`（文字「保存」、`onPress` は記録する関数）を描く | 押す | 役割 `button`・名前「保存」で取れて、`onPress` が1回呼ばれる。押せる（`toBeEnabled`） | I14-7 |
| T051 | `AppButton` に `disabled` | 押す | `onPress` が呼ばれない。`toBeDisabled` | I14-7 |
| T052 | 押せる `AppCard`（読み上げの文字「詳細を開く」、`onPress` は記録する関数） | 押す | 役割 `button`・名前「詳細を開く」で取れて、`onPress` が1回呼ばれる | I14-7 |
| T053 | 押せる `AppCard` に `disabled` | 押す | `onPress` が呼ばれない。`toBeDisabled` | I14-7 |

### 手順5 分けた文言（単体）：`tests/unit/features/smart-alarm/smart-alarm-format.service.test.ts`（既存に足す）
| ID | 前提 | 操作 | 期待結果 | 対応 |
| --- | --- | --- | --- | --- |
| T060 | 候補 `{ at: 2026-11-29T05:48, kind: 'cycle', cycles: 4, minutesFromBase: 374 }` | `formatCandidateParts(c, 'now')` | `{ time: '5:48', detail: '4サイクル・6時間14分後' }` | U13-1 |
| T061 | T060 の候補 | `formatCandidateParts(c, 'wake')` | `{ time: '5:48', detail: '4サイクル・6時間14分' }` | U13-1 |
| T062 | 候補 `{ at: 2026-11-29T07:00, kind: 'desired', minutesFromBase: 510 }` | `formatCandidateParts(c, 'wake')` | `{ time: '7:00', detail: '希望の時刻・8時間30分' }` | U13-1 |
| T063 | 境界：`minutesFromBase` が 360（ちょうど6時間）の4サイクル、59・60 の希望の時刻 | `formatCandidateParts`（4サイクルは `'now'`、希望の時刻は `'wake'`） | `detail` が「4サイクル・6時間0分後」「希望の時刻・59分」「希望の時刻・1時間0分」（01 の `formatMinutes` の書き方） | U13-1 |
| T064 | 境界：`at` が `2026-11-29T00:00`・`09:05`・`10:00`・`23:59` の4サイクルの候補（`minutesFromBase` は 374） | `formatCandidateParts(c, 'now')` | `time` が「0:00」「9:05」「10:00」「23:59」（時は0埋めなし・2桁でも崩れない、分は2桁） | U13-1 |
| T066 | なし | `formatNextAlarmParts(null, 2026-11-28T23:34)` | `null` | U13-2 |
| T067 | 今 `2026-11-28T05:00` | `formatNextAlarmParts({ at: 2026-11-28T06:48, snoozed: false }, 今)` と `snoozed: true` | `{ caption: '次のアラーム', time: '6:48', note: null }` と `note: '（スヌーズ）'` | U13-2 |
| T068 | 今 `2026-11-28T23:34` | アラーム `2026-11-29T05:48` の `snoozed: false` と `true` | `toEqual` で `{ caption: '次のアラーム', time: '5:48', note: '11月29日（日）' }` と `{ caption: '次のアラーム', time: '5:48', note: '11月29日（日）（スヌーズ）' }` | U13-2 |
| T069 | 境界：今 `2026-11-28T23:59`・アラーム `2026-11-29T00:00`、今 `2026-11-28T00:00`・アラーム `2026-11-28T23:59` | `formatNextAlarmParts` | 前者は `time: '0:00'`・`note: '11月29日（日）'`、後者は `time: '23:59'`・`note: null` | U13-2 |
| T070 | 境界：今 `2026-12-31T23:00`・アラーム `2027-01-01T06:00` | `formatNextAlarmParts` | `note: '2027年1月1日（金）'`（年が違うと年付き。01 の `formatDate` のまま） | U13-2 |
| T076 | 境界：今 `2026-12-31T23:00`・アラーム `2027-01-01T06:00`（`snoozed: false`） | `formatEntryParts` | `toEqual` で `{ caption: 'アラーム', value: '2027年1月1日（金） 6:00' }` | U13-3 |
| T071 | `{ kind: 'loading' }` と `{ kind: 'failed' }` | `formatEntryParts(state, 2026-11-28T23:34)` | どちらも `{ caption: 'アラーム', value: null }` | U13-3 |
| T072 | `{ kind: 'loaded', next: null }` | `formatEntryParts` | `{ caption: 'アラーム', value: '未設定' }` | U13-3 |
| T073 | 今 `2026-11-28T05:00`、アラーム `2026-11-28T06:48`（今日）／今 `2026-11-28T23:34`、アラーム `2026-11-29T05:48`（明日）。それぞれ `snoozed: false`・`true` | `formatEntryParts` | `toEqual` で `{ caption: 'アラーム', value: … }` の `value` が「6:48」「6:48（スヌーズ）」「11月29日（日） 5:48」「11月29日（日） 5:48（スヌーズ）」 | U13-3 |
| T074 | T069 と同じ2つの境界 | `formatEntryParts` | `toEqual` で `{ caption: 'アラーム', value: '11月29日（日） 0:00' }` と `{ caption: 'アラーム', value: '23:59' }` | U13-3 |

### 手順6 画面の見た目（中間）
記録：`tests/integration/features/smart-alarm/smart-alarm-entry.test.tsx`（既存に足す）
| ID | 前提 | 操作 | 期待結果 | 対応 |
| --- | --- | --- | --- | --- |
| T080 | アラームの今は既定、アラームなし | `/` で開く | `testID` `smart-alarm-entry` の要素が、役割 `button`・名前「アラーム 未設定」で、その中に文字「アラーム」と「未設定」が別に出る | I14-3 |
| T081 | `2026-11-29T05:48` のアラームあり | `/` で開く | 入口の名前が「アラーム 11月29日（日） 5:48」で、中に文字「11月29日（日） 5:48」が出る | I14-3 |
| T082 | `getAlarmOccurrencesAsync` を保留（`deferred`） | `/` で開く | 入口の名前が「アラーム」で、入口（`within(smart-alarm-entry)`）の中に「未設定」も、`/\d{1,2}:\d{2}/` に当たる文字も出ない。（名前は今のまま。Red になるのは `testID` `smart-alarm-entry` で探すところ） | I14-3 |
| T083 | `getAlarmOccurrencesAsync` を最初から毎回失敗にする | `/` で開く | 入口の名前が「アラーム」で、入口の中に「未設定」も `/\d{1,2}:\d{2}/` に当たる文字も出ない（読み取りの失敗も読み込み中と同じ。3.4）。（Red になるのは `testID` で探すところ） | I14-3 |

詳細：`tests/integration/features/sleep-record/sleep-record-detail-screen.test.tsx`（既存に足す）
| ID | 前提 | 操作 | 期待結果 | 対応 |
| --- | --- | --- | --- | --- |
| T085 | シード S、今は既定（11/25 12:00） | `/sleep/2026-11-25` で開く | 日付の見出し「11月25日（水）」。内訳の行が「深い 1時間30分 20%」「浅い 4時間40分 62%」「REM 1時間2分 14%」「覚醒 20分 4%」の順。横棒の区間が `sleep-record-stage-segment-deep`・`-light`・`-rem`・`-awake` の順に4つ | I14-1 |
| T086 | シード S、今は `2027-01-10T12:00` | `/sleep/2026-11-25` で開く | 日付の見出し「2026年11月25日（水）」 | I14-1 |
| T087 | シード S、今は既定 | `/sleep/2026-11-24` で開く（ステージが浅いだけの 420分） | 内訳の行は「浅い 7時間0分 100%」だけ、区間は `sleep-record-stage-segment-light` の1つだけ | I14-1 |
| T084 | シードは入れず、テスト専用に帰属日 `2026-11-25` の主睡眠を、深い 60分・不明（`unspecified`）30分で入れる | `/sleep/2026-11-25` で開く | 内訳の行が「深い 1時間0分 67%」「不明 30分 33%」の順。区間が `sleep-record-stage-segment-deep`・`sleep-record-stage-segment-unspecified` の順に2つ（不明は最後に並ぶ） | I14-1 |
| T088 | シードは入れず、テスト専用に帰属日 `2026-11-25` の主睡眠を、深い 100分・浅い 100分・REM 100分（各 33%、合計 99%）で入れる | `/sleep/2026-11-25` で開く | 内訳の行が「深い 1時間40分 33%」「浅い 1時間40分 33%」「REM 1時間40分 33%」、区間が3つ（deep・light・rem の順） | I14-1 |
| T089 | シードは入れず、テスト専用に帰属日 `2026-11-25` の主睡眠を、浅い 420分と覚醒 30秒で入れる | `/sleep/2026-11-25` で開く | 内訳の行は「浅い 7時間0分 100%」だけ（完全一致。覚醒の行は出ない）、区間も `sleep-record-stage-segment-light` の1つだけ（1分未満の覚醒は行にも区間にも出ない） | I14-1 |
| T090 | シードは入れず、テスト専用に帰属日 `2026-11-25` のステージなし（`hasStages: false`）の主睡眠 | `/sleep/2026-11-25` で開く | 「ステージ情報なし」が出て、`sleep-record-stage-segment-` で始まる区間が1つもない。（今の作りでも通る。区間を足したあとにステージなしで区間を出さないことを守る回帰のテスト） | I14-1 |
| T091 | シード S、今は `2026-12-31T12:00` | `/sleep/2026-11-25` で開く（見出し「11月25日（水）」）→ `/chart` へ → 時計を `2027-01-01T09:00` に進める → `router.back()` | `router.back()` で前のタブ（記録タブの詳細）に戻り（3.1）、URL `/sleep/2026-11-25`、見出しが「2026年11月25日（水）」に変わる | I12-15 |

推移：`tests/integration/features/sleep-record/sleep-record-chart-screen.test.tsx`（既存に足す）
| ID | 前提 | 操作 | 期待結果 | 対応 |
| --- | --- | --- | --- | --- |
| T092 | シード S、今は既定 | `/chart` で開く | 読み上げの文字が「平均 …」「就寝 …」「起床 …」の要素が1つずつあり、値は「平均 7時間21分」「就寝 23:07」「起床 6:23」（02 の I6-1 と同じ）。平均の各カードの読み上げ要素の中（`within`）に、小さな名前「平均睡眠」「就寝」「起床」と値が出る | I14-4 |
| T093 | シード S、`useColorScheme` は `'light'` | `/chart` で開く → `SleepRecordChartCanvas` の props を `propsOf` で読む | `barColor` が `#4F5BD5`、`bandColor` が `#8E7CC3` | I14-5 |
| T094 | シード S、`useColorScheme` は `'dark'` | T093 と同じ | `barColor` が `#8FA2FF`、`bandColor` が `#B9A6F0` | I14-5 |

アラーム：`tests/integration/features/smart-alarm/smart-alarm-screen.test.tsx`（既存に足す）
| ID | 前提 | 操作 | 期待結果 | 対応 |
| --- | --- | --- | --- | --- |
| T096 | アラームの今は既定、標準値、アラームなし | `/alarm` で開く | 名前「5:48 4サイクル（6時間14分後）」のボタンの中に、文字「5:48」と「4サイクル・6時間14分後」が出る。名前「7:00 希望の時刻（7時間26分）」のボタンの中に「7:00」と「希望の時刻・7時間26分」が出る | I14-2 |
| T097 | `2026-11-29T05:48` のアラームあり | `/alarm` で開く → 「解除」を押す | 読み上げの文字「次のアラーム 11月29日（日） 5:48」の要素があり、その要素の中（`within`）に「次のアラーム」「5:48」「11月29日（日）」が出る（候補にも「5:48」があるので、範囲を絞って探す）。「解除」は役割 `button`・名前「解除」で取れて、押すと「アラームは設定されていません」になる（偽物の予約が消える） | I14-2 |
| T098 | `2026-11-29T05:48` のアラームあり（「解除」が出る） | `/alarm` で開く → `scheduleAlarmAsync` を保留（`deferred`）にして候補「7:18 5サイクル（7時間44分後）」を押す → 処理中に候補と「解除」を見る → 保留を解く | 処理中は候補のカード（`AppCard`。今から寝るの3つ `5:48`・`7:18`・`8:48` と起床時刻を指定の3つ `4:18`・`5:48`・`7:00`）と「解除」（`AppButton`）がすべて `toBeDisabled`。保留を解くとすべて `toBeEnabled` に戻る（03 の既存の `busy` の確かめを、部品を置き換えたあとも守る。今の作りでも通る回帰のテスト） | I14-7・4 |
| T103 | （impl レビューで追加）アラームの今は既定（11/28 23:34）、標準値。各ケースは `it.each` で、03 の既存のテストと同じく毎回 `loadApp`・`cleanupApp` で偽物と store を作り直す（前のケースの結果を残さない）。置き場所は `smart-alarm-screen.test.tsx`。以下の「候補 5:48」は今から寝るの「5:48 4サイクル（6時間14分後）」のボタン | `/alarm` を開き、ケースごとの前提と操作をする | 結果のカード（`testID` `smart-alarm-result-error`・`smart-alarm-result-info` の合計）がちょうど1つあり、その種類と、カードの中（`within`）の文言が次のとおり。`error`：(a) `scheduleAlarmAsync` が例外 → 候補 5:48 →「アラームを設定できませんでした」、(b) store の `set` に `NaN`・`Infinity`（`invalid`。03 T148 の形、`it.each` の2行）→「アラームを設定できませんでした」、(c) `requestPermissionsAsync` が例外（03 T122。予約の失敗として扱う）→ 候補 5:48 →「アラームを設定できませんでした」、(d) アラーム A 7:18 があり `cancelAlarmAsync` が1回例外 → 候補 5:48 →「5:48 にアラームを設定しましたが、前のアラームを取り消せませんでした」、(e) 開いたあと、描き直さずに今を 11/29 5:48 に進めて（`jest.setSystemTime`。03 T120 の形）候補 5:48 →「その時刻は過ぎています」、(f) 許可が `denied`（`blocked` の代表。`notDetermined` などは 03 のサービスの単体テストで同じ `blocked` になることを確かめ済みなので、画面では1つにする）→ 候補 5:48 →「アラームの許可がありません。設定で許可してください」、(g) 許可が `unavailable`（「設定を開く」なし）→ 候補 5:48 →「この端末ではアラームを使えません」、(h) アラーム A 5:48・B 7:18 があり B の取り消しが例外 →「解除」→「アラームを解除できませんでした」、(f2) (f) のあと「設定を開く」を押し、`openAlarmSettingsAsync` が true → 同じ文言のまま `error`（アラームは設定されていないため。3.4）、(i) Android・全画面の許可なし・`openFullScreenIntentSettingsAsync` が例外／false（03 T109 の2つの経路、`it.each` の2行）→ 候補 5:48 →「設定を開く」→「5:48 にアラームを設定しました」「ロック中の画面にアラームを大きく出すには、設定で許可してください」「設定を開けませんでした」の3つ。`info`：(j) 候補 5:48 →「5:48 にアラームを設定しました」、(k) Android・全画面の許可なし → 候補 5:48 →「5:48 にアラームを設定しました」と「ロック中の画面にアラームを大きく出すには、設定で許可してください」、(k2) (k) のあと「設定を開く」を押し、`openFullScreenIntentSettingsAsync` が true → (k) と同じ2つの文言のまま `info`、(l) 候補 5:48 のあと「解除」→「アラームを解除しました」 | I14-8 |
| T104 | （impl レビューで追加）T103 と同じ（(d2) だけは下のとおり） | (a) `/alarm` を開いただけ（何も操作しない）。(b) `scheduleAlarmAsync` が1回だけ例外 → 候補 5:48 を押す →（`error` を確かめる）→ もう一度候補 5:48 を押す。(c) 候補 5:48 を押す（成功）→（`info` を確かめる）→ `scheduleAlarmAsync` が1回だけ例外にして、候補「7:18 5サイクル（7時間44分後）」を押す。(d1) `getAlarmOccurrencesAsync` を毎回失敗にして `/alarm` を開く（03 T116 の形）。(d2) テスト用DBを閉じてから、アラームの画面の部品を直接描画する（03 T117 の形）→ 候補 5:48 を押す。(e) (b) の1回目のあと、`router.navigate('/')` で一覧へ移り、`router.navigate('/alarm')` で戻る | (a) 「アラームは設定されていません」と候補 5:48 が出たあとで、`smart-alarm-result-error`・`smart-alarm-result-info` のどちらもない。(b) 1回目のあとは `smart-alarm-result-error` だけがあり「アラームを設定できませんでした」、2回目のあとは `smart-alarm-result-info` だけがあり「5:48 にアラームを設定しました」（前の失敗の種類が残らない）。(c) 1回目のあとは `smart-alarm-result-info` だけがあり「5:48 にアラームを設定しました」、2回目のあとは `smart-alarm-result-error` だけがあり「アラームを設定できませんでした」。(d1) 「アラームの状態を読み込めませんでした」と「再試行」が出たあとで、どちらの testID もない（読み取りの失敗は結果のカードにしない）。(d2) 「睡眠の記録を読み込めなかったため、標準値を使っています」と候補 5:48 が出たあとで、どちらの testID もない。候補を押したあとは `smart-alarm-result-info` がちょうど1つで、中に「5:48 にアラームを設定しました」があり、「睡眠の記録を読み込めなかったため、標準値を使っています」は中にない。(e) 戻ったあとも `smart-alarm-result-error` がちょうど1つで、中に「アラームを設定できませんでした」（タブに戻ったときの読み直しで種類が変わらない） | I14-8 |
| T105 | （impl レビューで追加）03 の `use-smart-alarm-handoff.test.tsx` の前提（アプリを開いた理由が `secondaryOpen`、今は 11/29 7:00:10、鳴っているアラーム A）。置き場所も同じファイル。起動すると一覧から `/alarm` へ移るが、確かめる testID はアラームの結果のカードだけに付くので一覧の案内には当たらない | アプリを読み込む（`app.open()`）。(a) 延期が例外で失敗（03 T134）→「再試行」を押し、延期が成功する。(b) 延期の結果が `resolvedWithoutNext`（03 T139）。(c) 延期は成功し、理由の消去が例外（03 T141）。(d) 延期の結果が `resolvedWithoutNext` で、理由の消去も例外（03 T144）。(e) 延期が例外で失敗 → 今を 11/29 7:10:10 に進めて「再試行」を押す（03 T140） | (a) 読み込んだあとは `smart-alarm-result-error` だけがあり、中に「スヌーズを設定できませんでした」と「再試行」。再試行のあとは `smart-alarm-result-info` だけがあり、中に「7:09 にもう一度鳴ります」。(b)・(d) `smart-alarm-result-error` だけがあり、中に「スヌーズを設定できませんでした」（「再試行」はない）。(c) `smart-alarm-result-info` だけがあり、中に「7:09 にもう一度鳴ります」（消去の失敗では `error` にしない）。(e) 再試行のあと、「スヌーズを設定できませんでした」と「再試行」が消え、延期の呼び出しは1回のまま、理由が消えている（03 T140 のとおり処理が終わった）ことを確かめてから、`smart-alarm-result-error`・`smart-alarm-result-info` のどちらもない（結果が消えたらカードも消える） | I14-8 |
  - T103〜T105 の結果（2026-11-30）：先にテストを書き、結果のカードの `testID` がなく25件が失敗するのを確かめた（「カードがない」だけを見る2件は、そのときは何も確かめずに通っていた。そこで実装後に結果のカードを常に出す形に一時的に壊し、「カードがない」を見る4件がすべて落ちることを確かめた）。03 の store の結果に `failed` を足し、フックの `resultKind`・`hasResult`、`AppNotice` の `testID` で通した。全849件成功
| T099 | （テストを書く項目ではなく、手順6 のあとの確認） | `npm test` | 01〜03 の既存のテストが、4 の直し（平均と「次のアラーム …」を `getByLabelText` で探す、`within` で囲む）だけで全件成功する。直したテストの一覧をこの行の後ろに追記する | 4 |
  - T098・T099 の結果（2026-11-30）：T098 は 03 の既存のテスト（「%sの処理中は、全部の候補と『解除』が押せない」。候補6つと「解除」が処理中は押せず、終われば押せる）がそのまま同じことを確かめるので、重複して書かず、そのテストに 04 の T098 の印を付けた（部品を置き換えたあとも通る）。全822件成功。直した既存のテスト：「次のアラーム …」を探す14か所と `SNOOZED_NEXT`（`smart-alarm-screen.test.tsx`・`use-smart-alarm-handoff.test.tsx`）を `ByLabelText` に、平均の `expectAverage` と「平均が出ない」の2か所（`sleep-record-chart-screen.test.tsx`）を `ByLabelText` に、03 の T091（入口が「読み込み中」より上）を小さな名前「アラーム」の位置で比べる形に。詳細の横棒の区間は読み上げの対象から外しているので、T084〜T090 は `includeHiddenElements: true` で探す

### 手順7 E2E（Maestro、Android）：`tests/e2e/`
| ID | 前提 | 操作 | 期待結果 | 対応 |
| --- | --- | --- | --- | --- |
| T100 | シード「数日分」 | `chart-flow.yaml`：タブの「推移」を押す →（今日が月曜なら「前の週」）→ 最新日のボタン（`${output.latestDayLabel}`）を押す | 推移のタブで見出し `${output.chartWeekTitle}`（`sleep-seed.js` が今日から算出）が出て、押すと詳細で `${output.latestTime}` が出る（02 の E4 と同じ文字） | E4 |
| T101 | シード「14日分」・アラームなし | `alarm-flow.yaml`・`alarm-ring.yaml`（入口は `id: smart-alarm-entry` で待って押す。一覧へは `tapOn: 記録`）、`subflows/clear-alarm.yaml`（同じ直し） | 03 の E5・E6 の期待のまま通る（タブのラベル・ヘッダーの「アラーム」に当たらない）。直した経路で確かめること：`tapOn: 記録` のあと一覧の入口（`id: smart-alarm-entry`）に設定した時刻（`'アラーム.* ${output.time}'`）が出る。解除のあと `tapOn: 記録` で入口が「アラーム 未設定」に戻る。`alarm-ring.yaml` の `assertVisible: '次のアラーム .*（スヌーズ）'` は、読み上げの文字を1つの要素にまとめる（3.4）ので今の文字のまま当たる。当たらなければ `id` で探して文字を確かめる形に直す（3.6） | E5・E6 |
| T102 | （フローではない） | `seed/README.md` の E4 の説明を直す | 「タブの『推移』を開き」になっている | E4 |

## レビュー記録
<!-- ai-review スキルが合格時に1行ずつ追記する（例：- 2026-11-18 plan 合格（1ラウンド）） -->
- 2026-11-30 plan 合格（5ラウンド。5ラウンド目の P1 2件を直したうえで人間の判断で合格。P2 は全部直した）
- 2026-11-30 test 合格（4ラウンド。4ラウンド目の P1 3件・P2 8件を直したうえで人間の判断で合格。I13-1 の描き直しのきっかけは React Native に任せ実機で確かめる、と設計書を直した）
- 2026-11-30 test 合格（impl レビューの P0 で追加した T103〜T105・I14-8。4ラウンド、P1 5→4→1→2。4ラウンド目の P1 2件と P2 2件を直したうえで人間の判断で合格。P2 の AppNotice 単体の testID の項目・スヌーズの再試行の再失敗・前面復帰でのスヌーズ成功は TODO）
- 2026-11-30 impl 合格（2ラウンド。1ラウンド目 P0 1件（アラームの結果のカードの種類）・P1 2件（詳細のアイコン、03 T119 の名前）を修正。2ラウンド目は P0・P1 0件。P2 は TODO：useRefocus が作られた時点の回数で呼ぶ、openSettings の await 後の結果への追記の競合、推移の失敗表示の testID、formatCandidate と formatCandidateParts の重複、テスト終了時の worker の後片付けの警告、expectResult の重複、推移の平均の文言・内訳の文字の組み立てを画面・フックからサービスへ、行の名前「就寝予定」の重複、import の並び。E2E の `tapOn: 記録` は最初の実行で確かめる）

## 修正履歴
<!-- 既存機能の修正時に1行ずつ追記する（例：- 2026-12-01 ログイン失敗時のロック回数を5回に変更） -->
