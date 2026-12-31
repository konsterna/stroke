{-# LANGUAGE OverloadedStrings #-}

-- | The shell's languages (ADR 0032): which language the
-- chrome speaks, and the words it speaks in it.
--
-- The editor has two word surfaces. The blocks' words -
-- labels, tooltips, category names - live in the glue's
-- tables (site/labels.ts), because Blockly draws them. The
-- chrome's words - the menus, the stage's controls, the
-- mascot's name in the toolbar - are the shell's own view,
-- so they live here: one 'Words' record per language, every
-- field the word for one place on the screen. A view never
-- holds a literal word of its own; it takes the record for
-- the model's language, so a word cannot drift between the
-- places that show it, and a new language is one more record
-- (and one more table in the glue) - nothing else changes.
--
-- The tag sheets' own wordings are here too: the sheet is
-- editor furniture, and its sentences - why a tag cannot be
-- checked, and the unreadable tag's short label - are the
-- sheet speaking, so they follow the language like the menus
-- do (issue #93). What is NOT here: the console and the
-- error wording. Those are the core's English text, and
-- their presentation is a separate redesign (issue #88);
-- localization deliberately stops at the chrome - and a tag
-- reason that quotes the program's own refusal quotes the
-- console's sentence, in English, until that redesign. The
-- product's name, Stroke, is a name in every language and
-- is not a word in this record.
module Stroke.Web.Language
  ( allLanguages
  , languageCode
  , languageFromCode
  , languageName
  , Words (..)
  , wordsFor
  ) where

import Data.Text (Text)
import Stroke.Web.Types (Language (..))

-- | Every language, in the order the Language submenu lists
-- them: the source language first, then the translations in
-- the order they were settled.
allLanguages :: [Language]
allLanguages =
  [ EnglishLanguage
  , JapaneseLanguage
  , KoreanLanguage
  , SimplifiedChineseLanguage
  , TraditionalChineseLanguage
  ]

-- | A language as the code the glue stores and publishes -
-- the BCP 47 tag, the same codes the glue's tables are keyed
-- by (site/labels.ts).
languageCode :: Language -> Text
languageCode language = case language of
  EnglishLanguage -> "en"
  JapaneseLanguage -> "ja"
  KoreanLanguage -> "ko"
  SimplifiedChineseLanguage -> "zh-Hans"
  TraditionalChineseLanguage -> "zh-Hant"

-- | Read a code back: the language it names, or 'Nothing'
-- for a word this shell does not know - a store written by
-- another Stroke is not this page's language.
languageFromCode :: Text -> Maybe Language
languageFromCode code = case code of
  "en" -> Just EnglishLanguage
  "ja" -> Just JapaneseLanguage
  "ko" -> Just KoreanLanguage
  "zh-Hans" -> Just SimplifiedChineseLanguage
  "zh-Hant" -> Just TraditionalChineseLanguage
  _ -> Nothing

-- | A language's name for itself, as the Language submenu
-- lists them: a reader finds their language by its own name,
-- whatever language the page currently stands in. These are
-- the same names the glue's table file keeps.
languageName :: Language -> Text
languageName language = case language of
  EnglishLanguage -> "English"
  JapaneseLanguage -> "日本語"
  KoreanLanguage -> "한국어"
  SimplifiedChineseLanguage -> "简体中文"
  TraditionalChineseLanguage -> "繁體中文"

-- | The chrome's words in one language: one field per place
-- a word stands. The stage controls' glyphs (▶, ■, ↺) are
-- not words - they stand in the view, before these.
data Words = Words
  { settingsWord :: Text
  , fileWord :: Text
  , editWord :: Text
  , languageWord :: Text
  , colorModeWord :: Text
  , defaultWord :: Text
  , highContrastWord :: Text
  , turboModeWord :: Text
  , newWord :: Text
  , loadWord :: Text
  , saveWord :: Text
  , runWord :: Text
  , stopWord :: Text
  , resetWord :: Text
  , playWord :: Text
  , memoWord :: Text
  , tempoUnitWord :: Text
  , tagInvalidWord :: Text
  , tagCannotCheckPrefixWord :: Text
  , tagCannotCheckSuffixWord :: Text
  , tagNotFunctionPrefixWord :: Text
  , tagNotFunctionSuffixWord :: Text
  , tagGivenToActivityWord :: Text
  , tagEventsOnNonActivityWord :: Text
  , tagTickPrefixWord :: Text
  , tagTickSuffixWord :: Text
  , tagSecondWord :: Text
  , tagSecondsWord :: Text
  , tagKindNumberWord :: Text
  , tagKindTextWord :: Text
  , tagKindBoolWord :: Text
  , tagKindListWord :: Text
  , tagKindPictureWord :: Text
  , tagKindColorWord :: Text
  , tagKindSoundWord :: Text
  , tagKindEventWord :: Text
  , tagKindFunctionWord :: Text
  }
  deriving (Eq, Show)

-- The tag fields after 'tempoUnitWord' are the sheet's
-- sentences (ADR 0027). Two of them are built around an
-- insertion - the kind a claim met, a tick's span - so they
-- stand as a prefix and a suffix the insertion sits between,
-- each language's own grammar carried in its own pieces:
-- English runs "tags cannot check a picture yet", Japanese
-- runs the kind between its words, and a language whose
-- sentence needs nothing after the insertion leaves its
-- suffix empty. The kind words themselves are fields too,
-- one per kind, in the shapes the sentences take them -
-- English with its articles, the translations without.

-- | The words for a language. The Japanese record is the
-- maintainer's settled wording; the Korean and Chinese
-- records are first drafts in the same sense as the glue's
-- tables (ADR 0032) - correctable word by word, the records'
-- shape untouched.
wordsFor :: Language -> Words
wordsFor language = case language of
  EnglishLanguage ->
    Words
      { settingsWord = "Settings"
      , fileWord = "File"
      , editWord = "Edit"
      , languageWord = "Language"
      , colorModeWord = "Color Mode"
      , defaultWord = "Default"
      , highContrastWord = "High Contrast"
      , turboModeWord = "Turbo Mode"
      , newWord = "New"
      , loadWord = "Load from your computer"
      , saveWord = "Save to your computer"
      , runWord = "Run"
      , stopWord = "Stop"
      , resetWord = "Reset"
      , playWord = "Play"
      , memoWord = "Memo"
      , tempoUnitWord = " beats per minute"
      , tagInvalidWord = "Invalid Expression"
      , tagCannotCheckPrefixWord = "tags cannot check "
      , tagCannotCheckSuffixWord = " yet"
      , tagNotFunctionPrefixWord = "this block's answer is "
      , tagNotFunctionSuffixWord = ", not a function"
      , tagGivenToActivityWord =
          "this tag gives an input, but an activity takes events"
      , tagEventsOnNonActivityWord =
          "this tag gives events, but this block is not an activity"
      , tagTickPrefixWord = "a tick of "
      , tagTickSuffixWord = " is not a whole number of clock ticks"
      , tagSecondWord = "second"
      , tagSecondsWord = "seconds"
      , tagKindNumberWord = "a number"
      , tagKindTextWord = "a text"
      , tagKindBoolWord = "a boolean"
      , tagKindListWord = "a list"
      , tagKindPictureWord = "a picture"
      , tagKindColorWord = "a color"
      , tagKindSoundWord = "a sound"
      , tagKindEventWord = "an event"
      , tagKindFunctionWord = "a function"
      }
  JapaneseLanguage ->
    Words
      { settingsWord = "設定"
      , fileWord = "ファイル"
      , editWord = "編集"
      , languageWord = "言語"
      , colorModeWord = "色モード"
      , defaultWord = "標準"
      , highContrastWord = "高コントラスト"
      , turboModeWord = "ターボモード"
      , newWord = "新規"
      , loadWord = "コンピュータから読み込む"
      , saveWord = "コンピュータに保存"
      , runWord = "実行"
      , stopWord = "停止"
      , resetWord = "リセット"
      , playWord = "再生"
      , memoWord = "メモ"
      , tempoUnitWord = " 拍/分"
      , tagInvalidWord = "式エラー"
      , tagCannotCheckPrefixWord = "タグでは"
      , tagCannotCheckSuffixWord = "を確認できません"
      , tagNotFunctionPrefixWord = "このブロックの答えは"
      , tagNotFunctionSuffixWord = "で、関数ではありません"
      , tagGivenToActivityWord =
          "このタグは入力を与えますが、アクティビティが受け取るのはイベントです"
      , tagEventsOnNonActivityWord =
          "このタグはイベントを与えますが、このブロックはアクティビティではありません"
      , tagTickPrefixWord = ""
      , tagTickSuffixWord = "の刻みは時計の刻みの整数倍ではありません"
      , tagSecondWord = "秒"
      , tagSecondsWord = "秒"
      , tagKindNumberWord = "数字"
      , tagKindTextWord = "文字"
      , tagKindBoolWord = "真偽値"
      , tagKindListWord = "リスト"
      , tagKindPictureWord = "絵"
      , tagKindColorWord = "色"
      , tagKindSoundWord = "音"
      , tagKindEventWord = "イベント"
      , tagKindFunctionWord = "関数"
      }
  KoreanLanguage ->
    Words
      { settingsWord = "설정"
      , fileWord = "파일"
      , editWord = "편집"
      , languageWord = "언어"
      , colorModeWord = "색상 모드"
      , defaultWord = "기본"
      , highContrastWord = "고대비"
      , turboModeWord = "터보 모드"
      , newWord = "새로 만들기"
      , loadWord = "컴퓨터에서 불러오기"
      , saveWord = "컴퓨터에 저장"
      , runWord = "실행"
      , stopWord = "정지"
      , resetWord = "초기화"
      , playWord = "재생"
      , memoWord = "메모"
      , tempoUnitWord = " 박자/분"
      , tagInvalidWord = "잘못된 식"
      , tagCannotCheckPrefixWord = "태그로는 "
      , tagCannotCheckSuffixWord = "을(를) 확인할 수 없습니다"
      , tagNotFunctionPrefixWord = "이 블록의 답은 "
      , tagNotFunctionSuffixWord = "이며, 함수가 아닙니다"
      , tagGivenToActivityWord =
          "이 태그는 입력을 주지만, 액티비티는 이벤트를 받습니다"
      , tagEventsOnNonActivityWord =
          "이 태그는 이벤트를 주지만, 이 블록은 액티비티가 아닙니다"
      , tagTickPrefixWord = ""
      , tagTickSuffixWord = "의 틱은 시계 틱의 정수 배가 아닙니다"
      , tagSecondWord = "초"
      , tagSecondsWord = "초"
      , tagKindNumberWord = "숫자"
      , tagKindTextWord = "텍스트"
      , tagKindBoolWord = "불리언"
      , tagKindListWord = "목록"
      , tagKindPictureWord = "그림"
      , tagKindColorWord = "색상"
      , tagKindSoundWord = "소리"
      , tagKindEventWord = "이벤트"
      , tagKindFunctionWord = "함수"
      }
  SimplifiedChineseLanguage ->
    Words
      { settingsWord = "设置"
      , fileWord = "文件"
      , editWord = "编辑"
      , languageWord = "语言"
      , colorModeWord = "颜色模式"
      , defaultWord = "默认"
      , highContrastWord = "高对比度"
      , turboModeWord = "加速模式"
      , newWord = "新建"
      , loadWord = "从电脑加载"
      , saveWord = "保存到电脑"
      , runWord = "运行"
      , stopWord = "停止"
      , resetWord = "重置"
      , playWord = "播放"
      , memoWord = "Memo"
      , tempoUnitWord = " 拍/分钟"
      , tagInvalidWord = "表达式错误"
      , tagCannotCheckPrefixWord = "标签还不能检查"
      , tagCannotCheckSuffixWord = ""
      , tagNotFunctionPrefixWord = "这个块的答案是"
      , tagNotFunctionSuffixWord = "，不是函数"
      , tagGivenToActivityWord = "这个标签给出了输入，但活动接收的是事件"
      , tagEventsOnNonActivityWord = "这个标签给出了事件，但这个块不是活动"
      , tagTickPrefixWord = ""
      , tagTickSuffixWord = " 的刻度不是时钟刻度的整数倍"
      , tagSecondWord = "秒"
      , tagSecondsWord = "秒"
      , tagKindNumberWord = "数字"
      , tagKindTextWord = "文本"
      , tagKindBoolWord = "布尔值"
      , tagKindListWord = "列表"
      , tagKindPictureWord = "图画"
      , tagKindColorWord = "颜色"
      , tagKindSoundWord = "声音"
      , tagKindEventWord = "事件"
      , tagKindFunctionWord = "函数"
      }
  TraditionalChineseLanguage ->
    Words
      { settingsWord = "設定"
      , fileWord = "檔案"
      , editWord = "編輯"
      , languageWord = "語言"
      , colorModeWord = "顏色模式"
      , defaultWord = "預設"
      , highContrastWord = "高對比度"
      , turboModeWord = "加速模式"
      , newWord = "新增"
      , loadWord = "從電腦載入"
      , saveWord = "儲存到電腦"
      , runWord = "執行"
      , stopWord = "停止"
      , resetWord = "重置"
      , playWord = "播放"
      , memoWord = "Memo"
      , tempoUnitWord = " 拍/分鐘"
      , tagInvalidWord = "表達式錯誤"
      , tagCannotCheckPrefixWord = "標籤還不能檢查"
      , tagCannotCheckSuffixWord = ""
      , tagNotFunctionPrefixWord = "這個塊的答案是"
      , tagNotFunctionSuffixWord = "，不是函數"
      , tagGivenToActivityWord = "這個標籤給出了輸入，但活動接收的是事件"
      , tagEventsOnNonActivityWord = "這個標籤給出了事件，但這個塊不是活動"
      , tagTickPrefixWord = ""
      , tagTickSuffixWord = " 的刻度不是時鐘刻度的整數倍"
      , tagSecondWord = "秒"
      , tagSecondsWord = "秒"
      , tagKindNumberWord = "數字"
      , tagKindTextWord = "文本"
      , tagKindBoolWord = "布爾值"
      , tagKindListWord = "列表"
      , tagKindPictureWord = "圖畫"
      , tagKindColorWord = "顏色"
      , tagKindSoundWord = "聲音"
      , tagKindEventWord = "事件"
      , tagKindFunctionWord = "函數"
      }
