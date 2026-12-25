module Main (main) where

import qualified Data.Text as Text
import Stroke.Web.Classes
  ( buildStampClass
  , charactersClass
  , consoleClass
  , memoClass
  , panesClass
  , pictureClass
  , playSoundClass
  , rightColumnClass
  , stageClass
  , toolbarClass
  )
import Stroke.Web.Styles (shellCss)
import System.Exit (exitFailure)
import System.IO (hPutStrLn, stderr)

-- | The stylesheet contract, as executable checks: Stroke's own
-- classes are the shared constants, the narrow media query is
-- present, and no Blockly-owned selector has crossed the boundary
-- into Clay (ADR 0014).
main :: IO ()
main = do
  let checks =
        [ ("right column class is the shared constant", rightColumnClass == "right-column")
        , ("stage class is the shared constant", stageClass == "stage")
        , ("console class is the shared constant", consoleClass == "console")
        , ("characters class is the shared constant", charactersClass == "characters")
        , ("the wide shell is rendered", Text.isInfixOf "#stroke-app" shellCss)
        , ("the right column selector uses the constant", Text.isInfixOf ("." <> rightColumnClass) shellCss)
        , ("the narrow media query is rendered", Text.isInfixOf "@media" shellCss && Text.isInfixOf "(max-width: 720px)" shellCss)
        , ("toolbar class is the shared constant", toolbarClass == "toolbar")
        , ("panes class is the shared constant", panesClass == "panes")
        , ("build stamp class is the shared constant", buildStampClass == "build-stamp")
        , ("the toolbar is styled", Text.isInfixOf ("." <> toolbarClass) shellCss)
        , ("the panes row is styled", Text.isInfixOf ("." <> panesClass) shellCss)
        , ("the toolbar wears the complementary ground", Text.isInfixOf "#add65c" shellCss)
        , ("the Blocks button is styled", Text.isInfixOf "#blocks-button" shellCss)
        , ("the palette backdrop is styled", Text.isInfixOf "#palette-backdrop" shellCss)
        , ("picture class is the shared constant", pictureClass == "picture")
        , ("memo class is the shared constant", memoClass == "memo")
        , ("the picture canvas is styled", Text.isInfixOf ("." <> pictureClass) shellCss)
        , ("play sound class is the shared constant", playSoundClass == "play-sound")
        , ("the play control is styled", Text.isInfixOf ("." <> playSoundClass) shellCss)
        , ("no Blockly selector is generated", not (Text.isInfixOf ".blockly" shellCss))
        ]
  case filter (not . snd) checks of
    [] -> putStrLn ("stroke-style-tests: " <> show (length checks) <> " checks passed")
    failures -> do
      mapM_ (hPutStrLn stderr . ("FAILED: " <>) . fst) failures
      exitFailure
