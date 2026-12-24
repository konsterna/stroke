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
  , rightColumnClass
  , stageClass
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

-- | The class of the stage-and-characters column.
rightColumnClass :: Text
rightColumnClass = "right-column"

-- | The class of the stage box.
stageClass :: Text
stageClass = "stage"

-- | The class of the console inside the stage.
consoleClass :: Text
consoleClass = "console"

-- | The class of the character strip under the stage.
charactersClass :: Text
charactersClass = "characters"
