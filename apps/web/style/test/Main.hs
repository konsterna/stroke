module Main (main) where

import qualified Data.Text as Text
import Stroke.Web.Classes
  ( activityControlClass
  , activityControlsClass
  , buildStampClass
  , charactersClass
  , consoleClass
  , fileMenuButtonClass
  , fileMenuClass
  , fileMenuItemClass
  , fileMenuListClass
  , memoClass
  , menuScrimClass
  , panesClass
  , pictureClass
  , playSoundClass
  , rightColumnClass
  , soundControlsClass
  , stageClass
  , tempoButtonClass
  , tempoClass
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
        , ("sound controls class is the shared constant", soundControlsClass == "sound-controls")
        , ("the sound controls are styled", Text.isInfixOf ("." <> soundControlsClass) shellCss)
        , ("tempo class is the shared constant", tempoClass == "tempo")
        , ("the tempo control is styled", Text.isInfixOf ("." <> tempoClass) shellCss)
        , ("tempo button class is the shared constant", tempoButtonClass == "tempo-button")
        , ("the tempo button is styled", Text.isInfixOf ("." <> tempoButtonClass) shellCss)
        , ("activity controls class is the shared constant", activityControlsClass == "activity-controls")
        , ("the activity controls are styled", Text.isInfixOf ("." <> activityControlsClass) shellCss)
        , ("activity control class is the shared constant", activityControlClass == "activity-control")
        , ("the activity control is styled", Text.isInfixOf ("." <> activityControlClass) shellCss)
        , ("file menu class is the shared constant", fileMenuClass == "file-menu")
        , ("the file menu is styled", Text.isInfixOf ("." <> fileMenuClass) shellCss)
        , ("file menu button class is the shared constant", fileMenuButtonClass == "file-menu-button")
        , ("the file menu button is styled", Text.isInfixOf ("." <> fileMenuButtonClass) shellCss)
        , ("file menu list class is the shared constant", fileMenuListClass == "file-menu-list")
        , ("the file menu list is styled", Text.isInfixOf ("." <> fileMenuListClass) shellCss)
        , ("file menu item class is the shared constant", fileMenuItemClass == "file-menu-item")
        , ("the file menu item is styled", Text.isInfixOf ("." <> fileMenuItemClass) shellCss)
        , ("menu scrim class is the shared constant", menuScrimClass == "menu-scrim")
        , ("the menu scrim is styled", Text.isInfixOf ("." <> menuScrimClass) shellCss)
        , ("no Blockly selector is generated", not (Text.isInfixOf ".blockly" shellCss))
        ]
  case filter (not . snd) checks of
    [] -> putStrLn ("stroke-style-tests: " <> show (length checks) <> " checks passed")
    failures -> do
      mapM_ (hPutStrLn stderr . ("FAILED: " <>) . fst) failures
      exitFailure
