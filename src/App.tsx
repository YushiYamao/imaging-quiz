import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import Papa from 'papaparse'
import { InlineMath, BlockMath } from 'react-katex'
import {
  BookOpen,
  Shuffle,
  ChevronRight,
  ChevronLeft,
  GraduationCap,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Settings2,
  X,
  ListOrdered,
  Check,
  Home,
  Settings,
  Layers,
  Bookmark,
  BookmarkCheck,
  Sun,
  Moon,
  Play
} from 'lucide-react'

import 'katex/dist/katex.min.css'
import './App.css'

// ========================================
// 型定義
// ========================================

interface CsvQuestion {
  id: string
  section: string
  number: string
  question: string
  choice1: string
  choice2: string
  choice3: string
  choice4: string
  correctAnswer: string
  answerSource: string
}

interface Question {
  id: string
  section: number
  number: number
  question: string
  choices: string[]
  correctAnswer: number
  answerSource: string
}

type Page =
  | 'home'
  | 'settings'
  | 'mix'
  | 'quiz'
  | 'result'
  | 'review'
  | 'bookmarks'

type Order = 'normal' | 'random'
type ChoiceOrder = 'normal' | 'random'
type Grading = 'instant' | 'end'
type Theme = 'dark' | 'light'

interface Preferences {
  theme: Theme
  order: Order
  choiceOrder: ChoiceOrder
  grading: Grading
}

const sections = Array.from(
  { length: 10 },
  (_, i) => i + 2
)

// ========================================
// 基本設定
// ========================================

const SETTINGS_KEY = 'imaging-quiz-settings'
const BOOKMARKS_KEY = 'imaging-quiz-bookmarks'

// 正誤判定後の自動遷移時間（ミリ秒）
const AUTO_NEXT_DELAY = 1000

const defaultPreferences: Preferences = {
  theme: 'dark',
  order: 'normal',
  choiceOrder: 'normal',
  grading: 'instant'
}

// ========================================
// localStorage
// ========================================

function loadPreferences(): Preferences {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)

    if (!raw) {
      return { ...defaultPreferences }
    }

    const data = JSON.parse(raw)

    return {
      theme:
        data.theme === 'light'
          ? 'light'
          : 'dark',

      order:
        data.order === 'random'
          ? 'random'
          : 'normal',

      choiceOrder:
        data.choiceOrder === 'random'
          ? 'random'
          : 'normal',

      grading:
        data.grading === 'end'
          ? 'end'
          : 'instant'
    }
  } catch {
    return { ...defaultPreferences }
  }
}

function loadBookmarks(): string[] {
  try {
    const raw = localStorage.getItem(BOOKMARKS_KEY)

    if (!raw) return []

    const data: unknown = JSON.parse(raw)

    if (!Array.isArray(data)) return []

    return [
      ...new Set(
        data.filter(
          (id): id is string =>
            typeof id === 'string'
        )
      )
    ]
  } catch {
    return []
  }
}

function saveLocalData(
  key: string,
  value: unknown
): boolean {
  try {
    localStorage.setItem(
      key,
      JSON.stringify(value)
    )

    return true
  } catch {
    return false
  }
}

// ========================================
// シャッフル処理
// ========================================

function shuffle<T>(items: T[]): T[] {
  const result = [...items]

  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(
      Math.random() * (i + 1)
    )

    ;[result[i], result[j]] =
      [result[j], result[i]]
  }

  return result
}

// 選択肢と正答番号を同時にシャッフル
function shuffleChoices(
  question: Question
): Question {
  const choicesWithAnswer =
    question.choices.map((text, index) => ({
      text,
      isCorrect:
        index + 1 === question.correctAnswer
    }))

  const shuffled = shuffle(choicesWithAnswer)

  return {
    ...question,

    choices:
      shuffled.map(choice => choice.text),

    correctAnswer:
      shuffled.findIndex(
        choice => choice.isCorrect
      ) + 1
  }
}

// ========================================
// 数式表示
// ========================================

function MathText({ text }: { text: string }) {
  const parts = text.split(
    /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$[^$\n]+?\$)/g
  )

  return (
    <>
      {parts.map((part, i) => {
        if (
          part.startsWith('$$') &&
          part.endsWith('$$')
        ) {
          return (
            <BlockMath
              key={i}
              math={part.slice(2, -2)}
            />
          )
        }

        if (
          part.startsWith('\\[') &&
          part.endsWith('\\]')
        ) {
          return (
            <BlockMath
              key={i}
              math={part.slice(2, -2)}
            />
          )
        }

        if (
          part.startsWith('\\(') &&
          part.endsWith('\\)')
        ) {
          return (
            <InlineMath
              key={i}
              math={part.slice(2, -2)}
            />
          )
        }

        if (
          part.startsWith('$') &&
          part.endsWith('$')
        ) {
          return (
            <InlineMath
              key={i}
              math={part.slice(1, -1)}
            />
          )
        }

        return <span key={i}>{part}</span>
      })}
    </>
  )
}

// ========================================
// 共通コンポーネント
// ========================================

interface SettingOptionProps {
  active: boolean
  icon: ReactNode
  title: string
  description: string
  onClick: () => void
}

function SettingOption({
  active,
  icon,
  title,
  description,
  onClick
}: SettingOptionProps) {
  return (
    <button
      className={
        `setting-option ${active ? 'active' : ''}`
      }
      aria-pressed={active}
      onClick={onClick}
    >
      {icon}

      <div className="card-text">
        <strong>{title}</strong>
        <span>{description}</span>
      </div>

      {active && <Check size={18} />}
    </button>
  )
}

// ブックマークボタン

interface BookmarkButtonProps {
  marked: boolean
  onClick: () => void
  showLabel?: boolean
}

function BookmarkButton({
  marked,
  onClick,
  showLabel = false
}: BookmarkButtonProps) {
  const label = marked
    ? '復習問題集から除外'
    : '復習問題集に登録'

  return (
    <button
      className={
        `bookmark-button ${marked ? 'marked' : ''}`
      }
      onClick={onClick}
      aria-pressed={marked}
      aria-label={label}
      title={label}
    >
      {marked
        ? <BookmarkCheck size={22} />
        : <Bookmark size={22} />}

      {showLabel && (
        <span>
          {marked ? '登録済み' : '復習に登録'}
        </span>
      )}
    </button>
  )
}

// ========================================
// アプリ本体
// ========================================

function App() {
  // CSVデータ
  const [questions, setQuestions] =
    useState<Question[]>([])

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [storageError, setStorageError] =
    useState(false)

  // 画面管理
  const [page, setPage] =
    useState<Page>('home')

  // 共通設定
  const [preferences, setPreferences] =
    useState<Preferences>(loadPreferences)

  const {
    theme,
    order,
    choiceOrder,
    grading
  } = preferences

  // 復習問題集
  const [bookmarkedIds, setBookmarkedIds] =
    useState<string[]>(loadBookmarks)

  // ミックス出題範囲
  const [selectedSections, setSelectedSections] =
    useState<number[]>([...sections])

  // 出題・回答管理
  const [quizQuestions, setQuizQuestions] =
    useState<Question[]>([])

  const [currentIndex, setCurrentIndex] =
    useState(0)

  const [selectedAnswer, setSelectedAnswer] =
    useState<number | null>(null)

  const [submitted, setSubmitted] =
    useState(false)

  const [answers, setAnswers] =
    useState<Record<string, number>>({})

  const [expandedQuestion, setExpandedQuestion] =
    useState<string | null>(null)

  const [wrongOnly, setWrongOnly] =
    useState(false)

  const [sessionTitle, setSessionTitle] =
    useState('')

  // ========================================
  // テーマ・設定の保存
  // ========================================

  useEffect(() => {
    document.documentElement.dataset.theme =
      theme

    document.documentElement.style.colorScheme =
      theme

    const meta = document.querySelector(
      'meta[name="theme-color"]'
    )

    if (meta) {
      meta.setAttribute(
        'content',
        theme === 'dark'
          ? '#101014'
          : '#f5f5f9'
      )
    }
  }, [theme])

  useEffect(() => {
    const success = saveLocalData(
      SETTINGS_KEY,
      preferences
    )

    if (!success) {
      setStorageError(true)
    }
  }, [preferences])

  useEffect(() => {
    const success = saveLocalData(
      BOOKMARKS_KEY,
      bookmarkedIds
    )

    if (!success) {
      setStorageError(true)
    }
  }, [bookmarkedIds])

  function updatePreference<
    K extends keyof Preferences
  >(
    key: K,
    value: Preferences[K]
  ) {
    setPreferences(previous => ({
      ...previous,
      [key]: value
    }))
  }

  // ========================================
  // CSV読み込み
  // ========================================

  useEffect(() => {
    Papa.parse<CsvQuestion>(
      `${import.meta.env.BASE_URL}data/questions.csv`,
      {
        download: true,
        header: true,
        skipEmptyLines: 'greedy',

        transformHeader: header =>
          header.replace(/^\uFEFF/, '').trim(),

        complete: results => {
          if (results.errors.length > 0) {
            setError(
              'CSVの解析に失敗しました。'
            )

            setLoading(false)
            return
          }

          const data: Question[] =
            results.data.map(q => ({
              id: q.id?.trim(),
              section: Number(q.section),
              number: Number(q.number),
              question: q.question,
              choices: [
                q.choice1,
                q.choice2,
                q.choice3,
                q.choice4
              ],
              correctAnswer:
                Number(q.correctAnswer),
              answerSource: q.answerSource
            }))

          // 第7回問4は保留中のため除外
          const playable = data.filter(
            q => !(
              q.section === 7 &&
              q.number === 4
            )
          )

          const invalid = playable.some(q =>
            !q.id ||
            !q.question?.trim() ||
            !sections.includes(q.section) ||
            !Number.isInteger(q.number) ||
            q.number < 1 ||
            q.choices.some(
              choice => !choice?.trim()
            ) ||
            !Number.isInteger(q.correctAnswer) ||
            q.correctAnswer < 1 ||
            q.correctAnswer > 4
          )

          const duplicated =
            new Set(
              playable.map(q => q.id)
            ).size !== playable.length

          if (
            invalid ||
            duplicated ||
            playable.length === 0
          ) {
            setError(
              '問題データに欠落または重複があります。'
            )
          } else {
            setQuestions(playable)
          }

          setLoading(false)
        },

        error: err => {
          setError(err.message)
          setLoading(false)
        }
      }
    )
  }, [])

  // ========================================
  // 問題データの集計
  // ========================================

  const availableQuestions = questions

  const bookmarkedQuestions =
    availableQuestions
      .filter(q => bookmarkedIds.includes(q.id))
      .sort(
        (a, b) =>
          a.section - b.section ||
          a.number - b.number
      )

  const selectedCount =
    availableQuestions.filter(
      q => selectedSections.includes(q.section)
    ).length

  const currentQuestion =
    quizQuestions[currentIndex]

  const correctCount =
    quizQuestions.filter(
      q => answers[q.id] === q.correctAnswer
    ).length

  const wrongQuestions =
    quizQuestions.filter(
      q => answers[q.id] !== q.correctAnswer
    )

  const accuracy =
    quizQuestions.length > 0
      ? Math.round(
          correctCount /
          quizQuestions.length * 100
        )
      : 0

  // ========================================
  // 復習問題集への登録・解除
  // ========================================

  function isBookmarked(id: string) {
    return bookmarkedIds.includes(id)
  }

  function addBookmark(id: string) {
    setBookmarkedIds(previous =>
      previous.includes(id)
        ? previous
        : [...previous, id]
    )
  }

  function addBookmarks(ids: string[]) {
    setBookmarkedIds(previous => [
      ...new Set([...previous, ...ids])
    ])
  }

  function toggleBookmark(id: string) {
    setBookmarkedIds(previous =>
      previous.includes(id)
        ? previous.filter(item => item !== id)
        : [...previous, id]
    )
  }

  // ========================================
  // ミックス出題範囲
  // ========================================

  function toggleSection(section: number) {
    setSelectedSections(previous =>
      previous.includes(section)
        ? previous.filter(s => s !== section)
        : [...previous, section]
    )
  }

  // ========================================
  // 出題開始
  // ========================================

  function startQuiz(
    list: Question[],
    title: string
  ) {
    if (!list.length) return

    // 元のCSVデータから取得
    const ids = new Set(
      list.map(q => q.id)
    )

    const originalQuestions =
      availableQuestions.filter(
        q => ids.has(q.id)
      )

    if (!originalQuestions.length) return

    const sorted =
      [...originalQuestions].sort(
        (a, b) =>
          a.section - b.section ||
          a.number - b.number
      )

    // 問題の出題順序
    const orderedQuestions =
      order === 'random'
        ? shuffle(sorted)
        : sorted

    // 選択肢の表示順序
    const preparedQuestions =
      orderedQuestions.map(q =>
        choiceOrder === 'random'
          ? shuffleChoices(q)
          : {
              ...q,
              choices: [...q.choices]
            }
      )

    setQuizQuestions(preparedQuestions)
    setSessionTitle(title)
    setCurrentIndex(0)
    setSelectedAnswer(null)
    setSubmitted(false)
    setAnswers({})
    setExpandedQuestion(null)
    setWrongOnly(false)
    setPage('quiz')
  }

  // 全出題

  function startAllQuiz() {
    startQuiz(
      availableQuestions,
      '全出題'
    )
  }

  // 各回の問題集

  function startSectionQuiz(section: number) {
    const target =
      availableQuestions.filter(
        q => q.section === section
      )

    startQuiz(
      target,
      `第${section}回 問題集`
    )
  }

  // ミックス出題

  function startMixQuiz() {
    const target =
      availableQuestions.filter(
        q => selectedSections.includes(
          q.section
        )
      )

    startQuiz(
      target,
      'ミックス出題'
    )
  }

  // 復習問題集

  function startBookmarkQuiz() {
    startQuiz(
      bookmarkedQuestions,
      '間違えた問題'
    )
  }

  // ========================================
  // 次の問題へ移動
  // ========================================

  function advanceQuestion() {
    if (
      currentIndex + 1 >=
      quizQuestions.length
    ) {
      setPage('result')
    } else {
      setCurrentIndex(currentIndex + 1)
      setSelectedAnswer(null)
      setSubmitted(false)
    }
  }

  // ========================================
  // 回答処理
  // ========================================

  function selectAnswer(answer: number) {
    if (
      page !== 'quiz' ||
      !currentQuestion ||
      submitted ||
      answers[currentQuestion.id] !== undefined ||
      answer < 1 ||
      answer > 4
    ) {
      return
    }

    const nextAnswers = {
      ...answers,
      [currentQuestion.id]: answer
    }

    setSelectedAnswer(answer)
    setAnswers(nextAnswers)

    if (grading === 'instant') {

      // 不正解の場合は自動で復習問題集に登録
      if (
        answer !==
        currentQuestion.correctAnswer
      ) {
        addBookmark(currentQuestion.id)
      }

      // 正誤表示を開始
      // 自動遷移はuseEffectで実行
      setSubmitted(true)

    } else {

      // 一括採点では正誤を表示しない

      if (
        currentIndex + 1 >=
        quizQuestions.length
      ) {
        const wrongIds =
          quizQuestions
            .filter(
              q =>
                nextAnswers[q.id] !==
                q.correctAnswer
            )
            .map(q => q.id)

        // 全問終了後に不正解問題を登録
        addBookmarks(wrongIds)
        setPage('result')

      } else {
        advanceQuestion()
      }
    }
  }

  // ========================================
  // 正誤判定後の自動遷移
  // ========================================

  useEffect(() => {
    if (
      page !== 'quiz' ||
      grading !== 'instant' ||
      !submitted
    ) {
      return
    }

    // 正誤判定を1秒間表示してから移動
    const timer = window.setTimeout(() => {

      if (
        currentIndex + 1 >=
        quizQuestions.length
      ) {
        // 最終問題の場合
        setPage('result')

      } else {
        // 次の問題へ
        setCurrentIndex(currentIndex + 1)
        setSelectedAnswer(null)
        setSubmitted(false)
      }

    }, AUTO_NEXT_DELAY)

    // 中断・画面移動時にタイマーを解除
    return () => {
      window.clearTimeout(timer)
    }

  }, [
    page,
    grading,
    submitted,
    currentIndex,
    quizQuestions.length
  ])

  // ========================================
  // ホーム画面へ戻る
  // ========================================

  function returnHome() {
    if (page === 'quiz') {
      const confirmed = window.confirm(
        '回答を中断して問題集一覧に戻りますか？\n今回の回答結果は保存されません。\n登録した復習問題は維持されます。'
      )

      if (!confirmed) return
    }

    setPage('home')
  }

  // ========================================
  // PCキーボード操作
  // ========================================

  useEffect(() => {
    if (page !== 'quiz') return

    const handler = (
      event: KeyboardEvent
    ) => {
      if (
        event.repeat ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey
      ) {
        return
      }

      // 数字キーで回答
      if (
        ['1', '2', '3', '4'].includes(
          event.key
        )
      ) {
        event.preventDefault()
        selectAnswer(Number(event.key))
      }

      // Bキーで復習問題の登録・解除
      if (
        event.key.toLowerCase() === 'b' &&
        currentQuestion
      ) {
        event.preventDefault()
        toggleBookmark(currentQuestion.id)
      }
    }

    window.addEventListener(
      'keydown',
      handler
    )

    return () => {
      window.removeEventListener(
        'keydown',
        handler
      )
    }
  })

  // 画面遷移時に上部へ移動

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [page, currentIndex])

  // ========================================
  // 読み込み画面
  // ========================================

  if (loading) {
    return (
      <div className="status-screen">
        <div className="spinner" />
        <p>問題データを読み込み中...</p>
      </div>
    )
  }

  // ========================================
  // エラー画面
  // ========================================

  if (error) {
    return (
      <div className="status-screen">
        <XCircle size={42} />

        <h2>読み込みエラー</h2>
        <p>{error}</p>

        <button
          className="primary-button"
          onClick={() => window.location.reload()}
        >
          再読み込み
        </button>
      </div>
    )
  }

  // ========================================
  // メインUI
  // ========================================

  return (
    <div className="app">

      {/* ヘッダー */}

      <header className="app-header">
        <div className="header-inner">

          <button
            className="brand"
            onClick={returnHome}
          >
            <div className="brand-icon">
              <GraduationCap size={26} />
            </div>

            <div>
              <strong>映像工学特論</strong>
              <small>小テストアプリ</small>
            </div>
          </button>

          {page === 'home' ? (
            <button
              className="settings-button"
              onClick={() => setPage('settings')}
            >
              <Settings size={20} />
              <span>設定</span>
            </button>
          ) : (
            <button
              className="icon-button"
              onClick={returnHome}
              aria-label="ホームに戻る"
            >
              <Home size={20} />
            </button>
          )}

        </div>
      </header>

      <main className={`main-content page-${page}`}>

        {storageError && (
          <p
            className="storage-warning"
            role="status"
          >
            ブラウザへのデータ保存ができません。
            設定や復習問題が再読み込み時に消える可能性があります。
          </p>
        )}

        {/* ========================================
            ホーム画面
            ======================================== */}

        {page === 'home' && (
          <>
            <div className="page-heading">
              <span className="eyebrow">
                QUIZ COLLECTION
              </span>

              <h1>問題集</h1>

              <p>
                学習する問題集を選択してください。
              </p>
            </div>

            {/* 統計カード */}

            <div className="stats-grid">

              <div className="stat-card">
                <span>出題可能数</span>

                <strong>
                  {availableQuestions.length}
                  <small>問</small>
                </strong>
              </div>

              <div className="stat-card">
                <span>問題集</span>

                <strong>
                  {sections.length}
                  <small>回分</small>
                </strong>
              </div>

            </div>

            {/* 全出題 */}

            <button
              className="all-quiz-card"
              onClick={startAllQuiz}
              disabled={
                availableQuestions.length === 0
              }
            >
              <div className="all-quiz-icon">
                <Layers size={27} />
              </div>

              <div className="card-text">
                <strong>全出題</strong>

                <span>
                  第2回〜第11回・全
                  {availableQuestions.length}問
                </span>
              </div>

              <ChevronRight size={21} />
            </button>

            {/* ミックス出題 */}

            <button
              className="mix-card"
              onClick={() => setPage('mix')}
            >
              <div className="mix-icon">
                <Shuffle size={27} />
              </div>

              <div className="card-text">
                <strong>ミックス出題</strong>

                <span>
                  出題する問題集を選択
                </span>
              </div>

              <ChevronRight size={21} />
            </button>

            {/* 間違えた問題 */}

            <button
              className="bookmark-collection-card"
              onClick={() => setPage('bookmarks')}
            >
              <div className="bookmark-collection-icon">
                <BookmarkCheck size={26} />
              </div>

              <div className="card-text">
                <strong>間違えた問題</strong>

                <span>
                  不正解・チェックした問題を復習
                </span>
              </div>

              <span className="bookmark-count">
                {bookmarkedQuestions.length}問
              </span>

              <ChevronRight size={21} />
            </button>

            {/* 現在の設定 */}

            <div className="current-settings">
              <span>現在の設定</span>

              <span>
                {order === 'normal'
                  ? '順番に解く'
                  : 'ランダム出題'}

                {' / '}

                {choiceOrder === 'normal'
                  ? '選択肢固定'
                  : '選択肢ランダム'}

                {' / '}

                {grading === 'instant'
                  ? '即時採点'
                  : '一括採点'}
              </span>
            </div>

            {/* 各回の問題集 */}

            <h2 className="section-heading">
              問題集一覧
            </h2>

            <div className="section-grid">

              {sections.map(section => {
                const count =
                  availableQuestions.filter(
                    q => q.section === section
                  ).length

                return (
                  <button
                    key={section}
                    className="section-card"
                    disabled={count === 0}
                    onClick={() =>
                      startSectionQuiz(section)
                    }
                  >
                    <div className="book-icon">
                      <BookOpen size={22} />
                    </div>

                    <div className="card-text">
                      <strong>
                        第{section}回 問題集
                      </strong>

                      <span>全{count}問</span>
                    </div>

                    <ChevronRight size={19} />
                  </button>
                )
              })}

            </div>

            <p className="footnote">
              第7回の問4は問題文確認中のため出題対象外です。
            </p>
          </>
        )}

        {/* ========================================
            設定画面
            ======================================== */}

        {page === 'settings' && (
          <>
            <button
              className="back-button"
              onClick={() => setPage('home')}
            >
              <ChevronLeft size={18} />
              問題集一覧
            </button>

            <div className="page-heading">
              <span className="eyebrow">
                SETTINGS
              </span>

              <h1>設定</h1>

              <p>
                アプリの外観や出題方法を変更できます。
              </p>
            </div>

            {/* 外観 */}

            <div className="panel">
              <h2>外観</h2>

              <p className="settings-description">
                アプリのテーマを選択します。
              </p>

              <div className="option-grid">

                <SettingOption
                  active={theme === 'dark'}
                  icon={<Moon size={23} />}
                  title="ダークテーマ"
                  description="黒を基調とした外観"
                  onClick={() =>
                    updatePreference(
                      'theme',
                      'dark'
                    )
                  }
                />

                <SettingOption
                  active={theme === 'light'}
                  icon={<Sun size={23} />}
                  title="ライトテーマ"
                  description="白を基調とした外観"
                  onClick={() =>
                    updatePreference(
                      'theme',
                      'light'
                    )
                  }
                />

              </div>
            </div>

            {/* 問題の出題順序 */}

            <div className="panel">
              <h2>出題順序</h2>

              <p className="settings-description">
                問題を出題する順番を設定します。
              </p>

              <div className="option-grid">

                <SettingOption
                  active={order === 'normal'}
                  icon={<ListOrdered size={23} />}
                  title="順番に解く"
                  description="掲載順に出題"
                  onClick={() =>
                    updatePreference(
                      'order',
                      'normal'
                    )
                  }
                />

                <SettingOption
                  active={order === 'random'}
                  icon={<Shuffle size={23} />}
                  title="ランダム"
                  description="問題の順番を変更"
                  onClick={() =>
                    updatePreference(
                      'order',
                      'random'
                    )
                  }
                />

              </div>
            </div>

            {/* 選択肢の表示順序 */}

            <div className="panel">
              <h2>選択肢の表示順序</h2>

              <p className="settings-description">
                各問題の4つの選択肢の並び順を設定します。
              </p>

              <div className="option-grid">

                <SettingOption
                  active={choiceOrder === 'normal'}
                  icon={<ListOrdered size={23} />}
                  title="原本どおり"
                  description="選択肢の順番を固定"
                  onClick={() =>
                    updatePreference(
                      'choiceOrder',
                      'normal'
                    )
                  }
                />

                <SettingOption
                  active={choiceOrder === 'random'}
                  icon={<Shuffle size={23} />}
                  title="ランダム"
                  description="選択肢をシャッフル"
                  onClick={() =>
                    updatePreference(
                      'choiceOrder',
                      'random'
                    )
                  }
                />

              </div>
            </div>

            {/* 採点方法 */}

            <div className="panel">
              <h2>採点方法</h2>

              <p className="settings-description">
                正解を確認するタイミングを設定します。
              </p>

              <div className="option-grid">

                <SettingOption
                  active={grading === 'instant'}
                  icon={<CheckCircle2 size={23} />}
                  title="即時採点"
                  description="正誤表示後に自動で次へ"
                  onClick={() =>
                    updatePreference(
                      'grading',
                      'instant'
                    )
                  }
                />

                <SettingOption
                  active={grading === 'end'}
                  icon={<Settings2 size={23} />}
                  title="全問終了後に採点"
                  description="回答後すぐに次の問題へ"
                  onClick={() =>
                    updatePreference(
                      'grading',
                      'end'
                    )
                  }
                />

              </div>

              <div className="summary-row">
                <span>即時採点の正誤表示時間</span>

                <strong>
                  {AUTO_NEXT_DELAY / 1000}秒
                </strong>
              </div>
            </div>

            {/* 復習問題集 */}

            <div className="panel">
              <h2>復習問題集</h2>

              <p className="settings-description">
                不正解の問題は自動的に
                「間違えた問題」へ追加されます。
                ブックマークを押すことで、
                手動で登録・解除することもできます。
              </p>

              <div className="summary-row">
                <span>現在の登録問題数</span>

                <strong>
                  {bookmarkedQuestions.length}問
                </strong>
              </div>

              <button
                className="text-button"
                onClick={() => setPage('bookmarks')}
              >
                復習問題集を管理
                <ChevronRight size={16} />
              </button>
            </div>

            <button
              className="primary-button"
              onClick={() => setPage('home')}
            >
              <Check size={20} />
              設定を完了
            </button>

            <p className="footnote">
              設定と復習問題集は、
              お使いのブラウザに自動保存されます。
            </p>

          </>
        )}

        {/* ========================================
            ミックス出題範囲選択画面
            ======================================== */}

        {page === 'mix' && (
          <>
            <button
              className="back-button"
              onClick={() => setPage('home')}
            >
              <ChevronLeft size={18} />
              問題集一覧
            </button>

            <div className="page-heading">
              <span className="eyebrow">
                MIX QUIZ
              </span>

              <h1>ミックス出題</h1>

              <p>
                出題する問題集を選択してください。
              </p>
            </div>

            <div className="panel">
              <h2>出題範囲</h2>

              <button
                className="text-button"
                onClick={() =>
                  setSelectedSections(
                    selectedSections.length ===
                    sections.length
                      ? []
                      : [...sections]
                  )
                }
              >
                {selectedSections.length ===
                 sections.length
                  ? 'すべて解除'
                  : 'すべて選択'}
              </button>

              <div className="mix-selection-grid">

                {sections.map(section => {
                  const count =
                    availableQuestions.filter(
                      q => q.section === section
                    ).length

                  const active =
                    selectedSections.includes(
                      section
                    )

                  return (
                    <button
                      key={section}
                      className={
                        `selection-item mix-section-item ${
                          active ? 'active' : ''
                        }`
                      }
                      aria-pressed={active}
                      onClick={() =>
                        toggleSection(section)
                      }
                    >
                      <div>
                        <strong>第{section}回</strong>
                        <small>全{count}問</small>
                      </div>

                      {active && <Check size={20} />}
                    </button>
                  )
                })}

              </div>

              <div className="start-summary">
                <span>
                  {selectedSections.length}回分を選択中
                </span>

                <strong>
                  全{selectedCount}問
                </strong>
              </div>
            </div>

            {/* 現在の設定 */}

            <div className="panel mix-settings-summary">
              <h2>現在の設定</h2>

              <div className="summary-row">
                <span>出題順序</span>

                <strong>
                  {order === 'normal'
                    ? '順番に解く'
                    : 'ランダム'}
                </strong>
              </div>

              <div className="summary-row">
                <span>選択肢</span>

                <strong>
                  {choiceOrder === 'normal'
                    ? '原本どおり'
                    : 'ランダム'}
                </strong>
              </div>

              <div className="summary-row">
                <span>採点方法</span>

                <strong>
                  {grading === 'instant'
                    ? '即時採点'
                    : '全問終了後に採点'}
                </strong>
              </div>
            </div>

            <button
              className="primary-button"
              disabled={selectedCount === 0}
              onClick={startMixQuiz}
            >
              問題を開始
              <ChevronRight size={20} />
            </button>

          </>
        )}

        {/* ========================================
            間違えた問題・復習問題集
            ======================================== */}

        {page === 'bookmarks' && (
          <>
            <button
              className="back-button"
              onClick={() => setPage('home')}
            >
              <ChevronLeft size={18} />
              問題集一覧
            </button>

            <div className="page-heading">
              <span className="eyebrow">
                REVIEW COLLECTION
              </span>

              <h1>間違えた問題</h1>

              <p>
                不正解の問題やチェックした問題を
                まとめて復習できます。
              </p>
            </div>

            <div className="bookmark-stat-card">

              <div className="bookmark-stat-icon">
                <BookmarkCheck size={32} />
              </div>

              <div>
                <span>登録問題数</span>

                <strong>
                  {bookmarkedQuestions.length}
                  <small>問</small>
                </strong>
              </div>

            </div>

            <button
              className="primary-button bookmark-start-button"
              disabled={
                bookmarkedQuestions.length === 0
              }
              onClick={startBookmarkQuiz}
            >
              <Play size={20} />

              全{bookmarkedQuestions.length}問を解く
            </button>

            <div className="bookmark-list-heading">
              <h2>登録問題一覧</h2>

              <span>
                {bookmarkedQuestions.length}問
              </span>
            </div>

            {bookmarkedQuestions.length === 0 ? (
              <div className="empty-state">

                <div className="empty-icon">
                  <Bookmark size={38} />
                </div>

                <h3>
                  登録されている問題はありません
                </h3>

                <p>
                  問題に不正解だった場合や、
                  ブックマークを押した場合に
                  ここへ追加されます。
                </p>

                <button
                  className="secondary-button"
                  onClick={returnHome}
                >
                  問題集一覧に戻る
                </button>

              </div>
            ) : (
              <div className="bookmark-list">

                {bookmarkedQuestions.map(q => (
                  <article
                    className="bookmark-list-card"
                    key={q.id}
                  >
                    <div className="bookmark-list-main">

                      <span className="question-tag">
                        第{q.section}回・問{q.number}
                      </span>

                      <div className="bookmark-question">
                        <MathText text={q.question} />
                      </div>

                    </div>

                    <BookmarkButton
                      marked={true}
                      onClick={() =>
                        toggleBookmark(q.id)
                      }
                    />
                  </article>
                ))}

              </div>
            )}

            <p className="footnote">
              ブックマークを押すと登録を解除できます。
              正解した問題も、
              チェックを外すまでは登録され続けます。
            </p>

          </>
        )}

        {/* ========================================
            問題回答画面
            ======================================== */}

        {page === 'quiz' && currentQuestion && (
          <>
            <div className="quiz-top">

              <button
                className="icon-button"
                onClick={returnHome}
                aria-label="中断する"
              >
                <X size={23} />
              </button>

              <strong>{sessionTitle}</strong>

              <span>
                {currentIndex + 1}
                {' / '}
                {quizQuestions.length}
              </span>

            </div>

            {/* 進捗バー */}

            <div
              className="progress-track"
              role="progressbar"
              aria-valuenow={currentIndex + 1}
              aria-valuemin={0}
              aria-valuemax={quizQuestions.length}
              aria-label="出題進捗"
            >
              <div
                className="progress-fill"
                style={{
                  width: `${
                    (currentIndex + 1) /
                    quizQuestions.length * 100
                  }%`
                }}
              />
            </div>

            {/* 問題文とブックマーク */}

            <div className="question-card">

              <div className="question-header">

                <span className="question-tag">
                  第{currentQuestion.section}回・
                  問{currentQuestion.number}
                </span>

                <BookmarkButton
                  marked={isBookmarked(
                    currentQuestion.id
                  )}
                  onClick={() =>
                    toggleBookmark(
                      currentQuestion.id
                    )
                  }
                  showLabel={true}
                />

              </div>

              <div className="question-text">
                <MathText
                  text={currentQuestion.question}
                />
              </div>

            </div>

            {/* 選択肢 */}

            <div
              className="choices"
              key={currentQuestion.id}
            >

              {currentQuestion.choices.map(
                (choice, index) => {
                  const number = index + 1

                  const isSelected =
                    selectedAnswer === number

                  const isCorrect =
                    submitted &&
                    number ===
                    currentQuestion.correctAnswer

                  const isWrong =
                    submitted &&
                    isSelected &&
                    !isCorrect

                  return (
                    <button
                      key={index}
                      className={[
                        'choice-button',
                        isSelected ? 'selected' : '',
                        isCorrect ? 'correct' : '',
                        isWrong ? 'wrong' : ''
                      ].join(' ')}
                      onClick={() =>
                        selectAnswer(number)
                      }
                      disabled={submitted}
                      aria-pressed={isSelected}
                    >
                      <span className="choice-number">
                        {isCorrect
                          ? <Check size={19} />
                          : isWrong
                            ? <X size={19} />
                            : number}
                      </span>

                      <span className="choice-text">
                        <MathText text={choice} />
                      </span>

                    </button>
                  )
                }
              )}

            </div>

            {/* 未回答時の説明 */}

            {!submitted && (
              <p className="answer-instruction">
                {grading === 'instant'
                  ? '選択肢を押すと採点され、自動で次の問題へ進みます。'
                  : '選択肢を押すと次の問題へ進みます。'}
              </p>
            )}

            {/* 即時採点結果 */}

            {submitted && (
              <>
                <div
                  className={`feedback ${
                    selectedAnswer ===
                    currentQuestion.correctAnswer
                      ? 'feedback-correct'
                      : 'feedback-wrong'
                  }`}
                  role="status"
                >

                  {selectedAnswer ===
                   currentQuestion.correctAnswer
                    ? <CheckCircle2 size={25} />
                    : <XCircle size={25} />}

                  <div>
                    <strong>
                      {selectedAnswer ===
                       currentQuestion.correctAnswer
                        ? '正解！'
                        : '不正解'}
                    </strong>

                    <p>
                      正解：
                      {currentQuestion.correctAnswer}
                      {'. '}

                      <MathText
                        text={
                          currentQuestion.choices[
                            currentQuestion.correctAnswer - 1
                          ]
                        }
                      />
                    </p>

                    {selectedAnswer !==
                     currentQuestion.correctAnswer && (
                      <small className="auto-bookmark-message">
                        {isBookmarked(currentQuestion.id)
                          ? '復習問題集に登録済みです。'
                          : '復習問題集の登録を解除しました。'}
                      </small>
                    )}

                  </div>
                </div>

                {/* 復習問題集への登録状態 */}

                <div className="bookmark-status">

                  <div>
                    {isBookmarked(currentQuestion.id)
                      ? <BookmarkCheck size={19} />
                      : <Bookmark size={19} />}

                    <span>
                      {isBookmarked(currentQuestion.id)
                        ? '復習問題集に登録済み'
                        : '復習問題集に未登録'}
                    </span>
                  </div>

                  <button
                    className="text-button"
                    onClick={() =>
                      toggleBookmark(
                        currentQuestion.id
                      )
                    }
                  >
                    {isBookmarked(currentQuestion.id)
                      ? '解除'
                      : '登録'}
                  </button>

                </div>

                {/* 自動遷移カウントダウン */}

                <div
                  className="auto-next-container"
                  key={`countdown-${currentQuestion.id}`}
                >

                  <div
                    className="auto-next-track"
                    aria-hidden="true"
                  >
                    <div
                      className="auto-next-fill"
                      style={{
                        animationDuration:
                          `${AUTO_NEXT_DELAY}ms`
                      }}
                    />
                  </div>

                  <p className="auto-next-caption">
                    {currentIndex + 1 ===
                     quizQuestions.length
                      ? 'まもなく結果画面へ移動します...'
                      : 'まもなく次の問題へ移動します...'}
                  </p>

                </div>

              </>
            )}

            {/* PCキーボード操作 */}

            <p className="keyboard-hint">
              1〜4：回答　B：復習登録・解除
            </p>

          </>
        )}

        {/* ========================================
            結果画面
            ======================================== */}

        {page === 'result' && (
          <>
            <div className="page-heading center">
              <span className="eyebrow">
                QUIZ RESULT
              </span>

              <h1>結果</h1>
              <p>{sessionTitle}</p>
            </div>

            <div className="score-card">

              <div className="score-ring">

                <svg viewBox="0 0 200 200">

                  <circle
                    className="ring-bg"
                    cx="100"
                    cy="100"
                    r="84"
                  />

                  {accuracy > 0 && (
                    <circle
                      className="ring-value"
                      cx="100"
                      cy="100"
                      r="84"
                      strokeDasharray={`${
                        2 * Math.PI * 84 *
                        accuracy / 100
                      } ${2 * Math.PI * 84}`}
                    />
                  )}

                </svg>

                <div className="score-label">
                  <span>正答率</span>

                  <strong>
                    {accuracy}
                    <small>%</small>
                  </strong>
                </div>

              </div>

              <div className="score-total">
                <strong>{correctCount}</strong>
                {' / '}
                {quizQuestions.length}問正解
              </div>

              <div className="result-stats">

                <div>
                  <CheckCircle2
                    className="green"
                    size={22}
                  />

                  <span>正解</span>
                  <strong>{correctCount}問</strong>
                </div>

                <div>
                  <XCircle
                    className="red"
                    size={22}
                  />

                  <span>不正解</span>

                  <strong>
                    {wrongQuestions.length}問
                  </strong>
                </div>

              </div>
            </div>

            {/* 復習問題集の登録状況 */}

            <div className="result-bookmark-info">

              <BookmarkCheck size={24} />

              <div>
                <strong>
                  復習問題集
                </strong>

                <p>
                  現在の登録問題数：
                  {bookmarkedQuestions.length}問
                </p>
              </div>

            </div>

            <div className="result-actions">

              <button
                className="primary-button"
                onClick={() => setPage('review')}
              >
                <BookOpen size={20} />
                解答を確認
              </button>

              {wrongQuestions.length > 0 && (
                <button
                  className="secondary-button"
                  onClick={() =>
                    startQuiz(
                      wrongQuestions,
                      '不正解問題の復習'
                    )
                  }
                >
                  <RotateCcw size={20} />

                  今回間違えた問題を解く
                  （{wrongQuestions.length}問）
                </button>
              )}

              <button
                className="secondary-button"
                onClick={() =>
                  startQuiz(
                    quizQuestions,
                    sessionTitle
                  )
                }
              >
                <RotateCcw size={20} />
                もう一度解く
              </button>

              <button
                className="secondary-button"
                onClick={() => setPage('bookmarks')}
              >
                <BookmarkCheck size={20} />
                復習問題集を開く
              </button>

              <button
                className="text-button"
                onClick={returnHome}
              >
                問題集一覧に戻る
              </button>

            </div>

          </>
        )}

        {/* ========================================
            解答確認画面
            ======================================== */}

        {page === 'review' && (
          <>
            <button
              className="back-button"
              onClick={() => setPage('result')}
            >
              <ChevronLeft size={18} />
              結果に戻る
            </button>

            <div className="page-heading">
              <span className="eyebrow">
                ANSWER REVIEW
              </span>

              <h1>解答の確認</h1>

              <p>
                {correctCount}
                {' / '}
                {quizQuestions.length}問正解
              </p>
            </div>

            {/* 絞り込み */}

            <div className="filter-tabs">

              <button
                className={
                  !wrongOnly ? 'active' : ''
                }
                onClick={() => setWrongOnly(false)}
              >
                すべて
              </button>

              <button
                className={
                  wrongOnly ? 'active' : ''
                }
                onClick={() => setWrongOnly(true)}
              >
                不正解のみ
              </button>

            </div>

            {/* 解答一覧 */}

            <div className="review-list">

              {(wrongOnly
                ? wrongQuestions
                : quizQuestions
              ).map(q => {
                const isCorrect =
                  answers[q.id] === q.correctAnswer

                const expanded =
                  expandedQuestion === q.id

                return (
                  <div
                    className="review-card"
                    key={q.id}
                  >

                    <div className="review-card-top">

                      <button
                        className="review-heading"
                        aria-expanded={expanded}
                        onClick={() =>
                          setExpandedQuestion(
                            expanded ? null : q.id
                          )
                        }
                      >

                        <strong>
                          第{q.section}回・問{q.number}
                        </strong>

                        <span
                          className={
                            isCorrect ? 'green' : 'red'
                          }
                        >
                          {isCorrect
                            ? <CheckCircle2 size={18} />
                            : <XCircle size={18} />}

                          {isCorrect
                            ? '正解'
                            : '不正解'}
                        </span>

                        <ChevronRight
                          size={18}
                          className={
                            expanded
                              ? 'expanded-chevron'
                              : ''
                          }
                        />

                      </button>

                      <BookmarkButton
                        marked={isBookmarked(q.id)}
                        onClick={() =>
                          toggleBookmark(q.id)
                        }
                      />

                    </div>

                    {expanded && (
                      <div className="review-detail">

                        <div className="review-question">
                          <MathText text={q.question} />
                        </div>

                        {q.choices.map(
                          (choice, index) => (
                            <div
                              key={index}
                              className={`review-choice ${
                                index + 1 === q.correctAnswer
                                  ? 'review-correct'
                                  : index + 1 === answers[q.id]
                                    ? 'review-wrong'
                                    : ''
                              }`}
                            >
                              <MathText
                                text={`${index + 1}. ${choice}`}
                              />
                            </div>
                          )
                        )}

                        <p>
                          あなたの回答：
                          {answers[q.id] ?? '未回答'}
                        </p>

                        <p className="green">
                          正解：{q.correctAnswer}
                        </p>

                        {q.answerSource === 'inferred' && (
                          <small className="muted">
                            ※ この問題は推定正答を採用しています。
                          </small>
                        )}

                        <div className="review-bookmark-row">

                          <BookmarkButton
                            marked={isBookmarked(q.id)}
                            onClick={() =>
                              toggleBookmark(q.id)
                            }
                            showLabel={true}
                          />

                        </div>

                      </div>
                    )}

                  </div>
                )
              })}

              {wrongOnly &&
               wrongQuestions.length === 0 && (
                <p className="center muted">
                  不正解の問題はありません。
                </p>
              )}

            </div>

            <button
              className="secondary-button"
              onClick={() => setPage('result')}
            >
              結果に戻る
            </button>

          </>
        )}

      </main>

      <footer className="app-footer">
        映像工学特論 — 小テストアプリ
      </footer>

    </div>
  )
}

export default App
