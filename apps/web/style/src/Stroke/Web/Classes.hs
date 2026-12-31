-- | The names Stroke's own shell answers to: the class names and
-- ids of the elements the Miso view renders and the stylesheet
-- dresses.
--
-- The functional concept this module demonstrates is the single
-- source of truth. A class name is a value used in two places -
-- the view that puts it on an element ('Main.viewModel' in the
-- web shell) and the stylesheet that styles it
-- ('Stroke.Web.Styles') - and a name with two spellings in two
-- files is a bug waiting for one of them to move. Here each name
-- is written once, as a constant, and both sides import it. The
-- id of the workspace is here for the same reason; the ids the
-- glue creates for its own furniture (the Blocks button and the
-- palette backdrop) are also recorded here for the stylesheet,
-- with the glue's TypeScript holding the same strings at the
-- point of creation - the one duplication this boundary cannot
-- remove, because the two sides are different languages.
module Stroke.Web.Classes
  ( strokeAppId
  , blocklyWorkspaceId
  , consoleId
  , blocksButtonId
  , paletteBackdropId
  , toolbarClass
  , panesClass
  , logoClass
  , wordmarkClass
  , fileMenuClass
  , fileMenuButtonClass
  , fileMenuListClass
  , fileMenuItemClass
  , settingsMenuClass
  , settingsMenuButtonClass
  , settingsMenuListClass
  , settingsMenuItemClass
  , settingsSubmenuListClass
  , colorModeIconClass
  , submenuCaretClass
  , editMenuClass
  , editMenuButtonClass
  , editMenuListClass
  , editMenuItemClass
  , menuScrimClass
  , buildStampClass
  , rightColumnClass
  , stageClass
  , pictureClass
  , playSoundClass
  , soundControlsClass
  , tempoClass
  , tempoButtonClass
  , activityControlsClass
  , activityControlClass
  , memoClass
  , consoleClass
  , charactersClass
  ) where

import Data.Text (Text)

-- | The id of the shell's root element.
strokeAppId :: Text
strokeAppId = "stroke-app"

-- | The id of the element the glue injects Blockly into.
blocklyWorkspaceId :: Text
blocklyWorkspaceId = "blockly-workspace"

-- | The id of the stage console element.
consoleId :: Text
consoleId = "console"

-- | The id of the Blocks button the glue creates in the narrow
-- layout.
blocksButtonId :: Text
blocksButtonId = "blocks-button"

-- | The id of the palette backdrop the glue creates in the
-- narrow layout.
paletteBackdropId :: Text
paletteBackdropId = "palette-backdrop"

-- | The class of the toolbar across the top of the shell
-- (ADR 0016): the logo at its left, the build stamp at its
-- right.
toolbarClass :: Text
toolbarClass = "toolbar"

-- | The class of the row below the toolbar that holds the
-- panes: the workspace and the stage column side by side (in
-- the narrow layout, stacked).
panesClass :: Text
panesClass = "panes"

-- | The class of the logo image in the toolbar: the brush ring
-- (ADR 0016).
logoClass :: Text
logoClass = "logo"

-- | The class of the wordmark beside the logo: the word
-- "Stroke" as live text, so it stays crisp at any size.
wordmarkClass :: Text
wordmarkClass = "wordmark"

-- | The class of the File menu's place in the toolbar
-- (ADR 0021): the wrapper that holds the menu button and, when
-- the menu is open, its list, positioned against the button.
fileMenuClass :: Text
fileMenuClass = "file-menu"

-- | The class of the File menu's button in the toolbar: an
-- original document glyph, the word File, and a caret - the
-- menu-button form the toolbar's menus take (ADR 0021).
fileMenuButtonClass :: Text
fileMenuButtonClass = "file-menu-button"

-- | The class of the File menu's open list: the three things a
-- learner can do with a project file, dropped below the button.
fileMenuListClass :: Text
fileMenuListClass = "file-menu-list"

-- | The class of one item in the File menu's list.
fileMenuItemClass :: Text
fileMenuItemClass = "file-menu-item"

-- | The class of the Settings menu's wrapper in the toolbar
-- (ADR 0030): the gear button and, when the menu is open, its
-- list, positioned against the button - the File menu's form,
-- in the seat Scratch's arrangement gives it.
settingsMenuClass :: Text
settingsMenuClass = "settings-menu"

-- | The class of the Settings menu's button: an original gear
-- glyph and a caret, in the toolbar's menu-button form.
settingsMenuButtonClass :: Text
settingsMenuButtonClass = "settings-menu-button"

-- | The class of the Settings menu's open list: the menu's
-- items, dropped below the gear button.
settingsMenuListClass :: Text
settingsMenuListClass = "settings-menu-list"

-- | The class of one item in the Settings menu's list.
settingsMenuItemClass :: Text
settingsMenuItemClass = "settings-menu-item"

-- | The class of the Color Mode item's submenu: the two
-- palettes' names, standing to the item's right (ADR 0030).
settingsSubmenuListClass :: Text
settingsSubmenuListClass = "settings-submenu-list"

-- | The class of a Color Mode wheel icon: the small circle
-- of palette segments that stands before the Color Mode
-- item's word and before each palette's name in its submenu
-- (ADR 0030) - an original drawing in Scratch's arrangement,
-- its segments in the palette it names.
colorModeIconClass :: Text
colorModeIconClass = "color-mode-icon"

-- | The class of the submenu caret inside a Settings item:
-- the small right-pointing triangle at the item's right end.
submenuCaretClass :: Text
submenuCaretClass = "submenu-caret"

-- | The class of the Edit menu's wrapper in the toolbar
-- (ADR 0031): the pencil button and, when the menu is open,
-- its list - the third of the toolbar's menus, in the seat
-- after File that Scratch's arrangement gives it.
editMenuClass :: Text
editMenuClass = "edit-menu"

-- | The class of the Edit menu's button: Lucide's pencil,
-- the word Edit, and a caret, in the toolbar's menu-button
-- form.
editMenuButtonClass :: Text
editMenuButtonClass = "edit-menu-button"

-- | The class of the Edit menu's open list: the menu's items,
-- dropped below the pencil button.
editMenuListClass :: Text
editMenuListClass = "edit-menu-list"

-- | The class of one item in the Edit menu's list.
editMenuItemClass :: Text
editMenuItemClass = "edit-menu-item"

-- | The class of the scrim behind an open menu: a transparent
-- element over the whole page whose one job is to catch the
-- click that closes the menu.
menuScrimClass :: Text
menuScrimClass = "menu-scrim"

-- | The class of the build stamp at the toolbar's right end:
-- the release and the build it came from (ADR 0016).
buildStampClass :: Text
buildStampClass = "build-stamp"

-- | The class of the stage-and-characters column.
rightColumnClass :: Text
rightColumnClass = "right-column"

-- | The class of the stage box.
stageClass :: Text
stageClass = "stage"

-- | The class of the SVG that draws a picture value on the
-- stage (ADR 0017): the stylesheet sizes it as the stage's
-- canvas, apart from Memo's fixed portrait beside it.
pictureClass :: Text
pictureClass = "picture"

-- | The class of the stage's Play control: the button a
-- learner presses to hear a sound value, the shell rendering
-- that value through Web Audio (ADR 0020). The control is on
-- the stage, not in it, so it takes its own class rather than
-- the picture's.
playSoundClass :: Text
playSoundClass = "play-sound"

-- | The class of the stage's sound controls row (ADR 0020,
-- as amended): the Play control and the tempo control
-- standing together on the stage pane, in one row, when the
-- program's value is a sound.
soundControlsClass :: Text
soundControlsClass = "sound-controls"

-- | The class of the tempo control: the stepper and the
-- tempo's own statement ("120 beats per minute") that stand
-- beside Play. The tempo is the shell's rendering state,
-- and its control is the stage's furniture, like Play.
tempoClass :: Text
tempoClass = "tempo"

-- | The class of one tempo step button: the slower and
-- faster steps at the tempo statement's two ends, taking
-- one class so the pair reads as one control.
tempoButtonClass :: Text
tempoButtonClass = "tempo-button"

-- | The class of the activity controls' row (ADR 0026): the
-- Run, Stop, and Reset buttons of the shell's activity mode,
-- standing on the stage pane the way the Play control does.
activityControlsClass :: Text
activityControlsClass = "activity-controls"

-- | The class of one activity control: each of the row's
-- buttons takes it, so the three read as one set.
activityControlClass :: Text
activityControlClass = "activity-control"

-- | The class of the group that draws Memo inside a picture:
-- his leaf of the drawing. A hook for readers and checks, not
-- a styled class - the drawing is the artwork's own colours.
memoClass :: Text
memoClass = "memo"

-- | The class of the console inside the stage.
consoleClass :: Text
consoleClass = "console"

-- | The class of the character strip under the stage.
charactersClass :: Text
charactersClass = "characters"
