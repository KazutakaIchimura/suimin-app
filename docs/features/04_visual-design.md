# 見た目と画面の移動（タブ・配色・アイコン）

## 1. 概要
- アプリ全体の見た目を整える。01〜03 の画面は色・文字の大きさ・余白の指定がほぼなく、OS の既定の文字が並ぶだけだった
- 下にネイティブのタブ（`expo-router/native-tabs` の `NativeTabs`）を置き、「記録」「推移」「アラーム」の3つの画面を切り替える（3.10 で「設定」を足して4つに改めた）。iOS 26 では OS 標準の Liquid Glass のタブバーになる
- 配色は OS のライト・ダークの設定に合わせて切り替える（2組の配色）
- （2026-12-02 の修正、3.10）4つ目のタブ「設定」で配色を「端末の設定に合わせる／常にダーク／常にライト」から選べるようにし、一覧のいちばん上に前夜の睡眠時間を大きく出す「昨夜」のカードを置く。配色の値（差し色・ステージ・ダークの文字）を見直し、余白・角丸を定数にし、色の直書きを ESLint で禁止する
- アイコンは `expo-symbols` で出す（iOS は SF Symbols、Android は Material Symbols）。書体は OS 標準
- 画面上部の見出し（ヘッダー）を日本語にする（今はルート名の `index`・`chart`・`alarm`・`sleep/[date]` がそのまま出ている）
- 時刻・睡眠時間などの数字を大きく出し、ボタン・カードを押せる見た目にする。睡眠ステージの内訳に色の横棒を足す
- 業務ロジック（同期・集計・候補の計算・アラームの設定）は変えない。変えるのは、画面の部品・ルートの置き場所・画面用のフック（返す値の形、タブに戻ったときの読み直し）と、03 の整形サービスに足す分けた文言の関数だけ
- （2026-12-02 の修正、3.10.11）推移のグラフの横線を目盛りの文字の位置に合わせて配色の色で描き、`victory-native` が縦の範囲を広げて棒・帯が約1割縮んでいたのを直す（集計は変えない）
  - （3.10 では）このほかに、配色の設定の機能（新しいテーブル `app_settings` と repository・service・store）を足し、01 の整形サービスに内訳の文字の関数 `formatBreakdown` を移す（3.10.5・3.10.6）。同期・集計・候補の計算・アラームの設定は変えない

## 2. 背景
- 人間が 2026-11-29 に Expo Go（画面確認モード）で iPhone から画面を見て「非常に殺風景」と判断した。要件（`docs/requirement.md`）の機能は 01〜03 でそろったので、毎日使える見た目にする
- （2026-12-02 の修正）デザインの主題を「寝起きの暗い部屋で、前夜の睡眠を3秒で確認する」と決め（`DESIGN.md`）、今の配色・画面を評価した。藍〜紫の単色、ステージの色の見分けにくさ、ダークの文字のまぶしさ、暗い部屋でのライトの白い面、前夜の睡眠時間が一番大きくないこと、を直す。要件定義書に、配色の選択と前夜の睡眠時間をすぐ見られることを足した（3.10.1）
- 方向は人間が 2026-11-30 に、比較を見て決めた
  - 配色：OS のライト・ダークに合わせる（ダーク固定・ライト固定は選ばなかった。3.10 で、OS に合わせるのを既定にしたまま、アプリの中で選べるように改めた）
  - 画面の移動：下にタブを置く（今のまま一覧から各画面へ進む形は選ばなかった）
  - タブの方式：ネイティブのタブ（JS の `Tabs` は選ばなかった。iOS 26 の Liquid Glass にしたいため）
  - アイコン：`expo-symbols`（`@expo/vector-icons` は SDK 58 のドキュメントで「非推奨になる予定」とされている）
  - 書体：OS 標準（独自の書体は入れない）
  - 一覧の「週・月の推移」ボタンはタブと重なるので消す。アラームの入口（設定中のアラームの時刻）は一覧の上に残す
  - 日ごとの詳細は「記録」タブの中で開く（タブは出したまま）
- 画面構成は、実機で使って変える可能性がある（PR #1 への人間のコメント）。今回も、判定・文言・整形はフックとサービスに置いたまま、画面の部品は表示と操作の受け付けだけにする

## 3. 詳細設計

### 3.1 画面の移動
- 下のタブは3つ（3.10 で「設定」を足して4つに改めた）。ラベルとアイコン（`NativeTabs.Trigger.Icon` の `sf`＝iOS、`md`＝Android の Material Symbols）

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
- OS の設定（`useColorScheme`）がダークならダーク、それ以外（ライト・不明）はライトの配色を使う（3.10 で、アプリの中で選んだ配色があれば `Appearance.setColorScheme` で上書きし、`useColorScheme` がその値を返すように改めた）。`app.json` の `userInterfaceStyle` は今のまま `automatic`。Android の開発ビルドに要る `expo-system-ui` は導入済み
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
- （3.10 では）配色の設定の読み込み・保存の失敗を `logger.error` で記録する（3.10.6）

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

### 3.10 修正：デザインの決まりの統一と主題への合わせ込み（2026-12-02）
デザインの決まりを `DESIGN.md`（ルート）にまとめ、主題「寝起きの暗い部屋で、前夜の睡眠を3秒で確認する」に合わせて、配色・一覧・配色の設定を直す。3.1〜3.9 のうち、ここに書いたことだけが変わる。

#### 3.10.1 決めたこと（2026-12-02 人間が比較を見て決定）
- `DESIGN.md` をルートに置き、CLAUDE.md に「画面を作る・直すときは `DESIGN.md` と `src/lib/ui/` の部品・定数を使う」を足す（naming.md では CLAUDE.md などの変更は `chore/` のブランチで行うが、`DESIGN.md` の値はこの修正の実装と一緒に変わり、別のブランチにすると食い違いが出るため、人間の決定（2026-12-02）でこのブランチに含める。naming.md は変えず、今回限りの判断とする）
- 余白・角丸を定数にし、画面の数字を置き換える。値は 余白 2/4/8/12/16/24、角丸 8/12/16。今ある 6・20・5 は近い値に寄せる
- グラフの平均のカード（`stat`）を `AppCard` にし、内側の余白を 16 にそろえる。目盛りの文字（`fontSize: 10`）を `AppText` の種類 `tick` にする
- ESLint で、`src/lib/ui/app-theme.ts` 以外の `#xxx`・`rgb()` をエラーにする（余白の数字は禁止しない）
- `DESIGN.md` の 7 の案 A〜E をすべて採る
  - 案A：睡眠ステージの色を、明るさと色相の両方で分ける（REM を青緑に）。ステージの横棒の区間の間に 2（`space.xxs`）のすき間を入れ、横棒の下地をなくす（3.10.4）
  - 案B：ダークの文字を少し暗くする
  - 案C：差し色（`primary`）を琥珀色にする。「覚醒」のオレンジと同じ暖色になるのは受け入れる（選び直さない）。グラフの棒（`chartBar`）も差し色と同じ琥珀色にする
  - 案D：アプリの中で配色を選べるようにする。選択肢は「端末の設定に合わせる」「常にダーク」「常にライト」の3つ（既定は「端末の設定に合わせる」）。設定の画面は4つ目のタブ「設定」に置く。これで 2026-11-30 の決定「OS の設定に従うだけ」を改める（OS に合わせるのは既定として残る）
  - 案D・案E は `docs/requirement.md` に書かれていなかったので、要件に足す（2026-12-02 人間が決定。睡眠記録に「開いてすぐ前夜の睡眠時間が分かる」、新しい節「3. 画面の設定」に「配色を端末の設定に合わせる・常にダーク・常にライトから選べる」）
  - 案E：一覧のいちばん上に「昨夜」のカードを置き、前夜の睡眠時間を一番大きな文字（`display`）で出す。アラームの入口はその下。今朝の分（帰属日＝今日）がまだなければ「まだ届いていません」と出す（古い日の数字を昨夜と見間違えないため）

#### 3.10.2 余白・角丸の定数（`src/lib/ui/app-sizes.ts`。新規）
- 純粋なデータとして持つ。React に依存しない

| 名前 | 値 | 主な使う場所 |
| --- | --- | --- |
| `space.xxs` | 2 | 昼寝のラベルの上下、使う値の説明の行間、ステージの横棒の区間の間 |
| `space.xs` | 4 | カードの中の文字の間、平均のカードの中 |
| `space.sm` | 8 | カードの中の要素の間、切り替えボタンの間、ボタンのアイコンと文字の間 |
| `space.md` | 12 | カードの間、カードの中の横並び |
| `space.lg` | 16 | 画面の左右・上下、カードの内側、ボタンの左右 |
| `space.xl` | 24 | 節の間、グラフの目盛りの列の間 |
| `radius.sm` | 8 | 昼寝のラベル、ステージの横棒、ステージの色の丸 |
| `radius.md` | 12 | ボタン |
| `radius.lg` | 16 | カード |

- 寄せる値（見た目が変わる所）
  - 余白 6 → 8：`src/lib/ui/app-button.tsx` のアイコンと文字の間、`src/features/smart-alarm/smart-alarm-screen.tsx` の使う値のアイコンと文字の間（`params`）
  - 余白 20 → 24：`src/features/sleep-record/sleep-record-chart-screen.tsx` の目盛りの2つの列の間（`ticks`）。日付の文字の入る高さが 4 増える。16 にしないのは、OS の文字サイズを大きくしたときに日付の文字が切れにくくするため
  - 角丸 5 → 8：`src/features/sleep-record/sleep-record-detail-screen.tsx` のステージの色の丸（直径 10）。角丸が幅の半分を超えると円に丸められるので、見た目は円のまま変わらない見込み（3.10.10 で確かめる）
  - 角丸 6 → 8：`src/features/sleep-record/sleep-record-stage-bar.tsx` の横棒（高さ 12）。同じく見た目は変わらない見込み
- 定数にしないもの（余白・角丸ではない決まった大きさ）：押せる範囲 44、アイコンの大きさ 20・28、横棒の高さ 12、色の丸の直径 10、グラフの高さ 180、目盛りの列の幅 48、線の太さ `hairlineWidth`、不透明度。これらは今のまま各ファイルに書く
- 置き換えるファイル：`src/lib/ui/app-card.tsx`・`app-button.tsx`・`app-notice.tsx`、`src/lib/migration-gate.tsx`、`src/features/sleep-record/sleep-record-chart-screen.tsx`・`sleep-record-list-screen.tsx`・`sleep-record-detail-screen.tsx`・`sleep-record-stage-bar.tsx`、`src/features/smart-alarm/smart-alarm-screen.tsx`・`smart-alarm-entry.tsx`、3.10.5〜3.10.6 で足す部品

#### 3.10.3 文字の種類 `tick`・平均のカード
- `src/lib/ui/app-text.tsx` に種類 `tick` を足す：大きさ 10、既定の色は `textMuted`（`caption` と同じく）。グラフの目盛りと日付の文字に使う。`src/features/sleep-record/sleep-record-chart-screen.tsx` の `<Text style={tick}>` を `<AppText variant="tick">` にする
- 平均のカード：`AppCard` で包み、中に今と同じく読み上げの文字（「平均 7時間21分」など）を付けた `accessible` な View を置く（`AppCard` の押せないカードは読み上げの文字を受け取らないため）。横に3つ並べるため、`AppCard` を `flex: 1` の View で包む。内側の余白は `AppCard` の 16、文字の間は `space.xs`

#### 3.10.4 配色（`src/lib/ui/app-theme.ts`）
変える役割だけを書く。ほかは 3.2 の表のまま。

| 役割 | ライト（今 → 新） | ダーク（今 → 新） | 案 |
| --- | --- | --- | --- |
| `text` | `#1B1F3B`（そのまま） | `#E8EAF6` → `#D3D7EA` | B |
| `primary` | `#4F5BD5` → `#9A5800` | `#8FA2FF` → `#FFB84D` | C |
| `onPrimary` | `#FFFFFF`（そのまま） | `#0E1330`（そのまま） | C |
| `chartBar` | `#4F5BD5` → `#9A5800` | `#8FA2FF` → `#FFB84D` | C |
| `stageDeep` | `#3B4BC8` → `#2E3A9E` | `#5C6CFF` → `#6272F5` | A |
| `stageLight` | `#7C8CF0` → `#6F86E8` | `#9AA8FF` → `#B3C0FF` | A |
| `stageRem` | `#B07CE8` → `#138A7E` | `#C79BFF` → `#3FC9B6` | A |
| `stageAwake` | `#F0A35E` → `#C76A12` | `#FFB877`（そのまま） | A |
| `stageUnspecified` | `#A3A8BF` → `#868BA3` | `#7A809E` → `#8C92B0` | A |
| `chartGrid`（新規） | `#BEC4DA` | `#414C84` | 3.10.11 |

- 文字の見やすさ（3.2 の組み合わせ、U12-2）：新しい値で計算して、ライトの最小 4.81（`primary` と `surfaceMuted`）、ダークの最小 6.21（`danger` と `surface`）。4.5 以上を保つ
- 色の部品の見やすさ（新規、U12-4）：ステージの5色・`chartBar`・`chartBand` は、ライト・ダークとも `surface` とのコントラスト比 3 以上にする（WCAG 1.4.11 の目安）。新しい値の最小はライト 3.36（`stageLight`）、ダーク 3.88（`stageDeep`）。今の値ではライトの「覚醒」2.08・「不明」2.36 が届いていない
- ライトの差し色は、白い面で文字に使えるよう暗めの琥珀色（茶に近い）になる。ダークの差し色 `#FFB84D` と「覚醒」`#FFB877` はほぼ同じ色になる（3.10.1 のとおり受け入れる。選んだタブの色（差し色）は、詳細・昨夜のカードの横棒の「覚醒」と同時に画面に見えるが、タブバーは横棒から離れていて、隣り合って並ぶことはない。グラフの棒は推移の画面だけで、横棒とは同じ画面に出ない）
- ステージの横棒の区間の間に `space.xxs`（2）のすき間を入れ、横棒の下地（今の `surfaceMuted`）をなくす。すき間にはカードの色（`surface`）が見え、明るさの近い隣り合う区間も分かれる。区間の長さは今のまま分の比（すき間の分だけ全体が短くなる）
- 色の役割の名前は変えない。数は `chartGrid` を1つ足して17にする（3.10.11。手順19の実機確認で見つけたため、2026-12-02 に人間が決定）

#### 3.10.5 一覧の「昨夜」のカード（案E）
- 置き場所：一覧の画面（`src/features/sleep-record/sleep-record-list-screen.tsx`）の、外から渡す部品（`header`＝アラームの入口）より上。`header` と同じく一覧（`FlatList`）の外に置く。部品は `src/features/sleep-record/sleep-record-last-night-card.tsx`（新規。表示と操作の受け付けだけ）
- 出す条件：一覧の読み取りが成功し、日ごとの行が1つ以上あるとき。読み込み中・読み取りの失敗（今の「睡眠データを読み込めませんでした」が出る）・睡眠が1件もない（今の連携・データなしの案内が出る）ときは出さない
  - カードを出さないときも、`header` の位置（React の木の中の場所）は変えない（出さないときは `null` を置く）。アラームの入口が作り直されないようにするため（3.6 の「外から渡す部品」と同じ理由）
- 今朝の分があるとき（帰属日が今日の主睡眠がある）：押せるカード
  - 小さな「昨夜」（`caption`）、主睡眠の睡眠時間（`display`）、就寝〜起床の時刻（`caption`）、ステージがあれば色の横棒（`SleepRecordStageBar`）。横棒の下の内訳の行は出さない（詳細で見る）
  - 睡眠時間は主睡眠だけ（詳細の画面の大きな数字と同じ）。一覧の行の睡眠時間は昼寝を含む合計なので、昼寝がある日は数字が違う（カードは「昨夜」の睡眠、行はその日の合計）
  - 読み上げの文字は「昨夜 7時間25分 23:40〜7:05」。押すと今日の詳細（`/sleep/<今日>`）へ移る（今の `openDay` を使う）
- 今朝の分がないとき：押せないカード。小さな「昨夜」、「今朝の睡眠はまだ届いていません」（`body`）、「リングのアプリで同期したあと、下に引いて更新してください」（`caption`）。読み上げの文字は「昨夜 今朝の睡眠はまだ届いていません。リングのアプリで同期したあと、下に引いて更新してください」。`AppCard` の押せないカードは読み上げの文字を受け取らないので、平均のカード（3.10.3）と同じく、`AppCard` の中に読み上げの文字と `testID` `sleep-record-last-night` を付けた `accessible` な View を置く。押せるカード（今朝の分があるとき）は、`AppCard` の押せるカードに読み上げの文字と `testID` を渡す。テストはどちらも `getByTestId('sleep-record-last-night')` で取り、その要素の読み上げの文字を確かめる
- 「今日」は 01 の `localDate(now())`（`sleep-record-period.service.ts`）で決める。日付が変わったら、タブに戻ったときの描き直し（3.1）で新しい今日になる
- 日ごとの一覧から今日の行は除かない（カードと行の両方に出る。人間が了承）
- フック（`src/features/sleep-record/use-sleep-record-list.ts`）：`ready` に `lastNight` を足す
  - `{ kind: 'found'; totalLabel; timeLabel; accessibilityLabel; breakdown: { stage, minutes }[] | null; wakeDate } | { kind: 'notYet' } | null`（`null` はカードを出さない）
  - 読み取り：今の `readList` で、日ごとの要約に続けて今日の詳細（01 の `loadDayDetail({ wakeDate: 今日 })`）も読む。読む順番は要約が先で、要約の読み取りが失敗したら詳細は読まない（ログは今の `sleepRecord.loadList` の1件だけ）。要約が成功して詳細が失敗したときも（ログは `sleepRecord.loadDetail` の1件）、今と同じ「読み取りの失敗」（`rows: null`）にする。読み直しのきっかけに今日の日付を足す（`${dataVersion}:${readAttempt}:${今日}`）。今日の行を探すのは要約の中ではなく詳細の結果（`kind: 'found'`）で決める
  - 内訳の行（ステージの名前と分の比）は、詳細のフックと同じ関数で作る。今は `use-sleep-record-detail.ts` の中にあるステージの名前の表（`STAGE_LABEL`）と内訳の文字の組み立てを、01 の整形サービス（`src/features/sleep-record/sleep-record-format.service.ts`）の `formatBreakdown(breakdown)`（`{ stage, label, minutes }[] | null` を返す純粋関数）へ移し、両方のフックが使う（2026-11-30 の impl レビューの P2「内訳の文字の組み立てをサービスへ」も兼ねる）
- 色：横棒は今の `SleepRecordStageBar`（3.10.4 のすき間を含む）

#### 3.10.6 配色の設定（案D。新しい機能フォルダ `src/features/app-settings/`）
- 画面：4つ目のタブ「設定」（アイコン `gearshape.fill`／`settings`）。ルートは `src/app/(settings)/_layout.tsx`（`AppStack`、`settings`「設定」）と `src/app/(settings)/settings.tsx`（URL `/settings`。画面の部品を `MountOnFirstFocus` で包んで描画するだけ）。`src/app/_layout.tsx` のタブの並びに足す（記録・推移・アラーム・設定の順）
- 画面の中身（`src/features/app-settings/app-settings-screen.tsx`）：見出し「画面の色」（`heading`）、縦に並べた3つのボタン「端末の設定に合わせる」「常にダーク」「常にライト」（選んでいるものは `primary`、ほかは `secondary`。読み上げの「選択中」は `selected`。グラフの週・月の切り替えと同じ作り）、その下に「暗い部屋で見るときは『常にダーク』がまぶしくありません」（`caption`）。保存の失敗は失敗のカード「設定を保存できませんでした」、読み込みの失敗は案内のカード「設定を読み込めなかったため、端末の設定に合わせています」
- 配色を切り替える方法：React Native の `Appearance.setColorScheme('auto' | 'dark' | 'light')`（RN 0.88 のドキュメント。アプリだけに効き、OS の設定と他のアプリは変えない。アプリの中のネイティブの部品（時刻ピッカーなど）にも効く。`'auto'` で上書きをやめて OS に従う）。`useColorScheme()` もこの上書きを返すので、`src/lib/ui/use-app-theme.ts`（OS の設定を読むだけ）・`app-theme.ts` は変えない
  - 上書きはアプリを再起動すると残るかがドキュメントにないので、選んだ値は DB に保存し、起動のたびに適用する
- ファイル
  - `src/features/app-settings/app-settings.types.ts`：`ColorSchemePreference = 'auto' | 'dark' | 'light'`
  - `src/features/app-settings/app-settings.schema.ts`：テーブル `app_settings`（1行だけ）。`id` integer 主キー（`CHECK (id = 1)`。01 の `sleep_sync_state` と同じ形）、`color_scheme` text NOT NULL、`CHECK (color_scheme IN ('auto', 'dark', 'light'))`。値域を DB の CHECK で守る（database.md：UI を通らない書き込みでも壊れてはいけない値のため）。行がなければ `'auto'` として扱う（既存の端末では最初は行がない）
  - `src/features/app-settings/app-settings.repository.ts`：行を読む・`color_scheme` を書く（`id = 1` の行を作るか上書きする）
  - `src/features/app-settings/app-settings.service.ts`：`loadColorSchemePreference({ requestId })`（行がなければ `'auto'`）、`saveColorSchemePreference({ value, requestId })`。DB の失敗は記録して投げ直す（logging.md のルール3）
  - `src/features/app-settings/app-settings.store.ts`（Zustand）：今の選択 `colorScheme`、`loadFailed`、`saveFailed`、`load()`（起動時に1回。失敗したら `'auto'` と `loadFailed: true`）、`select(value)`（今選んでいる値と同じでも保存し直す（保存に失敗したあと、同じ項目を押してもう一度試せるようにするため）。保存に成功したら `colorScheme` を変え、`saveFailed: false`・`loadFailed: false` にする（保存できた値が今の設定なので、読み込みの失敗の案内は消す）。失敗したら `colorScheme`・`loadFailed` は変えず `saveFailed: true`）。設定の画面と起動の部品の両方が使うので store にする
  - `src/features/app-settings/app-settings-color-scheme-provider.tsx`：起動時に `load()` を呼び、store の `colorScheme` を `Appearance.setColorScheme` に渡す（変わるたび）。`Appearance.setColorScheme` を呼ぶのはこのファイルだけ。最初に適用するまで子を描かない（OS の配色の画面が一瞬出ないように）。作り方：最初の描画では子を描かず `null` を返す。`useEffect` で `load()`（DB の読み取りは同期関数）を呼び、続けて読んだ値で `Appearance.setColorScheme` を呼んでから、適用済みの状態にして子を描く。（実装の注記 2026-12-02：`useEffect` の中で `useState` の値を同期的に変えると ESLint（React Compiler のルール）がエラーにするため、「適用済みの状態」は store の `loaded`（`load()` が成功・失敗どちらでも立てる）で持つ。`load()` と最初の `Appearance.setColorScheme` は同じ effect の中で続けて呼ぶので、`loaded` が立って子を描く描画は適用のあとになる。選び直しの適用は、store の今の値と最後に適用した値（`useRef`）を比べて、違うときだけ呼ぶ）そのため最初の画面（一覧）の描画は、必ず最初の `Appearance.setColorScheme` のあとになる（I16-3）。待つのは描画1回分
  - `src/features/app-settings/use-app-settings.ts`：画面用のフック。store の値と `select` を返す
  - `src/features/app-settings/app-settings-screen.tsx`：上の画面。表示と操作の受け付けだけ。外枠に `testID` `app-settings-screen` を付ける
  - `src/lib/db.ts`：`app-settings.schema.ts` をスキーマに足す。`drizzle/`：`npx drizzle-kit generate` で新しいマイグレーションを作る（手で書かない）
  - `src/app/_layout.tsx`：`MigrationGate` の直下（`SleepRecordSyncProvider`・`SmartAlarmHandoffProvider` より外側）に `AppSettingsColorSchemeProvider` を置く（描画するだけ）。適用するまで同期・アプリを開いた理由の部品も描かないので、DB を使う起動の処理はすべて配色の適用のあとに始まる。`MigrationGate` の失敗の表示（DB の準備の失敗）は設定を読めないので、今のまま OS の配色で出す
- ログ：設定の読み込み・保存の失敗は `logger.error`（`appSettings.loadColorScheme`・`appSettings.saveColorScheme`、`requestId` と `err`）。選んだ値は健康情報ではないが、成功はログに出さない（logging.md のルール5）
- `app.json` の `userInterfaceStyle` は `automatic` のまま（アプリの中の上書きはこれの上で効く）

#### 3.10.7 ESLint（`eslint.config.js`）
- `src/**/*.{ts,tsx}` で、`src/lib/ui/app-theme.ts` を除き、`no-restricted-syntax` で次をエラーにする
  - 文字列が `#` ＋ 16進 3・4・6・8桁だけのもの（例 `'#fff'`、`'#4F5BD5'`）
  - 文字列が `rgb(`・`rgba(`・`hsl(`・`hsla(` で始まるもの（大文字・小文字を区別しない）
  - テンプレート文字列の固定の部分（`TemplateElement`）に `#` ＋ 16進 3〜8桁（正規表現 `#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b`。文字列と同じく 3・4・6・8桁）、または `rgb(`・`rgba(`・`hsl(`・`hsla(` を含むもの（大文字・小文字を区別しない。文字列とは違い「含む」で判定する。`` `1px solid #fff` `` のような書き方を見つけるため）
- 色の名前（`'transparent'` など）と余白の数字は禁止しない。余白・角丸の数字を画面に直接書かない決まり（CLAUDE.md）は、ESLint では止めず、人の目のレビュー（ai-review の impl）で守る（2026-12-02 人間が了承。押せる範囲 44 など定数にしない数字と見分けられないため）
- テンプレート文字列で、16進の文字だけでできた語（例 `` `#face` ``）も色として検出される。画面の文字に `#` ＋英字を書くことはないので受け入れる
- `eslint-config-expo` がすでに `no-restricted-syntax` を設定しているときは、上書きで消えないよう、その設定も並べる（実装のときに確かめる）
- メッセージ：「色は src/lib/ui/app-theme.ts の配色の役割を使う（DESIGN.md）」

#### 3.10.8 DESIGN.md
- `DESIGN.md` の冒頭に「3.10 の実装中は、まだ反映していない値について設計書 04 の 3.10 が優先する」と書く（plan レビューの修正のときに書いた。plan レビューの合格のコミットに含める）
- 実装の手順の中で、その手順で変えた値をその都度 `DESIGN.md` に反映する（CLAUDE.md の「DESIGN.md に従う」と食い違う期間を作らないため）
  - 手順9〜10：4（余白・角丸を `app-sizes.ts` の定数の表にする）、3（`tick`）、5（部品の一覧に `app-sizes.ts`）
  - 手順11：5（平均のカードが `AppCard` を使わない、の記述を消す）、3（目盛りの直書きの記述を消す）
  - 手順12：2（ESLint で禁止したこと）
  - 手順13：2（`text` のダークの値）
  - 手順14：1（基準3を「隣り合う色は、明るさの差か、区切り（すき間）で分ける」に直す。採った値では明るさの近い区間があり、すき間で分けるため）、2（ステージの5色、`surfaceMuted` の使う場所から「横棒の下地」を消す）、5（横棒のすき間）
  - 手順15：2（`primary`・`chartBar` の値）
  - 手順16：1・5（昨夜のカード）
  - 手順17：2（配色の設定で選べること）
  - 最後の手順：冒頭の「3.10 が優先する」を消し、6・7（評価と案）は「2026-12-02 に採用、設計書 04 の 3.10」と書いて、元の値の評価として残す

#### 3.10.9 自分で決めたこと（2026-12-02）
- 定数のファイル名 `app-sizes.ts` と、名前 `space.xxs`〜`space.xl`・`radius.sm`〜`radius.lg`
- 寄せる向き：6 は 8 へ、20 は 24 へ（3.10.2 の理由）、5・6 の角丸は 8 へ
- 琥珀色の値（ライト `#9A5800`、ダーク `#FFB84D`）：U12-2 の 4.5 以上を保てる範囲で選んだ。ライトはこれより明るいと `surfaceMuted` の上の文字が 4.5 を割る（例 `#A15C00` は 4.48）
- 昨夜のカードの文言（「昨夜」「今朝の睡眠はまだ届いていません」「リングのアプリで同期したあと、下に引いて更新してください」）と、読み取りの失敗の扱い（一覧と同じ失敗にまとめる）
- （plan レビューで確認、人間が了承）主睡眠はその帰属日でいちばん長い睡眠（01 の決まり）なので、前夜の分がまだ届かず今日の昼寝だけが同期されていると、昼寝が「昨夜」として出る。寝起きに開く前提では今日の昼寝が先に届くことはまれで、カードに就寝〜起床の時刻も出るので気づける。判定は足さない
- 設定の画面の文言・並び、設定の機能フォルダ名 `app-settings`、テーブル名 `app_settings`、保存の失敗のときは選択を変えないこと
- （plan レビューで確認、人間が了承）今選んでいる項目をもう一度押したときも保存し直す。ESLint で余白の数字を止めず、人の目のレビューで守る。要件の配色の選択は、非機能要件ではなく機能の節「3. 画面の設定」に置く
- 横線の位置の定数の名前（`CHART_BAR_GRID_HOURS`・`CHART_AXIS_GRID_HOURS`）と、時間の単位への変換を描画の部品の中に置くこと（受け取る値・集計は分のまま）
- （plan レビューで確認、人間が決定）変換を純粋関数 `chartScaleOf` にして、受け口層の別ファイル `sleep-record-chart-scale.ts` に置くこと（描画の部品のファイルに置く案と比べ、1ファイル1責務のため。サービス層に置くと描画の部品からサービスを直接呼ぶことになるため置かない）。`nice()` で広がらないことは d3-scale を Jest に読み込めないため単体テストにせず、実機で見ること。U18（横線の位置の定数が等しい間隔）は、定数を変えたときの見張りとして残すこと（人間が決定）
- `chartGrid` の値（ライト `#BEC4DA`、ダーク `#414C84`）：`surface` とのコントラスト比がライト 1.74・ダーク 1.92。直す前にライトで見えていた線（`victory-native` の既定、黒の不透明度25%。白との比 1.84）と同じくらいの濃さにした。線は文字でも意味を持つ色の部品でもない目安の線なので、U12-2（4.5）・U12-4（3）の対象にしない。線の太さは `victory-native` の既定（`StyleSheet.hairlineWidth`）のまま
- （plan レビューで確認、人間が決定）配色の設定は新しい機能フォルダとテーブルを作るが、新しい設計書（06）に分けず、04 の修正（案D）として入れる。案A〜E を1つの決定として決め、順番も 3.10 でまとめて決めたため

#### 3.10.10 実機で確かめること（3.9 に足す）
- 新しい配色（琥珀色の差し色・ステージの色・ダークの文字）を、ライト・ダークの両方で、暗い部屋で見る
- 設定で「常にダーク」「常にライト」を選ぶと、全画面・ヘッダー・タブ（iOS 26 の Liquid Glass を含む）・時刻ピッカーの色が切り替わること。「端末の設定に合わせる」に戻すと OS の設定に戻ること。アプリを再起動しても選んだ配色で始まり、起動時に別の配色が一瞬出ないこと（Expo Go の画面確認モードでも確かめる）
- 4つのタブが並ぶこと（ラベル・アイコン）
- 昨夜のカードの大きな数字が、開いてすぐ目に入ること。狭い画面・大きな文字サイズで切れないこと
- 平均のカードの内側の余白を 16 にしたあと、狭い画面で値（`number`）が折り返さないこと
- 色の丸・横棒の角丸を 8 にしても、円・今の形のままであること
- 目盛りの列の間を 24 にしたあと、目盛りと日付の文字の位置がグラフとずれないこと
- 推移のグラフの横線が、ライト・ダークの両方で見え（まぶしくなく）、上のグラフは 0・4・8・12時間、下のグラフは 18:00・0:00・6:00・12:00・18:00 の文字の中央の高さにあること（週・月の両方。上端・下端の線は、文字の列を `space-between` で並べているため、文字の高さの半分（約6）までずれてよい）。12時間ちょうどの棒の上端が「12時間」の横線に届くこと（直す前は約1割低かった）。上端・下端の横線が、中の線と同じくらいの濃さで見えること。2つのグラフの間のすき間（24）を押しても日ごとのボタンが反応し、日付の文字の位置が下のグラフの下に揃ったままであること（3.10.11）

#### 3.10.11 推移のグラフの横線と縦の範囲（2026-12-02、手順19の実機確認で見つけた）
- 見つけたこと（`victory-native` 42.0.1・d3-scale 4.0.3 のソースと計算で確かめた）
  - 推移のグラフ（週・月）の横線は、こちらで描いたものではなく、`CartesianChart` が既定で描く縦軸の目盛りの線だった。`yAxis` を渡さなくても縦軸が1本作られ、線の色は既定の黒の不透明度25%（`hsla(0, 0%, 0%, 0.25)`）で、ダークの `surface` の上ではほとんど見えない。フォントを渡していないので数字は出ない
  - `CartesianChart` は縦の範囲を必ず切りのよい値まで広げる（`transformInputData.ts` が `makeScale` を `isNice: true` で呼び、`makeScale.ts` で `scale.nice()`。`domain.y` を渡しても止まらない）。上のグラフは 0〜720分 → 0〜800分、下のグラフは 0〜1440分 → 0〜1600分 になり、**棒・帯が本来より約1割低く縮んで描かれていた**（02 から。12時間の棒は「12時間」の文字の高さに届かない）。横線はその広げた範囲の既定の目盛り（上は 0・200・400・600・800分、下は 0・500・1000・1500分）で、画面の左の目盛りの文字（`BAR_TICKS`・`BAND_TICKS`）と合っていない
  - 目盛りの文字の2つの列の間は `space.xl`（24）だが、描画の部品の2つのグラフの間にはすき間がなく、下のグラフの文字はグラフより24下にずれていた（02 から。02 では 20）
- 直し方（2026-12-02 に人間が比較を見て決定。横線：目盛りに合わせ、専用の色（ほかの案は「`border` の色を使う」「横線を消す」）。縦の範囲：部品の中で時間の単位にする（ほかの案は「集計から時間の単位にする」「今回は横線だけ」）。文字のずれ：グラフの間に24のすき間（ほかの案は「文字の列の間をなくす」「今回は直さない」））
  - 配色に役割 `chartGrid` を足す（3.10.4 の表）
  - `src/features/sleep-record/sleep-record.types.ts` に横線の位置の定数を足す（時間の単位）：棒のグラフ `CHART_BAR_GRID_HOURS`（`[0, 4, 8, 12]`。目盛りの文字 0・4・8・12時間の位置）、帯のグラフ `CHART_AXIS_GRID_HOURS`（`[0, 6, 12, 18, 24]`。18:00・0:00・6:00・12:00・18:00 の位置。帯のグラフは上下を反転して描くが、この並びは反転しても同じ位置になる）
  - `src/features/sleep-record/sleep-record-chart-scale.ts`（新規。受け口層の純粋な関数だけのファイル。React・`victory-native` に依存しない）：`chartScaleOf(bars, bands, gridColor)` を置く。描画の部品が受け取った値（分の単位）から、`CartesianChart` に渡す値（時間の単位）を作る
    - 棒：`data` は `{ index, hours }`（`bars` の分を60で割る。`null` は 0。丸めない）、`domainY` は `[0, CHART_BAR_MAX_MINUTES / 60]`（0〜12）
    - 帯：`data` は `{ index, from, to }`（`bands` の `from`・`to` を60で割る。`null` の日は 0・0。丸めない。`CartesianChart` が日の横の位置を決めるためだけに使う）、`rects` は日ごとの `{ top, bottom } | null`（上下を反転した時間の単位：`top` は `CHART_AXIS_MINUTES / 60 - from / 60`、`bottom` は `CHART_AXIS_MINUTES / 60 - to / 60`。帯のない日は `null` のまま）、`domainY` は `[0, CHART_AXIS_MINUTES / 60]`（0〜24）
    - `yAxis`：`[{ tickValues: <横線の位置の定数>, tickCount: <その定数>.length, lineColor: gridColor }]`（`tickCount` を定数の長さから作るのは、`tickValues` が `tickCount`（既定5）より多いと黙って間引かれるため）
    - 上限を超える値は切らずにそのまま割る（上限で切るのは集計のサービスの役目。02 の 3.3）
    - `bars` と `bands` は同じ長さ（日数）で渡る前提（集計のサービスが日ごとに両方を返す。02 の 3.3）。長さの違いは扱わない
  - `src/features/sleep-record/sleep-record-chart-canvas.tsx`
    - 受け取る値（props の `bars`・`bands`）は今のまま分の単位。props に `gridColor`（配色の `chartGrid`）を足す
    - `chartScaleOf` の結果を、`CartesianChart` の `data`・`domain.y`・`yAxis` と、帯の `Rect`（`rects` が `null` でない日だけ描く。`y` は `yScale(top)`、高さは `yScale(bottom) - yScale(top)`）に渡すだけにする。フォントは渡さない（数字は今のとおり画面の目盛りの文字で出す）
    - 2つのグラフの間に `space.xl` のすき間を入れ、目盛りの文字の列（列の間 `space.xl`）とそろえる
    - 0〜12・0〜24 は `nice()` で広がらない（d3-scale 4.0.3 を node で動かして確かめた。`nice()` をかけると 0〜720 は 0〜800、0〜1440 は 0〜1600 に広がるが、0〜12・0〜24 は変わらない）。Jest では確かめず（`d3-scale` は ESM だけのパッケージで、今の Jest の設定では読み込めないため）、実機で 12時間の棒が「12時間」の横線に届くことで見る（3.10.10）
  - `src/features/sleep-record/sleep-record-chart-screen.tsx`：`gridColor={colors.chartGrid}` を渡す
  - `tests/setup/native-render-mocks.js`：`victory-native` の `CartesianChart` の差し替えを、props を持たない空の `View` を1つ描く名前付きの部品にする（I14-9 で、描かれた `View` から Fiber をたどって `CartesianChart` が受け取った props を読むため。グラフの絵を描かないことは変えない。`Bar` と Skia の `Rect` は今のまま何も描かない）
  - `DESIGN.md`：2 の表に `chartGrid` を足し、見やすさの決まり（3:1）の対象外であることを書く
- 目盛りの文字（`BAR_TICKS`・`BAND_TICKS`）を定数から作る直しは、02 の TODO ③のまま今回はしない（文字は変えない）
- testing.md の「差し替えた部品に渡す値は、純粋関数の単体テストで確かめる」に合わせ、値の作り方は `chartScaleOf` の単体テスト（U19）で確かめる。描画の部品が `chartScaleOf` の結果を `CartesianChart` に渡していること（今回直す縮みの本体）は、I14-9 で差し替えの部品が受け取った props を読んで守る。描いた絵（棒の高さ・横線の見え方）と帯の `Rect` の位置は、差し替えの部品が子を描かないため実機で見る（3.10.10）
- 横線は `victory-native` がグラフの範囲で切り取って描く（`YAxis.tsx` の `clip`）。範囲を 0〜12・0〜24 ちょうどにするので、上端・下端の線は太さの半分が切れて薄く見えるおそれがある。実機で見て（3.10.10）、薄ければ、そのときに直し方を人間と決める（`domainPadding` で余白を取る案は、余白を足したあとに `nice()` がかかって範囲が広がり、縮みが戻るので使えない）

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
- （3.10）`tests/unit/lib/ui/app-theme.test.ts`：配色の16の値をテストの中に直書きしているので、T010・T011（`themeOf` の配色）・T014・T015（`navigationThemeOf` の `primary`・`text`）は、手順13〜15 で値を変えると落ちる。各手順で先に期待値を 3.10.4 の新しい値に直し（Red）、`app-theme.ts` を直す（Green）。U12-2（T013）は組み合わせの決まりを変えないので、新しい値でそのまま通る
- （3.10）一覧の中間テスト（`sleep-record-list-screen.test.tsx` など）：時刻を固定した「今日」に帰属日が今日の睡眠があると、昨夜のカードと日ごとの行に同じ睡眠時間・時刻の文字が出て、`getByText`・`findByText` が2つに当たる。当たるテストは、一覧の `testID`（`sleep-record-list`）を `within` で囲んで探すように直す。シード S の既定の今（11/25 12:00）では 11/25 の睡眠があるので当たりうる。手順で全テストを走らせて洗い出す
- （3.10）一覧の行を `getAllByTestId('sleep-record-row')[0]` で押すテスト：昨夜のカードには別の `testID`（`sleep-record-last-night`）を付けるので変わらない
- （3.10）詳細の中間テスト（`sleep-record-detail-screen.test.tsx`）：内訳の文字の組み立てを `formatBreakdown` に移しても文字は同じなので変わらない見込み。横棒の区間の `testID` も変えない
- （3.10）推移の中間テスト（`sleep-record-chart-screen.test.tsx`）：平均のカードは読み上げの文字（`getByLabelText`）で探しているので、`AppCard` にしても変わらない見込み。T093・T094（I14-5。描画の部品に渡る棒・帯の色）は `chartBar` の値（ライト `#4F5BD5`、ダーク `#8FA2FF`）を直書きしているので、手順15 で先に期待値を琥珀色（`#9A5800`・`#FFB84D`）に直し（Red）、`app-theme.ts` を直す（Green）
- （3.10.11）`tests/unit/lib/ui/app-theme.test.ts` の T010・T011（配色の値）：`chartGrid` が増えるので、先に期待値に足し（Red）、`app-theme.ts` を直す（Green）。T013（U12-2）・U12-4 は組み合わせ・対象を変えないので通ったまま
- （3.10.11）`tests/setup/native-render-mocks.js`：差し替えの `CartesianChart` が空の `View` を1つ描くようになる。props のない `View` なので、文字・読み上げの文字・`testID` で探す既存のテストには当たらない見込み。要素の数を数えるテストがあれば、手順20で全テストを走らせて洗い出す
- （3.10.11）`sleep-record-chart-screen.test.tsx` の T093・T094（I14-5）：期待に `gridColor` を足す（Red）→ 描画の部品と画面を直す（Green）。描画の部品の props（`bars`・`bands`）は分のままなので、ほかの既存のテスト（02 の I6-11 など）は変わらない
- （3.10）タブの中間テスト（`tests/integration/app/app-tabs.test.tsx`）：タブが4つになっても、既存の項目は `router.navigate` で移るので変わらない見込み
- （3.10）DB を使う中間テスト：テスト用DBに新しいマイグレーションが当たる（`app_settings` が増えるだけ）。睡眠のテーブルには触れないので変わらない見込み
- （3.10）`tests/integration/helpers/load-app.ts` の `warmUpApp`：`(settings)/_layout`・`(settings)/settings` を読み込むパスに足す。`tests/integration/helpers/test-db.ts`：Drizzle のスキーマに `app-settings.schema.ts` を足す
- （3.10）起動前にテスト用DBを閉じる既存の中間テスト（例：`app-tabs.test.tsx` の DB の読み取りの失敗、各画面の読み取りの失敗）：起動時の設定の読み込みも失敗し、`appSettings.loadColorScheme` の `logger.error` が1回増える。ログの数・エラー監視の呼ばれた回数を確かめているテストは、その分を足すか、名前で絞って数えるように直す。どのテストが当たるかは手順17で全テストを走らせて洗い出す
- （3.10）E2E：`sleep-flow.yaml` の `assertVisible: ${output.latestTotal}`・`${output.latestTime}` は、最新日が今日なら昨夜のカードにも出るが、`assertVisible` は1つ見えれば通るので変わらない見込み。昨夜のカードの睡眠時間は主睡眠だけなので、昼寝がある日は行の合計と違う（シードの最新日に昼寝があるかは最初の実行で確かめる）。`tapOn: 記録` はタブの「記録」のまま（「設定」のタブが増えても当たらない）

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
- （3.10）U12-4 色の部品の見やすさ：ライト・ダークとも、ステージの5色・`chartBar`・`chartBand` と `surface` のコントラスト比が 3 以上（U12-2 と同じ計算）。今の値ではライトの `stageAwake`・`stageUnspecified` で落ちる（Red）
- （3.10）U12-2 は組み合わせを変えず、新しい値で 4.5 以上のまま（新しい値で計算した最小：ライト 4.81、ダーク 6.21）
- （3.10）U16 内訳の整形（`sleep-record-format.service.ts` の `formatBreakdown`）
  - U16-1 内訳の行を、今の詳細の文字（「深い 1時間30分 20%」）と分の組 `{ stage, label, minutes }` にする（シード S の 11/25 の4行と同じ文字）。並びは受け取った順のまま
  - U16-2 `null`（ステージなし）と `[]`（ステージありで出す行がない）は、どちらも `null`（「ステージ情報なし」）
- （3.10）U17 ESLint の色の禁止（`eslint.config.js`。ESLint の `ESLint` クラスの `lintText` で、実際の設定を読み込んで確かめる）
  - U17-1 `src/features/sleep-record/x.tsx` として `'#fff'`・`'#ffff'`（4桁）・`'#4F5BD5'`・`'#4F5BD580'`・`'rgb(0, 0, 0)'`・`'RGBA(0,0,0,0.5)'`・`'hsl(0, 0%, 0%)'`・テンプレート文字列 `` `1px solid #fff` ``・JSX の属性 `<View color="#fff" />` を1つずつ書くと、それぞれ `no-restricted-syntax` のエラーが1つ出る。`src/features/sleep-record/x.ts`（`.ts`）に `'#fff'` を書いてもエラーになる
  - U17-2 例外の境界：同じ内容を `src/lib/ui/app-theme.ts` として渡すとエラーが出ない。同じフォルダの `src/lib/ui/app-card.tsx` として渡すとエラーが出る（例外は1ファイルだけ）
  - U17-3 境界：`'#12'`（2桁）・`'#12345'`（5桁）・`'#ggg'`（16進でない）・`'transparent'`・`padding: 16`・`'見出し #1'`・テンプレート文字列 `` `見出し #1` ``・`` `#${n}` `` はエラーにならない
  - U17-4 既存の `no-console` は `src/` で今のままエラーになる（設定を足しても消えない）
  - （U17-4 と、U12-4 のうち `chartBar`・`chartBand` は、今の作りでも通る。テストリストを作るときに「Red にならない。変わらないことを守るテスト」と明記する）

- （3.10.11）U18 横線の位置の定数（`sleep-record.types.ts`）：`CHART_BAR_GRID_HOURS` は 0 から `CHART_BAR_MAX_MINUTES / 60` まで、`CHART_AXIS_GRID_HOURS` は 0 から `CHART_AXIS_MINUTES / 60` まで、等しい間隔で増える（定数を変えたときの見張り）。本数が目盛りの文字の数と同じことは、文字が画面の中の定数なので実機で見る（02 の TODO ③）
- （3.10.11）U19 描画の縮尺（`sleep-record-chart-scale.ts` の `chartScaleOf`）
  - 棒：720分 → 12、0分 → 0、`null` → 0、割り切れない 415分 → 415/60（丸めない）、上限を超える 750分 → 12.5（切らない）。`index` は日の順のまま。`domainY` は `[0, 12]`
  - 帯：`from` 0・`to` 1440 → `data` 0・24、`rects` `{ top: 24, bottom: 0 }`。`from` 300・`to` 766 → `data` 5・766/60（丸めない）、`rects` `{ top: 19, bottom: 24 - 766 / 60 }`。`null` の日 → `data` 0・0、`rects` `null`。上限を超える `from` 0・`to` 1500 → `data` 0・25、`rects` `{ top: 24, bottom: -1 }`（切らない）。`domainY` は `[0, 24]`
  - `yAxis`：棒は `[{ tickValues: [0, 4, 8, 12], tickCount: 4, lineColor: <渡した色> }]`、帯は `[{ tickValues: [0, 6, 12, 18, 24], tickCount: 5, lineColor: <渡した色> }]`
  - 日数 0（`bars`・`bands` が空）：`data`・`rects` は空、`domainY` と `yAxis` は同じ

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
  - （3.10.11）横線の色の props `gridColor` も、配色の `chartGrid` になる（ダークの設定ではダークの値）
  - I14-6 一覧に「週・月の推移」ボタンが出ない（読み込み中・連携の案内あり・睡眠0件・行あり・一覧の読み取りの失敗のどれでも）
  - I14-7 共通の部品：ボタンと押せるカードは、押すと `onPress` が呼ばれ、役割が `button`。`disabled` のときは押しても `onPress` が呼ばれず、読み上げの状態が `disabled`
  - （3.10.11）I14-9 描画の部品が `CartesianChart`（差し替えの部品）に渡す値：`/chart` で開き、差し替えの部品が描く空の `View` から Fiber をたどって2つの `CartesianChart` の props を集め、`yKeys`（`['hours']` と `['from', 'to']`）で棒と帯を見分ける（並びの順・入れ子に依存しない）。棒は `domain.y` が `[0, 12]`・`data` の `hours` が画面の日ごとの睡眠時間の60分の1・`yAxis` の `tickValues` が `[0, 4, 8, 12]`、帯は `domain.y` が `[0, 24]`・`data` の `from`・`to` が `bands` の60分の1（`null` は 0・0）・`yAxis` の `tickValues` が `[0, 6, 12, 18, 24]`。`lineColor` はライト・ダークの `chartGrid`。直す前は `domain.y` が分の `[0, 720]`・`[0, 1440]` で `yAxis` がないので落ちる
- （3.10）I17 一覧の昨夜のカード（`sleep-record-list-screen.test.tsx` に足す。`renderRouter` で `/` を開く。I17-7・I17-7b だけは、01 の T162 と同じく一覧の画面の部品を直接描画する（同期の部品を通さず、同期が DB に書いて失敗することがないため））
  - I17-1 今が 11/25 12:00 で、シード S の 11/25 の主睡眠があるとき：`testID` `sleep-record-last-night` のカードの読み上げの文字が「昨夜 ＜主睡眠の睡眠時間＞ ＜就寝〜起床＞」（詳細の画面の大きな数字・時刻と同じ文字）。役割は `button`。ステージの横棒の区間（`sleep-record-stage-segment-<ステージ>`）がカードの中に4つ（深い・浅い・REM・覚醒の順）
  - I17-2 I17-1 のカードを押すと `/sleep/2026-11-25` へ移る
  - I17-3 今朝の分がない（今が 11/26 12:00。11/26 の睡眠はない）：カードの読み上げの文字が「昨夜 今朝の睡眠はまだ届いていません。リングのアプリで同期したあと、下に引いて更新してください」と完全に一致し、役割 `button` ではない（押しても移らない）。11/25 の数字はカードに出ない
  - I17-4 主睡眠にステージがない日が今日：カードに睡眠時間は出て、横棒の区間は出ない
  - I17-4b 主睡眠にステージはあるが、どれも1分未満で内訳の行がない日が今日（`breakdown` が `[]`）：カードに睡眠時間は出て、横棒の区間は出ない
  - I17-5 昼寝がある日が今日：カードの睡眠時間は主睡眠だけ（行の合計とは違う文字）
  - I17-6 睡眠が1件もない：カードを出さない（`sleep-record-last-night` がない）。今の連携・データなしの案内は今のまま
  - I17-7 一覧の読み取りの失敗（テスト用DBを閉じる）：カードを出さず、今の「睡眠データを読み込めませんでした」と「再試行」が出る
  - I17-7b 要約は読めて今日の詳細だけが読めない（今が 11/25 12:00。一覧の画面の部品を直接描画するので同期は動かない。描画の前にテスト用DBの `sqlite` で `DROP TABLE sleep_stages` する。要約はセッションのテーブルだけを読み、詳細はステージのテーブルも読むため）：カードを出さず、「睡眠データを読み込めませんでした」と「再試行」が出て、日ごとの行も出ない。`logger.error` は `sleepRecord.loadDetail` が1回で、`sleepRecord.loadList` は出ない
  - I17-8 日付の境目：今が 11/25 23:59 で 11/25 の睡眠があるとき「昨夜」のカード（I17-1 の文字）。時計を 11/26 0:00 に進めて別のタブへ移って戻ると、「今朝の睡眠はまだ届いていません」に変わる
  - I17-9 同期で今日の睡眠が届く：最初は「まだ届いていません」、ヘルスケアの偽物に今日の睡眠を足して下に引いて更新すると、カードに今日の睡眠時間が出る（版番号が上がったときの読み直し）
  - I17-10 アラームの入口は、カードが「出ない」（睡眠0件。一覧の行の読み取りは描画の中で終わるので、行の「読み込み中」の状態はない）から「出る」（同期で睡眠が届く）に変わっても作り直されない（入口の読み取り（アラームのライブラリの偽物の `getAlarmOccurrencesAsync`）が起動時の1回のまま）
- （3.10）I16 配色の設定（新規 `tests/integration/features/app-settings/app-settings-screen.test.tsx`。`renderRouter` で実際の `src/app/` を読み込み、`router.navigate('/settings')` で開く。`Appearance.setColorScheme` は差し替えず、`jest.spyOn` で呼ばれた引数を記録するだけにする（本物のまま呼ぶ。Jest の React Native ではネイティブの Appearance がなく、本物の `setColorScheme` は何もしないため、モックの扱いにならない。渡したあとの画面の色は実機で確かめる（3.10.10））
  - I16-1 行がない（初めての起動）：起動時に `Appearance.setColorScheme('auto')` が1回呼ばれる。設定の画面で「端末の設定に合わせる」が選択中（`selected`）、ほかの2つは選択中でない
  - I16-2 「常にダーク」を押す：DB の `app_settings` の `color_scheme` が `'dark'` になり、`Appearance.setColorScheme('dark')` が呼ばれ、「常にダーク」が選択中になる。続けて「常にライト」→ `'light'`、「端末の設定に合わせる」→ `'auto'`（DB の行は1行のまま）
  - I16-3 再起動：DB に `'dark'` を入れてから起動すると、最初の画面（一覧）が描かれる前に `Appearance.setColorScheme('dark')` が呼ばれる（呼ばれた時点で一覧の文字がまだ描かれていない）
  - I16-4 保存の失敗（起動したあと、テスト用DBの `sqlite` で `DROP TABLE app_settings` する。テスト用DBはマイグレーションを起動前に当てているので、アプリの `MigrationGate` は作り直さない。DB への入力データの差し替えで、testing.md の境界の範囲）：「常にダーク」を押すと「設定を保存できませんでした」の失敗のカードが出て、選択中は「端末の設定に合わせる」のまま、`Appearance.setColorScheme('dark')` は呼ばれない。`logger.error` の `appSettings.saveColorScheme` が1回出る。続けて `app_settings` をマイグレーションと同じ形で作り直してから押すと保存でき、失敗のカードが消え、「常にダーク」が選択中になる
  - I16-5 読み込みの失敗（起動の前に、テスト用DBの `sqlite` で `DROP TABLE app_settings` する。睡眠のテーブルは残すので一覧の読み取りは成功する）：起動は止まらず、一覧の行（シード S の日付）が出る。`Appearance.setColorScheme('auto')` が呼ばれ、設定の画面に「設定を読み込めなかったため、端末の設定に合わせています」が出て、「端末の設定に合わせる」が選択中。`logger.error` の `appSettings.loadColorScheme` が1回出る。続けて `app_settings` を作り直して「常にダーク」を押すと、保存でき、読み込みの失敗の案内が消え、「常にダーク」が選択中になる
  - I16-5b 読み込みも保存も失敗する（起動の前に `DROP TABLE app_settings` し、作り直さずに「常にダーク」を押す）：読み込みの失敗の案内「設定を読み込めなかったため、端末の設定に合わせています」と、失敗のカード「設定を保存できませんでした」の両方が出る。選択中は「端末の設定に合わせる」のまま、`Appearance.setColorScheme('dark')` は呼ばれない。`logger.error` は `appSettings.loadColorScheme`・`appSettings.saveColorScheme` が1回ずつ
  - I16-8 今選んでいる項目をもう一度押す：DB が `'dark'` の状態で起動して「常にダーク」を押すと、DB は `'dark'` の1行のままで、失敗のカードは出ない。続けて `DROP TABLE app_settings` してから「常にダーク」を押すと、「設定を保存できませんでした」が出る（同じ値でも保存し直すことの確かめ）。`app_settings` を作り直して「常にダーク」を押すと、失敗のカードが消える
  - I16-6 値域の守り（`tests/integration/features/app-settings/app-settings.schema.test.ts` に置く。対象がテーブル定義のため）：テスト用DBに SQL で `color_scheme = 'sepia'` を入れようとすると CHECK の違反で失敗する。`id = 2` の行も入れられない
  - I16-7 タブに戻っても選択は残る：「常にダーク」を選んで一覧へ移り、設定に戻ると「常にダーク」が選択中のまま

### E2E（`tests/e2e/`、Maestro。コンテナ内では実行しない。Android のみ）
- E4（直し）：タブの「推移」を押してグラフを開き、日を押すと詳細が出る
- E5・E6（直し）：入口を `id: smart-alarm-entry` で待って押す（`subflows/clear-alarm.yaml` を含む）。アラームの画面から一覧へは、タブの「記録」を押して戻る

- （3.10）E7 配色の設定（新規 `tests/e2e/settings-flow.yaml`、Android）：フローの冒頭で、タブの「設定」を押して「端末の設定に合わせる」を押す準備をする（前の実行が途中で失敗して「常にダーク」が残っていても、同じ状態から始めるため。testing.md の冒頭の準備）。「常にダーク」を押すと選択中になる。アプリを止めて起動し直し、設定のタブで「常にダーク」が選択中のまま。最後に「端末の設定に合わせる」に戻す（後始末）。色そのものは 3.10.10 の実機で見る

### テストの対象外
- 色・角丸・余白・文字の大きさ・アイコンの絵：Jest では描いた見た目を確かめない（testing.md の「スタイルに依存しない」）。配色の値と見やすさは U12 で守り、見た目は 3.9 の実機の確認で目で見る
- （3.10）余白・角丸の定数への置き換え・平均のカードの `AppCard` 化・`tick`：見た目だけの変更で、値はスタイルなので確かめない。動きが変わらないことは既存のテストが守る。`app-sizes.ts` の値そのものを並べて確かめるテストは書かない（値を写すだけで何も守らないため）
- （3.10）`Appearance.setColorScheme` のあとに `useColorScheme()` が上書きを返し、画面の色が変わること：Jest の React Native ではネイティブの Appearance がなく上書きが反映されないため、実機で確かめる（3.10.10）。Jest では呼ばれた引数までを確かめる
- （3.10）昨夜のカードがアラームの入口より上にあること：並びは構造なので確かめない（画面の構成は後で変わる前提）。実機で見る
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
- （3.10）U12-4：`tests/unit/lib/ui/app-theme.test.ts`（既存に足す）。U16：`tests/unit/features/sleep-record/sleep-record-format.service.test.ts`（既存に足す）。U17：`tests/unit/eslint.config.test.ts`（新規。対象の `eslint.config.js` の名前に合わせる。ESLint の `ESLint` クラスを動かすため、ファイルの先頭で `@jest-environment node` を指定する）。I17：`tests/integration/features/sleep-record/sleep-record-list-screen.test.tsx`（既存に足す）。I16（I16-6 を除く）：`tests/integration/features/app-settings/app-settings-screen.test.tsx`（新規）。I16-6：`tests/integration/features/app-settings/app-settings.schema.test.ts`（新規）。E7：`tests/e2e/settings-flow.yaml`（新規）
- （3.10.11）U18：`tests/unit/features/sleep-record/sleep-record.types.test.ts`（新規。対象の `sleep-record.types.ts` の名前に合わせる）。U19：`tests/unit/features/sleep-record/sleep-record-chart-scale.test.ts`（新規）。I14-9：`tests/integration/features/sleep-record/sleep-record-chart-screen.test.tsx`（既存に足す）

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

（3.10 の修正。番号は続きにする。2026-12-02 に人間が順番を決めた：定数化・置き換え・ESLint を先に済ませ、そのあと案B → 案A → 案C → 案E → 案D。手順ごとに、全テスト・`npm run lint`・`npx tsc --noEmit` が通ることを確かめ、3.10.8 のその手順の分の `DESIGN.md` を直してコミットする）
9. 余白・角丸の定数：`src/lib/ui/app-sizes.ts` を作る（3.10.2。テストは書かない）
10. 共通の部品の置き換え：`src/lib/ui/app-card.tsx`・`app-button.tsx`（6 → 8）・`app-notice.tsx`、`src/lib/migration-gate.tsx` を定数にする。`app-text.tsx` に `tick` を足す。手順9と合わせて1つのコミット
11. 画面の置き換え（1画面ずつコミット）：推移 `sleep-record-chart-screen.tsx`（平均のカードを `AppCard` に、`tick`、20 → 24）→ 一覧 `sleep-record-list-screen.tsx` → 詳細 `sleep-record-detail-screen.tsx`・`sleep-record-stage-bar.tsx`（5・6 → 8）→ アラーム `smart-alarm-screen.tsx`（6 → 8）・`smart-alarm-entry.tsx`
12. ESLint：U17 → `eslint.config.js`
13. 案B：T010・T015 の期待値のダークの `text` を新しい値に直す（Red）→ `app-theme.ts` のダークの `text` を変える（Green。U12-2 が通ったままを確かめる）
14. 案A：U12-4 と、T010・T011 の期待値のステージの5色を新しい値に直す（Red）→ `app-theme.ts` のステージの5色を変える（U12-4 のうちステージの色が Green。`chartBar`・`chartBand` は今の値でも 3 以上なので通る）→ 横棒のすき間と下地（`sleep-record-stage-bar.tsx`）
15. 案C：T010・T011・T014・T015・T093・T094 の期待値の `primary`・`chartBar` を琥珀色に直す（Red）→ `app-theme.ts` の `primary`・`chartBar` を琥珀色にする（Green。U12-2・U12-4 が通ったままを確かめる）
16. 案E：U16 → `formatBreakdown` を足し、`use-sleep-record-detail.ts` から使う（詳細の既存のテストが通ったまま）→ I17 → `use-sleep-record-list.ts` の `lastNight`、`sleep-record-last-night-card.tsx`、`sleep-record-list-screen.tsx`。4 の「同じ文字が2つに当たる」テストを直す
17. 案D：I16-6 → `app-settings.schema.ts`・`src/lib/db.ts`・`npx drizzle-kit generate` → I16-1〜I16-5・I16-5b・I16-7・I16-8 → repository・service・store・`app-settings-color-scheme-provider.tsx`・`use-app-settings.ts`・`app-settings-screen.tsx`・`src/app/(settings)/`・`src/app/_layout.tsx`、テストの補助（`tests/integration/helpers/test-db.ts` の Drizzle のスキーマに `app-settings.schema.ts` を足す、`tests/integration/helpers/load-app.ts` の `warmUpApp` に `(settings)/_layout`・`(settings)/settings` を足す。どちらも I16 の Red の前に済ませる） → E7 のフローを足す（実行はエミュレータのある環境で行う）
18. `DESIGN.md` の冒頭の「3.10 が優先する」を消し、6・7 を 3.10.8 の最後の手順のとおり直す
19. 人間が実機・Expo Go で 3.10.10 を見る（途中で横線の問題を見つけ、20・21 を足した）
20. 横線と縦の範囲（3.10.11）：T300（Red）→ `app-theme.ts` に `chartGrid`（Green）→ T301（Red）→ `sleep-record.types.ts` の定数（Green）→ T302・T303（Red）→ `sleep-record-chart-scale.ts` の `chartScaleOf`（Green）→ `native-render-mocks.js` の差し替え → T304（全件通ったまま）→ T305・T306（Red）→ `sleep-record-chart-canvas.tsx`（`chartScaleOf` の結果を渡す・`gridColor`・グラフの間のすき間）と `sleep-record-chart-screen.tsx` の `gridColor`（Green）→ `DESIGN.md` の 2 の表 → T307
21. 人間が実機・Expo Go で、横線と 19 の残りの項目を見る

## 7. コミット前テスト実行
- `npm test`（単体・中間）
- `npm run lint`
- `npx tsc --noEmit`
- `npx drizzle-kit generate` を実行して、`drizzle/` に差分が出ないこと（3.10 の修正では手順17で `app_settings` のマイグレーションを1つ作る。そのあとに実行して、さらに差分が出ないこと）
- `npx expo export --platform android` と `--platform ios` で本体の JS をまとめられること
- E2E（`maestro test --include-tags=android tests/e2e`）は、エミュレータのある環境で、マージ前に実行できる環境があれば実行する。実行できなかった場合は PR 本文にその旨を書く

## 8. スコープ外
- アプリのアイコン・起動画面（スプラッシュ）の見た目
- 独自の書体
- アニメーション（画面の切り替えの既定の動き以外）
- ~~配色をアプリの中で選ぶ設定（OS の設定に従うだけ）~~（3.10 の修正で作る）
- ~~タブの数を増やす・設定画面を作る~~（3.10 の修正で「設定」のタブと配色の設定の画面を作る。配色のほかの設定は作らない）
- （3.10）配色の設定以外の設定（アラームの音・通知など）
- （3.10）時刻で配色を自動で切り替える（夜だけダークなど）
- （3.10）昨夜のカードに内訳の行・昼寝を出す（詳細で見る）
- グラフの絵の描き方の変更（色以外。棒・帯の形・目盛りの位置は 02 のまま）。例外：3.10.11 の横線・縦の範囲（時間の単位）・2つのグラフの間のすき間
- 読み上げの文字・案内やボタンの文言・出す条件の変更（01〜03 の設計書のまま。例外は 3.1 の「タブに戻ったとき」：就寝予定・起きたい時刻がタブを行き来しても残ること、戻ったときに読み直すこと）。見た目のために足すもの（タブのラベル「記録」「推移」「アラーム」、ヘッダーの見出し、詳細の日付の見出しと「昼寝」の見出し、平均のカードの小さな名前「平均睡眠」「就寝」「起床」（読み上げは今の「平均 …」のまま）、候補の説明の分けた文字「4サイクル・6時間14分後」、「次のアラーム」「アラーム」の小さな名前、就寝予定・起きたい時刻の行の名前「就寝予定」「起きたい時刻」）は 3.4・3.5 のとおり足す
- （3.10）上の「見た目のために足すもの」に、3.10.5・3.10.6 の文言を足す：タブのラベル「設定」とヘッダーの見出し「設定」、昨夜のカードの「昨夜」「今朝の睡眠はまだ届いていません」「リングのアプリで同期したあと、下に引いて更新してください」、設定の画面の「画面の色」「端末の設定に合わせる」「常にダーク」「常にライト」「暗い部屋で見るときは『常にダーク』がまぶしくありません」「設定を保存できませんでした」「設定を読み込めなかったため、端末の設定に合わせています」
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

### 3.10 の修正（手順9〜21）
- 番号は T200 から、手順ごとに区切りを空ける（T200 台：手順9〜11、T210 台：手順12、T220 台：手順13、T230 台：手順14、T240 台：手順15、T250〜T269：手順16、T270〜T289：手順17、T290 台：E2E・手順18〜19、T300 台：手順20〜21）
- 共通の前提（3.10 で足すもの。上の共通の前提はそのまま使う）
  - 配色の値は、3.10 の手順13〜15 を終えたものから 3.10.4 の表の新しい値、終えていないものは 3.2 の表の値
  - 昨夜のカード（I17）は、`testID` `sleep-record-last-night` の要素を `getByTestId` で取り、その要素の読み上げの文字（`accessibilityLabel`）を完全一致で確かめる（3.10.5）。カードの中の横棒の区間は `within` で囲み、`includeHiddenElements: true` で探す（詳細の T084〜T090 と同じく、区間は読み上げの対象外のため）
  - シード S の 11/25 の主睡眠は、睡眠時間「7時間12分」・時刻「23:14〜6:46」（01 の詳細の既存のテストと同じ）。11/25 は昼寝 30分もあり、一覧の行の合計は「7時間42分」
  - 一覧が出る項目の前提は、01 のシード S の一覧のテスト（`sleep-record-list-screen.test.tsx` の `expectSList`）と同じ（許可あり、ヘルスケアの偽物はシード S と同じ睡眠を返す）。テスト専用の睡眠を入れる項目は、上の共通の前提の T088〜T090 と同じく、ヘルスケアの偽物が DB と同じ睡眠を返す作りにする
  - 一覧の読み取りの失敗（T262・T263）は、01 の T162 と同じく、ルーターを通さず一覧の画面の部品（`SleepRecordListScreen`）を直接描画する（同期の部品を通さないので、同期が DB に書いて失敗することがない）
  - 配色の設定（I16）は `renderRouter` で実際の `src/app/` を読み込む。`Appearance.setColorScheme` は、`loadApp` で読み込み直した `react-native` の `Appearance` に `jest.spyOn` を付けて、呼ばれた引数を記録する（差し替えない。3.10.6・5 の I16）
  - ログは 01 の `capture-logs.ts` の `named(<名前>)` で数える
  - 設定の画面の文字・ボタンは、画面の部品の外枠の `testID` `app-settings-screen` を `within` で囲んで探す（一度開いたタブの画面は残るため。3.1）
  - 「`DROP TABLE app_settings`」「`DROP TABLE sleep_stages`」は、テスト用DBの `sqlite.exec` で行う。「`app_settings` を作り直す」は、`drizzle/` の `app_settings` のマイグレーションの SQL と同じ `CREATE TABLE` を `sqlite.exec` で流す

### 手順9〜11 余白・角丸の定数と画面の置き換え
| ID | 前提 | 操作 | 期待結果 | 対応 |
| --- | --- | --- | --- | --- |
| T200 | （テストを書く項目ではなく、手順9・10 のあとの確認）`app-sizes.ts` を作り、共通の部品・`migration-gate.tsx` を置き換え、`tick` を足す | `npm test`、`npm run lint`、`npx tsc --noEmit` | 既存の全件が成功のまま（件数も変わらない）。lint・型チェックが通る。3.10.8 のこの手順の分を `DESIGN.md` に反映した（コミットに含める） | 3.10.2・3.10.3・5 のテストの対象外 |
| T201 | （テストを書く項目ではなく、手順11 の各画面のあとの確認）推移 → 一覧 → 詳細と横棒 → アラームの順に1画面ずつ置き換える | 画面ごとに `npm test`、`npm run lint`、`npx tsc --noEmit` | 既存の全件が成功のまま（平均のカードは読み上げの文字で探しているので変わらない。4）。通らなかったテストがあれば、直した内容をこの行の後ろに追記する | 4・5 のテストの対象外 |
|  | （結果 2026-12-02）推移・一覧・詳細と横棒・アラームのどの画面のあとも全件成功・lint・型チェックが通った。直したテストはない |  |  |  |
| T202 | （テストを書く項目ではなく、手順11 のあとの確認） | `grep` で、置き換えたファイルに 3.10.2 の「定数にしないもの」以外の余白・角丸の数字（`padding`・`margin`・`gap`・`borderRadius` に数字）が残っていないかを探す | 残っていない。寄せた箇所（6 → 8、20 → 24、5・6 → 8）を一覧にして、この行の後ろに追記する（人間への報告に使う） | 3.10.2 |
|  | （結果 2026-12-02）`src/features`・`src/lib/ui`・`src/lib/migration-gate.tsx` に残っていない。寄せた箇所：`app-button.tsx` のアイコンと文字の間 6 → 8、`smart-alarm-screen.tsx` の使う値のアイコンと文字の間 6 → 8、`sleep-record-chart-screen.tsx` の目盛りの列の間 20 → 24、`sleep-record-detail-screen.tsx` の色の丸の角丸 5 → 8、`sleep-record-stage-bar.tsx` の横棒の角丸 6 → 8。ほかに平均のカードの内側の余白 12 → 16（3.10.3） |  |  |  |

### 手順12 ESLint（単体）：`tests/unit/eslint.config.test.ts`（新規、`@jest-environment node`）
- ESLint の `ESLint` クラスに、リポジトリの `eslint.config.js` をそのまま読み込ませ、`lintText(コード, { filePath })` の結果の `messages` を見る。「エラーが1つ」は、`ruleId` が `no-restricted-syntax` で `severity` 2 のメッセージがちょうど1つで、文言が「色は src/lib/ui/app-theme.ts の配色の役割を使う（DESIGN.md）」であること。各コードは `const c = <値>;` の1行（JSX の属性だけは `<View color="#fff" />` を返す部品）。どの項目も、`messages` に `fatal: true`（構文エラー）のメッセージが1つもないことを先に確かめる（構文エラーだと何も検査されずに「0件」が通ってしまうため）。`eslint-config-expo` は `no-restricted-syntax` を設定していない（2026-12-02 に `calculateConfigForFile` で確かめた）ので、残すべき既存の禁止はない（3.10.7 の最後の項目は該当なし）
| ID | 前提 | 操作 | 期待結果 | 対応 |
| --- | --- | --- | --- | --- |
| T210 | `filePath` は `src/features/sleep-record/x.tsx` | `'#fff'`・`'#ffff'`・`'#4F5BD5'`・`'#4F5BD580'`・`'rgb(0, 0, 0)'`・`'RGB(0,0,0)'`・`'rgba(0,0,0,0.5)'`・`'RGBA(0,0,0,0.5)'`・`'hsl(0, 0%, 0%)'`・`'hsla(0, 0%, 0%, 0.5)'`・`'HSL(0,0%,0%)'`・`'HSLA(0,0%,0%,0.5)'`・`` `1px solid #fff` ``・`` `rgb(0, 0, 0)` ``・`` `1px solid #ffff` ``・`` `1px solid #4F5BD5` ``・`` `1px solid #4F5BD580` ``・`` `x rgba(0,0,0,0.5)` ``・`` `x RGBA(0,0,0,0.5)` ``・`` `x hsl(0, 0%, 0%)` ``・`` `x hsla(0,0%,0%,0.5)` ``・`` `RGB(0,0,0)` ``（テンプレートでも大文字・小文字を区別しない。3.10.7）・JSX の属性 `color="#fff"` を1つずつ（`it.each`）lint する | それぞれエラーが1つ | U17-1 |
| T211 | `filePath` は `src/features/sleep-record/x.ts`（`.ts`） | `'#fff'` を lint する | エラーが1つ | U17-1 |
| T212 | T210 のコードのうち JSX の属性を除く22（`app-theme.ts` は `.ts` で JSX を書けないため） | `filePath` を `src/lib/ui/app-theme.ts` にして lint する | `no-restricted-syntax` のメッセージが0（例外の内側） （今の作りでも通る。Red にならない。実装のあとも変わらないことを守るテスト） | U17-2 |
| T213 | T210 の23のコード | `filePath` を `src/lib/ui/app-card.tsx` にして lint する | それぞれエラーが1つ（例外は1ファイルだけで、同じフォルダは対象） | U17-2 |
| T214 | `filePath` は `src/features/sleep-record/x.tsx` | `'#12'`（2桁）・`'#12345'`（5桁）・`'#1234567'`（7桁）・`'#ggg'`（16進でない）・`'transparent'`・`padding: 16` のオブジェクト・`'見出し #1'`・`` `見出し #1` ``・`` `#12345` ``（テンプレートの5桁）・`` `#${n}` ``・`'#123456789'`（9桁）・`` `#1234567` ``（テンプレートの7桁）・`` `#abcg` ``・`` `#ffffx` ``（16進の後ろに語の文字が続く）・`` `#123456789` ``（テンプレートの9桁）・`'rgb'`・`'rgbValue'`・`'hsla'`（後ろに `(` が来ない）・`'1px solid #fff'`・`'1px solid rgb(0,0,0)'`（普通の文字列は「だけ」「始まる」で判定するので、途中に含むものは止めない。3.10.7）を1つずつ（`it.each`）lint する | `no-restricted-syntax` のメッセージが0 （今の作りでも通る。Red にならない。実装のあとも変わらないことを守るテスト） | U17-3 |
| T217 | なし | `'#fff'` を、`filePath` を `tests/x.ts`・`eslint.config.js`・`tools/x.ts` にして lint する（`it.each`） | `no-restricted-syntax` のメッセージが0（対象は `src/**/*.{ts,tsx}` だけ）。あわせて、そのファイルが ESLint に無視されていない（`isPathIgnored` が false で、`messages` に「File ignored」の警告がない）ことを確かめる（無視されていると何も検査されずに0件になるため） （今の作りでも通る。Red にならない。実装のあとも変わらないことを守るテスト） | U17-2（3.10.7 の対象の範囲） |
| T215 | `filePath` は `src/features/sleep-record/x.tsx` | `console.log(1);` を lint する | `no-console` のエラーが1つ（色の禁止を足しても既存のルールが消えない）。（今の作りでも通る。Red にならない。設定を足したあとも変わらないことを守るテスト） | U17-4 |
| T216 | （テストを書く項目ではなく、手順12 のあとの確認） | `npm run lint` | `src/` のエラーが0（手順11 までで色の直書きが残っていない。残っていれば `app-theme.ts` の役割に直す）。3.10.8 のこの手順の分を `DESIGN.md` に反映した（コミットに含める） | 3.10.7 |

### 手順13 案B（ダークの文字）
| ID | 前提 | 操作 | 期待結果 | 対応 |
| --- | --- | --- | --- | --- |
| T220 | （既存の T010・T015 の期待値を直す）T010 の期待するダークの16の値の `text` と、T015 の期待する `text` を `#D3D7EA` にする | `npm test -- tests/unit/lib/ui/app-theme.test.ts` → `app-theme.ts` のダークの `text` を `#D3D7EA` にする | 直した直後は T010・T015 が落ちる（Red）。`app-theme.ts` を直すと T010・T015 が通り、T013（U12-2 の文字の組み合わせ24組）も通ったまま。3.10.8 のこの手順の分を `DESIGN.md` に反映した（コミットに含める） | 4・U12-2 |

### 手順14 案A（ステージの色と横棒）
| ID | 前提 | 操作 | 期待結果 | 対応 |
| --- | --- | --- | --- | --- |
| T230 | なし（`app-theme.test.ts` に足す） | ライト・ダークそれぞれで、`stageDeep`・`stageLight`・`stageRem`・`stageAwake`・`stageUnspecified`・`chartBar`・`chartBand` と `surface` のコントラスト比を、T012 の計算の補助関数で計算する（`it.each` で14組） | すべて 3 以上。今の値ではライトの `stageAwake`（2.08）・`stageUnspecified`（2.36）の2組が落ちる（Red）。ほかの12組は今の値でも通る（Red にならない。値を変えたあとも 3 を割らないことを守る） | U12-4 |
| T231 | （既存の T010・T011 の期待値を直す）T010・T011 の期待するステージの5色を、3.10.4 の新しい値（ライト `#2E3A9E`・`#6F86E8`・`#138A7E`・`#C76A12`・`#868BA3`、ダーク `#6272F5`・`#B3C0FF`・`#3FC9B6`・`#FFB877`・`#8C92B0`）にする | `npm test -- tests/unit/lib/ui/app-theme.test.ts` → `app-theme.ts` のステージの5色を変える | 直した直後は T010・T011 が落ちる（Red）。`app-theme.ts` を直すと、T010・T011・T230 の14組がすべて通る（新しい値の最小はライト 3.36、ダーク 3.88） | 4・U12-4 |
| T232 | （テストを書く項目ではなく、横棒のすき間と下地を直したあとの確認） | `npm test` | 詳細の横棒の区間の既存のテスト（T084〜T090。区間の数・順・`testID`）が通ったまま。すき間・下地の見た目はスタイルなので確かめず、3.10.10 の実機で見る。3.10.8 のこの手順の分を `DESIGN.md` に反映した（コミットに含める） | 5 のテストの対象外 |

### 手順15 案C（琥珀色の差し色・グラフの棒）
| ID | 前提 | 操作 | 期待結果 | 対応 |
| --- | --- | --- | --- | --- |
| T240 | （既存の T010・T011・T014・T015 の期待値を直す）`primary`・`chartBar` を、ライト `#9A5800`、ダーク `#FFB84D` にする（T014・T015 はナビゲーションの配色の `primary`） | `npm test -- tests/unit/lib/ui/app-theme.test.ts` → `app-theme.ts` の `primary`・`chartBar` を変える | 直した直後は T010・T011・T014・T015 が落ちる（Red）。`app-theme.ts` を直すと通り、T013（U12-2。新しい値の最小はライト 4.81、ダーク 6.21）と T230（U12-4）も通ったまま | 4・U12-2・U12-4 |
| T241 | （既存の T093・T094 の期待値を直す）`barColor` の期待を、T093（ライト）は `#9A5800`、T094（ダーク）は `#FFB84D` にする（`bandColor` は今のまま） | 手順15 は1つの流れで行う：T240 の期待値の修正 → T241 の期待値の修正 → 両方のテストを流して Red を確かめる → `app-theme.ts` を直す | 直した直後は T093・T094 が落ちる（Red）。T240 で `app-theme.ts` を直すと通る。3.10.8 のこの手順の分を `DESIGN.md` に反映した（コミットに含める） | 4・I14-5 |

### 手順16 案E（昨夜のカード）
内訳の整形（単体）：`tests/unit/features/sleep-record/sleep-record-format.service.test.ts`（既存に足す）
| ID | 前提 | 操作 | 期待結果 | 対応 |
| --- | --- | --- | --- | --- |
| T250 | なし | `formatBreakdown([{ stage: 'deep', minutes: 90, percent: 20 }, { stage: 'light', minutes: 280, percent: 62 }, { stage: 'rem', minutes: 62, percent: 14 }, { stage: 'awake', minutes: 20, percent: 4 }])`（シード S の 11/25。01 の `DayDetail` の内訳の行 `StageBreakdownRow` の形） | `{ stage, label, minutes }` の4行が受け取った順で、`label` が「深い 1時間30分 20%」「浅い 4時間40分 62%」「REM 1時間2分 14%」「覚醒 20分 4%」と完全に一致し、`minutes` が 90・280・62・20（`toEqual` で `stage`・`label`・`minutes` の3つの欄すべてを完全に一致で比べる） | U16-1 |
| T253 | なし | `formatBreakdown([{ stage: 'light', minutes: 238, percent: 99 }, { stage: 'awake', minutes: 1, percent: 0 }])`（01 の T057 の結果。分母に出さない REM 59秒を含むため、分の比とは違う割合） | `label` が「浅い 3時間58分 99%」「覚醒 1分 0%」（受け取った `percent` をそのまま使い、分から計算し直さない。計算し直すと 100%・0% になって落ちる）（`toEqual` で `stage`・`label`・`minutes` の3つの欄すべてを完全に一致で比べる） | U16-1 |
| T254 | なし | `formatBreakdown([{ stage: 'unspecified', minutes: 30, percent: 100 }])` | `label` が「不明 30分 100%」（5つのステージの名前のうち、T250 にない「不明」）（`toEqual` で `stage`・`label`・`minutes` の3つの欄すべてを完全に一致で比べる） | U16-1 |
| T249 | なし | `formatBreakdown([{ stage: 'awake', minutes: 20, percent: 4 }, { stage: 'deep', minutes: 90, percent: 20 }])`（ステージの決まった順と逆） | `label` が「覚醒 20分 4%」「深い 1時間30分 20%」の順（受け取った順のまま。並べ替えない）（`toEqual` で `stage`・`label`・`minutes` の3つの欄すべてを完全に一致で比べる） | U16-1 |
| T251 | なし | `formatBreakdown(null)` と `formatBreakdown([])` | どちらも `null` | U16-2 |
| T252 | （テストを書く項目ではなく、`use-sleep-record-detail.ts` を `formatBreakdown` に替えたあとの確認） | `npm test -- tests/integration/features/sleep-record/sleep-record-detail-screen.test.tsx` | 詳細の既存のテスト（内訳の行・横棒の区間、T084〜T090 を含む）が全件通ったまま | U16・4 |

一覧の昨夜のカード（中間）：`tests/integration/features/sleep-record/sleep-record-list-screen.test.tsx`（既存に足す）
| ID | 前提 | 操作 | 期待結果 | 対応 |
| --- | --- | --- | --- | --- |
| T255 | シード S、今は既定（11/25 12:00） | `/` を開く | `sleep-record-last-night` の読み上げの文字が「昨夜 7時間12分 23:14〜6:46」と完全に一致し、役割が `button`。その中（`within`）に横棒の区間が `sleep-record-stage-segment-deep`・`-light`・`-rem`・`-awake` の順に4つ。カードの中に内訳の文字（「深い 1時間30分 20%」など）は出ない（3.10.5。内訳は詳細で見る） | I17-1 |
| T256 | T255 と同じ | `/` を開き、`sleep-record-last-night` を押す | URL が `/sleep/2026-11-25` になり、`within(sleep-record-detail)` に日付の見出し「11月25日（水）」が完全一致で出る | I17-2 |
| T257 | シード S、今は 11/26 12:00（11/26 の睡眠はない） | `/` を開く | `sleep-record-last-night` の読み上げの文字が「昨夜 今朝の睡眠はまだ届いていません。リングのアプリで同期したあと、下に引いて更新してください」と完全に一致し、役割 `button` を持たない。押しても URL は `/` のまま。カードの中（`within`）に「7時間12分」「23:14〜6:46」が出ず、`sleep-record-stage-segment-` で始まる区間も1つもない | I17-3 |
| T258 | シードは入れず、帰属日 11/25 のステージなし（`has_stages` 0）の主睡眠（就寝 11/24 23:00・起床 11/25 6:00、睡眠時間 420分）だけを SQL で入れる。今は既定 | `/` を開く | 読み上げの文字が「昨夜 7時間0分 23:00〜6:00」。カードの中に `sleep-record-stage-segment-` で始まる区間が1つもない | I17-4 |
| T259 | シードは入れず、帰属日 11/25 の主睡眠（就寝 11/24 23:00・起床 11/25 6:00、睡眠時間 420分、`has_stages` 1 で、ステージは 23:00 からの覚醒 30秒だけ）を SQL で入れる。今は既定 | `/` を開く | 読み上げの文字が「昨夜 7時間0分 23:00〜6:00」。カードの中に区間が1つもない（1分未満のステージは内訳に出ないので `breakdown` が `[]` になり、横棒を出さない） | I17-4b |
| T260 | シード S（11/25 は主睡眠 432分と昼寝 30分）、今は既定 | `/` を開く | カードの読み上げの文字の睡眠時間は「7時間12分」（主睡眠だけ）。一覧の 11/25 の行（`within(sleep-record-list)`）には「7時間42分」（昼寝を含む合計）が出る | I17-5 |
| T261 | 睡眠なし（DB 空、ヘルスケアの偽物も空）、許可あり、今は既定 | `/` を開く | (a) 許可あり：01 のデータなしの案内「睡眠データがありません。許可していない場合は、設定 → ヘルスケア → データアクセスとデバイス → suimin-app で睡眠を許可してください。SOXAI アプリのヘルスケア連携も確認してください」（iOS）が完全一致で出て、`sleep-record-last-night` がない。(b) 許可を求める前（`getRequestStatusForAuthorization` が shouldRequest）：連携のボタン「ヘルスケアと連携する」が出て、`sleep-record-last-night` がない | I17-6 |
| T262 | シード S、今は既定。テスト用DBを閉じてから、一覧の画面の部品を直接描画する（T162 の形） | 描画する → テスト用DBを開き直して「再試行」を押す | 「睡眠データを読み込めませんでした」と「再試行」が出て、`sleep-record-last-night` がない。`named('sleepRecord.loadList')` は `['error']`、`named('sleepRecord.loadDetail')` は `[]`（要約が失敗したら詳細は読まない）。再試行のあと、カード（T255 の読み上げの文字）が出る | I17-7 |
| T263 | シード S、今は既定。`DROP TABLE sleep_stages` してから、一覧の画面の部品を直接描画する（T162 の形） | 描画する | 「睡眠データを読み込めませんでした」と「再試行」が出て、`sleep-record-last-night` がなく、日ごとの行（`sleep-record-row`）も1つもない。`named('sleepRecord.loadDetail')` は `['error']`、`named('sleepRecord.loadList')` は `[]`（要約は成功） | I17-7b |
| T264 | シード S、今は 11/25 23:59 | `/` を開き、T255 の読み上げの文字を確かめる → 時計を 11/26 0:00 に進める → `router.navigate('/chart')` → `router.navigate('/')` | 戻ったあと、`sleep-record-last-night` の読み上げの文字が T257 の「まだ届いていません」の文字になる。境界の手前（11/25 23:59）では T255 の文字 | I17-8 |
| T265 | シード S、今は 11/26 12:00 | `/` を開き、T257 の文字を確かめる → ヘルスケアの偽物が返す値に、帰属日 11/26 の睡眠（就寝 11/25 23:30、浅い 400分。シード S のサンプルと同じ形）を足す → 一覧を下に引いて更新する（01 の `refreshControl(app).onRefresh()`） | カードの読み上げの文字が「昨夜 6時間40分 23:30〜6:10」に変わる | I17-9 |
| T266 | DB は空、許可あり、今は既定。ヘルスケアの偽物の睡眠の読み取り（`queryCategorySamples`）を保留（`deferred`）にする | `/` を開き、入口（`smart-alarm-entry`）が出て `sleep-record-last-night` がないことを確かめる → 保留を解いてシード S のサンプル（`sIosSamples()`）を返す → カード（T255 の読み上げの文字）が出るのを待つ | カードが出ない状態（睡眠0件。`lastNight` が `null`）から出る状態に変わる前後で、アラームの偽物の `getAlarmOccurrencesAsync` の呼ばれた回数が1回のまま（入口が作り直されていない） （一覧の行の読み取りは描画の中の同期の関数で、行の「読み込み中」の状態はない（`use-sleep-record-list.ts`）。カードが出ない状態のうち、出る状態へ変わりうるのは睡眠0件から同期で届く場合なので、それを代表にする） | I17-10 |
| T268 | シードは入れず、帰属日 11/25 の睡眠を 11/25 13:00〜13:30（睡眠時間 30分、浅い 30分）の1件だけ SQL で入れる（前夜の分が届かず、今日の昼寝だけが同期された状態）。今は既定 | `/` を開く | カードの読み上げの文字が「昨夜 30分 13:00〜13:30」（帰属日でいちばん長い睡眠を主睡眠とする 01 の決まりのまま、昼寝が昨夜として出る。3.10.9 で受け入れた動き。判定を足したらこの項目を直す） | 3.10.9 |
| T267 | （テストを書く項目ではなく、手順16 のあとの確認） | `npm test` | 一覧で同じ文字が2つ（カードと行）に当たって落ちる既存のテストを、`within(sleep-record-list)` で囲む形に直して全件通る（4）。直したテストの一覧をこの行の後ろに追記する。`sleep-record-last-night-card.tsx` に T202 と同じ grep をかけ、余白・角丸の数字が残っていない。3.10.8 のこの手順の分を `DESIGN.md` に反映した（コミットに含める） | 4 |
|  | （結果 2026-12-02）全1102件が成功。同じ文字が2つに当たって落ちる既存のテストはなく、直したテストはない。`sleep-record-last-night-card.tsx` に余白・角丸の数字は残っていない。T256〜T268 は T255 の実装のあとに書いたので最初から通った。代わりに実装をわざと壊して、狙ったテストが落ちることを確かめた（今日の日付を読み直しのきっかけから外す → T264、詳細を要約より先に読む → T262、睡眠0件でもカードを出す → T261・T266、主睡眠でなく合計を出す → T255・T260、カードを出すときだけ入口を包み直す → T266） |  |  |  |

### 手順17 案D（配色の設定）
値域（中間）：`tests/integration/features/app-settings/app-settings.schema.test.ts`（新規）
| ID | 前提 | 操作 | 期待結果 | 対応 |
| --- | --- | --- | --- | --- |
| T270 | マイグレーションを当てたテスト用DB（`createTestDb()`） | SQL で `INSERT INTO app_settings (id, color_scheme) VALUES (1, <値>)`（`'auto'`・`'dark'`・`'light'` を `it.each`） | `SELECT id, color_scheme FROM app_settings` が `[{ id: 1, color_scheme: <入れた値> }]` | I16-6 |
| T271 | T270 と同じ | `(1, 'sepia')`、`(1, 'Dark')`（大文字・小文字が違う）、`(1, '')`、`(1, NULL)` を入れる（`it.each`） | どれも例外で、メッセージが `'sepia'`・`'Dark'`・`''` は `/CHECK constraint failed/`、`NULL` は `/NOT NULL constraint failed/` に一致する。テーブルは0行のまま | I16-6 |
| T272 | T270 と同じ | (a) `(2, 'dark')` と `(0, 'dark')` を入れる（`it.each`）。(b) `(1, 'dark')` を入れたあと、もう一度 `(1, 'light')` を入れる | (a) メッセージが `/CHECK constraint failed/` の例外、テーブルは0行。(b) 2回目はメッセージが `/UNIQUE constraint failed|PRIMARY KEY/` の例外、テーブルは `[{ id: 1, color_scheme: 'dark' }]` のまま | I16-6 |

配色の設定（中間）：`tests/integration/features/app-settings/app-settings-screen.test.tsx`（新規）
| ID | 前提 | 操作 | 期待結果 | 対応 |
| --- | --- | --- | --- | --- |
| T275 | `app_settings` に行がない、シード S、今は既定 | `/` で起動 → `app-settings-screen` がないことを確かめる（初めて開くまで作らない。`MountOnFirstFocus`）→ `router.navigate('/settings')` | `Appearance.setColorScheme` の呼び出しが `['auto']` の1回だけ。設定の画面で「端末の設定に合わせる」のボタンが `selected`、「常にダーク」「常にライト」は `selected` でない。`named('appSettings.loadColorScheme')` が `[]`（成功はログに出さない）。見出し「画面の色」と「暗い部屋で見るときは『常にダーク』がまぶしくありません」が出る | I16-1 |
| T276 | T275 と同じ | 設定の画面で「常にダーク」を押す → 「常にライト」を押す → 「端末の設定に合わせる」を押す | 各押下のあと、`SELECT * FROM app_settings` が1行だけで `color_scheme` が `'dark'` → `'light'` → `'auto'`。`Appearance.setColorScheme` の呼び出しの記録が、押すたびにちょうど1件ずつ増え、増えた1件が同じ値（起動時の `'auto'` に続いて `'dark'`・`'light'`・`'auto'`）。押したボタンだけが `selected`。`named('appSettings.saveColorScheme')` が `[]` | I16-2 |
| T277 | `app_settings` に `(1, <値>)` を入れておく（`'dark'`・`'light'`・`'auto'` を `it.each`）、シード S、今は既定 | `/` で起動する。`Appearance.setColorScheme` の spy の中で、呼ばれた時点の、アラームの偽物の `getAlarmOccurrencesAsync` の呼ばれた回数と、テスト用DBの `sqlite.prepare` の記録のうち `sleep_sessions` を含む `SELECT` の数を記録する（`prepare` の spy は起動の直前に付け、テーブルを作る文などは数えない）（どちらも境界の記録。描画の結果は effect の中では読めないため、子が動き始めたかで確かめる） | `Appearance.setColorScheme` の呼び出しが `[<入れた値>]` の1回だけで、その時点ではどちらの数も 0（一覧と入口がまだ動いていない。子をすぐ描いて親の effect で呼ぶ作りでは、子の effect が先に走るので 1 以上になって落ちる）。そのあと一覧（`sleep-record-list`）が出る。設定の画面では、その値のボタン（「常にダーク」「常にライト」「端末の設定に合わせる」）が `selected` | I16-3 |
| T278 | 行がない状態で起動して設定の画面を開いたあと、`DROP TABLE app_settings` | 「常にダーク」を押す → `app_settings` を作り直す → 「常にダーク」を押す | 1回目：「設定を保存できませんでした」が出て、「端末の設定に合わせる」が `selected` のまま、`Appearance.setColorScheme('dark')` は呼ばれていない、`named('appSettings.saveColorScheme')` が `['error']`（その1件の `entry` に `err` があり、`requestId` が文字列）、読み込みの失敗の案内「設定を読み込めなかったため、端末の設定に合わせています」は出ない（読み込みは成功しているので `loadFailed` は false のまま）。2回目：失敗のカードが消え、「常にダーク」が `selected`、`Appearance.setColorScheme('dark')` が呼ばれ、DB は `'dark'` の1行、`named('appSettings.saveColorScheme')` は `['error']` の1件のまま | I16-4 |
| T279 | 起動の前に `DROP TABLE app_settings`、シード S、今は既定 | `/` で起動 → 一覧を確かめる → `router.navigate('/settings')` → `app_settings` を作り直す → 「常にダーク」を押す | 起動は止まらず、一覧にシード S の行（「11月25日（水）」）が出る。`Appearance.setColorScheme` の呼び出しが起動時は `[['auto']]`。`named('appSettings.loadColorScheme')` が `['error']`（その1件の `entry` に `err` があり、`requestId` が文字列）。設定の画面に「設定を読み込めなかったため、端末の設定に合わせています」が出て「端末の設定に合わせる」が `selected`。押したあとは案内が消え、「常にダーク」が `selected`、`Appearance.setColorScheme` の呼び出しの記録全体が `[['auto'], ['dark']]`、`named('appSettings.saveColorScheme')` が `[]`、DB は `[{ id: 1, color_scheme: 'dark' }]` | I16-5 |
| T280 | T279 と同じ前提（作り直さない） | `/settings` で「常にダーク」を押す | 「設定を読み込めなかったため、端末の設定に合わせています」と「設定を保存できませんでした」の両方が出る。「端末の設定に合わせる」が `selected` のまま、`Appearance.setColorScheme` の呼び出しの記録全体が `[['auto']]`。`named('appSettings.loadColorScheme')`・`named('appSettings.saveColorScheme')` がどちらも `['error']` | I16-5b |
| T281 | `app_settings` に `(1, 'dark')`、シード S、今は既定 | `/settings` を開く → 「常にダーク」を押す → `DROP TABLE app_settings` → 「常にダーク」を押す → `app_settings` を作り直す → 「常にダーク」を押す | 1回目：DB は `'dark'` の1行のまま、失敗のカードは出ない、`named('appSettings.saveColorScheme')` が `[]`、「常にダーク」が `selected` のまま、`Appearance.setColorScheme` の記録は起動時の `['dark']` のまま（store の値が変わらないので呼ばない。3.10.6 の「変わるたび」）。2回目：「設定を保存できませんでした」が出る（同じ値でも保存し直している）、「常にダーク」が `selected` のまま、`named('appSettings.saveColorScheme')` が `['error']`、読み込みの失敗の案内は出ない。3回目：失敗のカードが消え、「常にダーク」が `selected`、作り直したテーブルが `[{ id: 1, color_scheme: 'dark' }]` | I16-8 |
| T282 | T275 と同じ | 「常にダーク」を押す → `router.navigate('/')` → `router.navigate('/settings')` | 戻ったあとも「常にダーク」が `selected`（`within` で設定の画面に絞る） | I16-7 |
| T283 | （テストを書く項目ではなく、手順17 のあとの確認） | `npm test`、`npm run lint`、`npx tsc --noEmit`、`npx drizzle-kit generate`（2回目に差分が出ない） | 全件成功。起動前に DB を閉じる既存のテストで、`appSettings.loadColorScheme` のログが1件増えて落ちるものは、その分を足すか名前で絞る形に直す（4）。直したテストの一覧をこの行の後ろに追記する。`app-settings-screen.tsx` に T202 と同じ grep をかけ、余白・角丸の数字が残っていない。3.10.8 のこの手順の分を `DESIGN.md` に反映した（コミットに含める） | 4・7 |
|  | （結果 2026-12-02）全1123件が成功、lint・型チェックが通り、`npx drizzle-kit generate` の2回目は差分なし（マイグレーションは `drizzle/0001_nifty_giant_man.sql`）。`appSettings.loadColorScheme` のログで落ちた既存のテストはなく、直したテストはない（起動前に DB を閉じるテストは、ルーターを通さず画面の部品を直接描画するため、配色の部品を通らない）。`app-settings-screen.tsx` に余白・角丸の数字は残っていない。T270〜T272 は先に Red（テーブルがない）を確かめ、T275 は先に Red（設定の画面がない）を確かめた。T276〜T284 は T275 の実装のあとに書いたので最初から通った。代わりに実装をわざと壊して、狙ったテストが落ちることを確かめた（読み込みを待たずに子を描く → T277、選び直しを適用しない → T276・T278・T279、同じ値なら保存しない → T281、保存できても読み込みの失敗の案内を消さない → T279、保存に失敗しても値を変える → T278・T280）。`router.navigate('/settings')` の型を通すため、開発サーバーを一度起動してルートの型（`.expo/types/router.d.ts`。コミットしない）を作り直した |  |  |  |
| T284 | （`app-settings-screen.test.tsx` に足す）マイグレーションを壊れたもの（`tests/integration/lib/migration-gate.test.tsx` の T131 と同じ `CREATE TABL broken (a);`。`@/drizzle/migrations` の差し替えで渡す） | `/` で起動する | 「データベースの準備に失敗しました」が出て、`Appearance.setColorScheme` は一度も呼ばれず、`named('appSettings.loadColorScheme')` が `[]`（`MigrationGate` の失敗のときは設定を読まず OS の配色のまま。3.10.6） （今の作りでも通る。Red にならない。実装のあとも変わらないことを守るテスト） | 3.10.6（I16 の補い） |

### 手順17 E2E（Maestro、Android）：`tests/e2e/settings-flow.yaml`（新規）
| ID | 前提 | 操作 | 期待結果 | 対応 |
| --- | --- | --- | --- | --- |
| T290 | シード「数日分」 | 冒頭：タブの「設定」→「端末の設定に合わせる」を押す（準備）→「常にダーク」を押す → `stopApp` → `launchApp`（`clearState` は付けない。保存が残ることを確かめるため）→ タブの「設定」→ 最後に「端末の設定に合わせる」を押す（後始末） | 押したあと「常にダーク」が選択中（`selected: true`）。起動し直したあとも「常にダーク」が選択中で、「端末の設定に合わせる」は選択中でない。後始末のあとは「端末の設定に合わせる」が選択中。色そのものは 3.10.10 の実機で見る | E7 |
| T291 | （E2E の実行。エミュレータのある環境で行う） | `maestro test --include-tags=android tests/e2e`（既存の `sleep-flow`・`chart-flow`・`alarm-flow`・`alarm-ring`・`subflows/clear-alarm` と T290） | タブが4つ・昨夜のカードがある状態で、既存のフローが変更なしで通る。シードの最新日に昼寝があるか（昨夜のカードと行で睡眠時間が違うか）と、`sleep-flow.yaml` の `assertVisible: ${output.latestTotal}` が行に当たって通ったかを、この行の後ろに追記する。実行できなければ PR 本文にその旨を書く（7） | 4・E7 |

### 手順18〜19
| ID | 前提 | 操作 | 期待結果 | 対応 |
| --- | --- | --- | --- | --- |
| T295 | （テストを書く項目ではなく、手順18 の確認） | `DESIGN.md` を読む | 冒頭の「3.10 が優先する」がなく、2〜5 の値が `app-theme.ts`・`app-sizes.ts`・`app-text.tsx` と一致する（人の目で突き合わせる）。6・7 に「2026-12-02 に採用、設計書 04 の 3.10」がある | 3.10.8 |
| T296 | （テストを書く項目ではなく、人間の確認） | 3.10.10 の項目を実機・Expo Go で見る | 結果を設計書の 3.10.10 の後ろに追記する | 3.10.10 |

### 手順20 横線と縦の範囲（3.10.11）
- 配色の期待値は、3.2 の表の値に 3.10.4 の表の新しい値（`chartGrid` を含む）を重ねたもの
- I14-9（T305）は、差し替えの `CartesianChart` が描く空の `View` を `container.queryAll` で集め、各 `View` の Fiber を親へたどって差し替えの部品の props を読む。差し替えの部品は、ファイルの先頭で import せず、既存の T093 と同じく `loadApp()` のあとに `require('victory-native')` で取る（`loadApp` がモジュールを読み込み直すため、先頭で import したものは描画されたものと別になる）。棒と帯は `yKeys` で見分ける

| ID | 前提 | 操作 | 期待結果 | 対応 |
| --- | --- | --- | --- | --- |
| T300 | （既存の T010・T011 の期待値を直す）T010 の期待するダークの値に `chartGrid` `#414C84`、T011 の期待するライトの値に `chartGrid` `#BEC4DA` を足し、説明の「16の値」を「17の値」にする | `npm test -- tests/unit/lib/ui/app-theme.test.ts` → `app-theme.ts` の型とライト・ダークに `chartGrid` を足す | 直した直後は T010・T011 が落ちる（Red）。`app-theme.ts` を直すと通り、T013（U12-2）・U12-4 も通ったまま | 4・U12-1 |
| T301 | なし（`tests/unit/features/sleep-record/sleep-record.types.test.ts`、新規） | `CHART_BAR_GRID_HOURS`・`CHART_AXIS_GRID_HOURS` の隣り合う差を求める | 最初が 0、最後がそれぞれ `CHART_BAR_MAX_MINUTES / 60`（12）・`CHART_AXIS_MINUTES / 60`（24）、差がすべて等しい（棒 4、帯 6）。定数がない今は落ちる（Red） | U18 |
| T302 | なし（`tests/unit/features/sleep-record/sleep-record-chart-scale.test.ts`、新規） | `chartScaleOf(bars, bands, '#123456')` に、`bars` `[720, 0, null, 415, 750]`、`bands` `[{ from: 0, to: 1440 }, { from: 300, to: 766 }, null, { from: 0, to: 0 }, { from: 0, to: 1500 }]` を渡す | 棒の `data` `[{ index: 0, hours: 12 }, { index: 1, hours: 0 }, { index: 2, hours: 0 }, { index: 3, hours: 415 / 60 }, { index: 4, hours: 12.5 }]`（割り切れない値も `toBe` で、丸めないことを確かめる）。帯の `data` `[{ index: 0, from: 0, to: 24 }, { index: 1, from: 5, to: 766 / 60 }, { index: 2, from: 0, to: 0 }, { index: 3, from: 0, to: 0 }, { index: 4, from: 0, to: 25 }]`、`rects` `[{ top: 24, bottom: 0 }, { top: 19, bottom: 24 - 766 / 60 }, null, { top: 24, bottom: 24 }, { top: 24, bottom: -1 }]`（上限を超える値も切らない）。`domainY` は `[0, 12]`・`[0, 24]`。`yAxis` は棒 `[{ tickValues: [0, 4, 8, 12], tickCount: 4, lineColor: '#123456' }]`・帯 `[{ tickValues: [0, 6, 12, 18, 24], tickCount: 5, lineColor: '#123456' }]`。ファイルがない今は落ちる（Red） | U19 |
| T303 | T302 と同じファイル | `chartScaleOf([], [], '#123456')` | 棒・帯の `data` と帯の `rects` が空の配列。`domainY` と `yAxis` は T302 と同じ | U19 |
| T304 | （テストを書く項目ではなく、`tests/setup/native-render-mocks.js` の差し替えを変えた直後の確認） | `npm test` | 全件成功のまま（件数も変わらない）。要素の数を数えるテストなどが空の `View` に当たって落ちたら、そのテストを直し、直したテストの一覧をこの行の後ろに追記する | 4 |
| T305 | 02 の T051 と同じ前提（シード C ＋ 11/23 の 721分・11/27 の 420分、11/23〜の週。描画の部品の `bars` は `[720, 420, 462, null, null, null, null]`、`bands` は `[{ from: 0, to: 720 }, { from: 300, to: 720 }, { from: 314, to: 766 }, null, null, null, null]`）、`useColorScheme` は `'light'` | `/chart` で開き、差し替えの `CartesianChart` の props を集める | 集まる props がちょうど2つで、`yKeys` が `['hours']` のものと `['from', 'to']` のものが1つずつ。棒：`domain.y` `[0, 12]`、`data` が7件で `hours` が `[12, 7, 7.7, 0, 0, 0, 0]`（462/60 = 7.7）、`yAxis` `[{ tickValues: [0, 4, 8, 12], tickCount: 4, lineColor: '#BEC4DA' }]`。帯：`domain.y` `[0, 24]`、`data` が7件で `from`・`to` が `[0, 12]`・`[5, 12]`・`[314 / 60, 766 / 60]`・残り4件は `[0, 0]`、`yAxis` `[{ tickValues: [0, 6, 12, 18, 24], tickCount: 5, lineColor: '#BEC4DA' }]`。直す前は `domain.y` が `[0, 720]`・`[0, 1440]` で `yAxis` がないことで落ちる（Red。落ちた理由がこのとおりかを確かめる） | I14-9 |
| T306 | （既存の T093・T094 に足す）T093（ライト）は `gridColor` が `#BEC4DA`、T094（ダーク）は `#414C84`。T094 では T305 と同じ集め方で、2つの `yAxis` の `lineColor` が `#414C84` であることも確かめる | `npm test -- tests/integration/features/sleep-record/sleep-record-chart-screen.test.tsx` → `sleep-record-chart-canvas.tsx`、`sleep-record-chart-screen.tsx` の `gridColor` | 直した直後は T093・T094 が落ちる（`gridColor` が `undefined`。Red）。直すと T305・T306 が通り、02 の既存のテスト（`bars`・`bands` は分のまま）も通ったまま | 4・I14-5・I14-9 |
| T307 | （テストを書く項目ではなく、手順20 のあとの確認） | `npm test`、`npm run lint`、`npx tsc --noEmit` | 全件成功。`DESIGN.md` の 2 の表に `chartGrid` があり、値が `app-theme.ts` と一致し、3:1 の対象外と書いてある | 3.10.11 |

## レビュー記録
<!-- ai-review スキルが合格時に1行ずつ追記する（例：- 2026-11-18 plan 合格（1ラウンド）） -->
- 2026-11-30 plan 合格（5ラウンド。5ラウンド目の P1 2件を直したうえで人間の判断で合格。P2 は全部直した）
- 2026-11-30 test 合格（4ラウンド。4ラウンド目の P1 3件・P2 8件を直したうえで人間の判断で合格。I13-1 の描き直しのきっかけは React Native に任せ実機で確かめる、と設計書を直した）
- 2026-11-30 test 合格（impl レビューの P0 で追加した T103〜T105・I14-8。4ラウンド、P1 5→4→1→2。4ラウンド目の P1 2件と P2 2件を直したうえで人間の判断で合格。P2 の AppNotice 単体の testID の項目・スヌーズの再試行の再失敗・前面復帰でのスヌーズ成功は TODO）
- 2026-11-30 impl 合格（2ラウンド。1ラウンド目 P0 1件（アラームの結果のカードの種類）・P1 2件（詳細のアイコン、03 T119 の名前）を修正。2ラウンド目は P0・P1 0件。P2 は TODO：useRefocus が作られた時点の回数で呼ぶ、openSettings の await 後の結果への追記の競合、推移の失敗表示の testID、formatCandidate と formatCandidateParts の重複、テスト終了時の worker の後片付けの警告、expectResult の重複、推移の平均の文言・内訳の文字の組み立てを画面・フックからサービスへ、行の名前「就寝予定」の重複、import の並び。E2E の `tapOn: 記録` は最初の実行で確かめる）
- 2026-12-02 plan 合格（3.10 の修正。3ラウンド、P1 4→3→0。要確認は人間が決めた：昼寝が昨夜に出るのを受け入れる、DESIGN.md・CLAUDE.md をこのブランチに含める（今回限り）、同じ項目を押しても保存し直す、余白の数字は人の目で守る、要件は機能の節に置く、04 の修正のまま。3ラウンド目の P2 10件は全部直した）
- 2026-12-02 test 合格（3.10 の修正、T200〜T296。4ラウンド、P1 3→3→3→1。4ラウンド目の P1 1件・P2 9件を直したうえで人間の判断で合格。I17-10 は睡眠0件から同期で届く場合で代表させる、ESLint のテンプレート文字列も大文字・小文字を区別しない、`eslint-config-expo` に `no-restricted-syntax` はない、と決めた）
- 2026-12-02 plan 合格（3.10.11 推移のグラフの横線と縦の範囲の追加。3ラウンド、P0/P1 1/2→1/4→0/2。3ラウンド目の P1 2件・P2 7件・要確認2件（置き場所は別ファイル、U18 は残す）を直したうえで人間の判断で合格）
- 2026-12-02 test 合格（3.10.11 の T300〜T307。1ラウンド、P0・P1 0件。P2 5件（差し替えの部品を loadApp のあとに require で取る、T305 の具体値と2つちょうど・帯の data、差し替えを変えた直後の確認 T304、帯の上限超え）と要確認（bars・bands は同じ長さの前提）は直した）
- 2026-12-03 impl 合格（3.10.11、手順20〜21。1ラウンド、P0・P1 0件。手順21 の実機確認は人間が「問題なし」。P2 の Prettier の整形4ファイルは直した。T305 の Red は、直す前の棒の `yKeys` が `['minutes']` のため `['hours']` の棒が見つからない形で落ちた（分の単位が原因で、守る中身は同じ。人間が了承）。P2 は TODO：`chartPropsOf`・`propsOf` が作ったときの Fiber からたどるので、描き直しのあと古い props を読むおそれ（`alternate` を見るか、差し替えの部品が props を記録する）、差し替えの `CartesianChart` が子の関数を呼ばないので描画の中（`points.hours`・`band.rects[i]`・`yScale`）が Jest で動かない、`bars` と `bands` の長さの違いに気づけない（前提どおり）、T306 の `yAxis` の確認がライトでも走る・集め方が全ノードから（どちらも無害）、`DESIGN.md` の Prettier の警告（変更前から））
- 2026-12-03 impl 合格（ブランチ全体：3.10 の手順9〜18 と 3.10.11。3.10 の impl レビューが抜けていたため、PR の前に `git diff main...HEAD` で受け直した。1ラウンド、P0・P1 0件。P2 の `DayDetail` の JSDoc が型から離れていたのは直した。P2 は TODO：使われていない `COLOR_SCHEME_PREFERENCES`（消すか、読んだ値を実行時に確かめるのに使う）、配色の既定値 `'auto'` が store とサービスの2か所にある、`toLastNight` の出す条件と内訳の作り方をサービスへ寄せる、ログの `name` を関数名（`loadColorSchemePreference` など）にそろえる、`Appearance.setColorScheme` が例外を投げたときの経路、ESLint が名前の色（`'white'`）と前後の空白を見逃す、一覧が前面に戻ったときの「今日」の取り直しが `sync()` の `syncing` に頼っている、一覧で詳細も読むので DB の失敗のエラーが Sentry へ送られる回数が増える（Drizzle の `params:` が伏せられることを scrub のテストで確かめる。05 の TODO と合わせる）、T281 の2回目以降に呼ばれないことの確認、02 の設計書の注記が 04 に書かれていない。E2E の settings-flow.yaml（T291）は未実行）

## 修正履歴
<!-- 既存機能の修正時に1行ずつ追記する（例：- 2026-12-01 ログイン失敗時のロック回数を5回に変更） -->
- 2026-12-02 DESIGN.md を作り、余白・角丸の定数化・ESLint の色の禁止・配色の見直し（ステージ・琥珀色の差し色・ダークの文字）・一覧の昨夜のカード・配色の設定（4つ目のタブ）を足す（3.10）
- 2026-12-02 推移のグラフの横線を、目盛りの文字の位置に合わせ、配色の `chartGrid` で描く。縦の範囲が広げられて棒・帯が約1割縮んでいたのを、部品の中で時間の単位にして直し、2つのグラフの間に目盛りの文字の列と同じすき間を入れる（3.10.11）
