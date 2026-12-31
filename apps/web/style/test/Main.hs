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
  , settingsMenuButtonClass
  , settingsMenuClass
  , settingsMenuItemClass
  , settingsMenuListClass
  , settingsSubmenuListClass
  , colorModeIconClass
  , submenuCaretClass
  , editMenuButtonClass
  , editMenuClass
  , editMenuItemClass
  , editMenuListClass
  , soundControlsClass
  , stageClass
  , tempoButtonClass
  , tempoClass
  , toolbarClass
  )
import Stroke.Web.Styles
  ( buttonTextOnToolbarGroundHc
  , memoTealHcComponents
  , shellBorderHcComponents
  , shellCss
  , toolbarGroundHcComponents
  )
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
        , ("settings menu class is the shared constant", settingsMenuClass == "settings-menu")
        , ("the settings menu is styled", Text.isInfixOf ("." <> settingsMenuClass) shellCss)
        , ("settings menu button class is the shared constant", settingsMenuButtonClass == "settings-menu-button")
        , ("the settings menu button is styled", Text.isInfixOf ("." <> settingsMenuButtonClass) shellCss)
        , ("settings menu list class is the shared constant", settingsMenuListClass == "settings-menu-list")
        , ("the settings menu list is styled", Text.isInfixOf ("." <> settingsMenuListClass) shellCss)
        , ("settings menu item class is the shared constant", settingsMenuItemClass == "settings-menu-item")
        , ("the settings menu item is styled", Text.isInfixOf ("." <> settingsMenuItemClass) shellCss)
        , ("settings submenu list class is the shared constant", settingsSubmenuListClass == "settings-submenu-list")
        , ("the settings submenu list is styled", Text.isInfixOf ("." <> settingsSubmenuListClass) shellCss)
        , ("color mode icon class is the shared constant", colorModeIconClass == "color-mode-icon")
        , ("the color mode icon is styled", Text.isInfixOf ("." <> colorModeIconClass) shellCss)
        , ("submenu caret class is the shared constant", submenuCaretClass == "submenu-caret")
        , ("the submenu caret is styled", Text.isInfixOf ("." <> submenuCaretClass) shellCss)
        , ("edit menu class is the shared constant", editMenuClass == "edit-menu")
        , ("the edit menu is styled", Text.isInfixOf ("." <> editMenuClass) shellCss)
        , ("edit menu button class is the shared constant", editMenuButtonClass == "edit-menu-button")
        , ("the edit menu button is styled", Text.isInfixOf ("." <> editMenuButtonClass) shellCss)
        , ("edit menu list class is the shared constant", editMenuListClass == "edit-menu-list")
        , ("the edit menu list is styled", Text.isInfixOf ("." <> editMenuListClass) shellCss)
        , ("edit menu item class is the shared constant", editMenuItemClass == "edit-menu-item")
        , ("the edit menu item is styled", Text.isInfixOf ("." <> editMenuItemClass) shellCss)
        , ("the high-contrast rules hang from the root class", Text.isInfixOf "html.stroke-high-contrast" shellCss)
        , ("the high-contrast toolbar ground is rendered", Text.isInfixOf "#607c24" shellCss)
        , ("the high-contrast button teal is rendered", Text.isInfixOf "#18695d" shellCss)
        , ("the high-contrast border is rendered", Text.isInfixOf "#546a8c" shellCss)
        , ("white on the high-contrast toolbar ground passes 4.5 to 1", contrastRatio buttonTextOnToolbarGroundHc toolbarGroundHcComponents >= 4.5)
        , ("white on the high-contrast button teal passes 4.5 to 1", contrastRatio buttonTextOnToolbarGroundHc memoTealHcComponents >= 4.5)
        , ("the high-contrast border passes 3 to 1 on white", contrastRatio shellBorderHcComponents (255, 255, 255) >= 3.0)
        , ("the high-contrast border passes 3 to 1 on the shell ground", contrastRatio shellBorderHcComponents (234, 243, 255) >= 3.0)
        , ("no Blockly selector is generated", not (Text.isInfixOf ".blockly" shellCss))
        ]
  case filter (not . snd) checks of
    [] -> putStrLn ("stroke-style-tests: " <> show (length checks) <> " checks passed")
    failures -> do
      mapM_ (hPutStrLn stderr . ("FAILED: " <>) . fst) failures
      exitFailure

-- | The WCAG contrast ratio between two colours given as
-- 8-bit components: the relative luminances, the lighter
-- over the darker, each with the standard's 0.05 lift. This
-- is the arithmetic ADR 0030's floor is stated in, computed
-- here from the palette's own exported components, so the
-- check reads the same numbers the stylesheet renders.
contrastRatio :: (Integer, Integer, Integer) -> (Integer, Integer, Integer) -> Double
contrastRatio first second =
  (lighter + 0.05) / (darker + 0.05)
  where
    firstLuminance = relativeLuminance first
    secondLuminance = relativeLuminance second
    lighter = max firstLuminance secondLuminance
    darker = min firstLuminance secondLuminance

-- | A colour's relative luminance, per WCAG: each channel
-- linearized out of its sRGB curve, then weighted.
relativeLuminance :: (Integer, Integer, Integer) -> Double
relativeLuminance (red, green, blue) =
  0.2126 * linear red + 0.7152 * linear green + 0.0722 * linear blue
  where
    linear component =
      let value = fromIntegral component / 255
       in if value <= 0.03928
            then value / 12.92
            else ((value + 0.055) / 1.055) ** 2.4
