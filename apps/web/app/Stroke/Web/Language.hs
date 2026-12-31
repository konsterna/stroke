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
-- What is NOT here: the console and the error wording. Those
-- are the core's English text, and their presentation is a
-- separate redesign (issue #88); localization deliberately
-- stops at the chrome. The product's name, Stroke, is a name
-- in every language and is not a word in this record.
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
  }
  deriving (Eq, Show)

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
      }
