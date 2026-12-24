{-# LANGUAGE OverloadedStrings #-}

-- | Stroke's own stylesheet, written in Clay (ADR 0014).
--
-- The functional concept this module demonstrates is a stylesheet
-- as a Haskell value: the layout is a 'Css' computation, rendered
-- to text by 'shellCss', and the names it styles are the shared
-- constants of 'Stroke.Web.Classes', so the view and the
-- stylesheet cannot disagree about a class name.
--
-- The boundary, drawn deliberately: this module owns the styles
-- of the shell Stroke itself renders - the layout, the stage, the
-- console, the character strip, and the narrow layout's furniture
-- (the Blocks button and the backdrop, which the glue creates but
-- this shell dresses). Styles that target Blockly's own DOM (the
-- @.blockly...@ selectors) are NOT here: they override a foreign
-- stylesheet on a foreign DOM, Clay's typed selectors gain
-- nothing there, and they stay in plain CSS in
-- @apps/web/site/style.css@, whose header says so.
--
-- Two Clay gaps are worked around below, both recorded in
-- ADR 0014: the media query carries an explicit @all@ because
-- Clay's 'query' requires a media type, and the console's
-- @ui-monospace@ generic family is written with Clay's raw
-- property escape because Clay's font-family API predates the
-- modern generic families.
module Stroke.Web.Styles (shellCss, shellStylesheet) where

import Clay
  ( Css
  , (?)
  , auto
  , backgroundColor
  , body
  , border
  , byClass
  , byId
  , color
  , display
  , flexDirection
  , fontFamily
  , fontSize
  , fontWeight
  , height
  , html
  , margin
  , nil
  , pct
  , position
  , px
  , query
  , render
  , rgba
  , rgb
  , sansSerif
  , solid
  , star
  , vh
  , white
  , width
  )
import qualified Clay as Clay
import qualified Clay.Box as Box
import qualified Clay.Display as Display
import qualified Clay.Elements as Elements
import qualified Clay.Flexbox as Flex
import qualified Clay.Font as Font
import qualified Clay.Geometry as Geometry
import qualified Clay.Media as Media
import qualified Clay.Selector as Selector
import qualified Clay.Size as Size
import qualified Clay.Stylesheet as Stylesheet
import Data.Text (Text)
import qualified Data.Text.Lazy as LazyText
import Stroke.Web.Classes
  ( blocklyWorkspaceId
  , blocksButtonId
  , charactersClass
  , consoleClass
  , paletteBackdropId
  , rightColumnClass
  , stageClass
  , strokeAppId
  )

-- | The rendered stylesheet, as text: what the generator writes
-- and the site serves.
shellCss :: Text
shellCss = LazyText.toStrict (render shellStylesheet)

-- Colours, named once. The teal is Memo's accent (ADR 0006): the
-- complement of the Scratch Cat's orange.
shellBackground :: Clay.Color
shellBackground = rgb 234 243 255

shellBorder :: Clay.Color
shellBorder = rgb 201 216 242

deepTeal :: Clay.Color
deepTeal = rgb 16 49 46

consoleTextColour :: Clay.Color
consoleTextColour = rgb 217 245 241

memoTeal :: Clay.Color
memoTeal = rgb 42 161 152

shadowColour :: Clay.Color
shadowColour = rgba 16 49 46 0.35

-- | A selector for one of Stroke's own classes.
byOwnClass :: Text -> Clay.Selector
byOwnClass name = star Selector.# byClass name

-- | A selector for one of Stroke's own ids.
byOwnId :: Text -> Clay.Selector
byOwnId name = star Selector.# byId name

-- | The stylesheet itself.
shellStylesheet :: Css
shellStylesheet = do
  star ? Box.boxSizing Box.borderBox

  let documentRules = do
        margin nil nil nil nil
        height (pct 100)
        fontFamily ["Helvetica Neue", "Helvetica", "Arial"] [sansSerif]
  html ? documentRules
  body ? documentRules

  byOwnId strokeAppId ? do
    display Display.flex
    height (vh 100)

  (byOwnId strokeAppId `Selector.deep` Elements.main_) ? do
    Flex.flex 1 1 (pct 0)
    position Display.relative

  byOwnId blocklyWorkspaceId ? do
    position Display.absolute
    Geometry.top nil
    Geometry.right nil
    Geometry.bottom nil
    Geometry.left nil

  byOwnClass rightColumnClass ? do
    width (Size.rem 24)
    display Display.flex
    flexDirection Flex.column
    backgroundColor shellBackground

  byOwnClass stageClass ? do
    Geometry.aspectRatio ((Geometry.%) 4 3)
    backgroundColor white
    border (px 1) solid shellBorder
    Clay.borderRadius (Size.rem 0.5) (Size.rem 0.5) (Size.rem 0.5) (Size.rem 0.5)
    margin (Size.rem 0.5) (Size.rem 0.5) (Size.rem 0.5) (Size.rem 0.5)
    Geometry.padding (Size.rem 0.5) (Size.rem 0.5) (Size.rem 0.5) (Size.rem 0.5)
    display Display.flex
    flexDirection Flex.column
    Flex.alignItems Clay.center

  (byOwnClass stageClass `Selector.deep` Elements.svg) ? do
    width (px 120)
    height (px 90)

  byOwnClass consoleClass ? do
    Flex.alignSelf Flex.stretch
    Geometry.marginTop auto
    Geometry.padding (Size.rem 0.5) (Size.rem 0.75) (Size.rem 0.5) (Size.rem 0.75)
    Clay.borderRadius (Size.rem 0.5) (Size.rem 0.5) (Size.rem 0.5) (Size.rem 0.5)
    backgroundColor deepTeal
    color consoleTextColour
    -- Clay's font-family API knows only the CSS 2.1 generic
    -- families; ui-monospace is a modern generic it cannot say,
    -- and passing it as a named family would change its meaning
    -- (a quoted name is not the generic keyword). The raw
    -- property escape says the stack exactly (ADR 0014).
    "font-family" Stylesheet.-: "ui-monospace, Menlo, Consolas, monospace"
    fontSize (Size.rem 1.05)
    Geometry.minHeight (Size.rem 2.6)

  byOwnClass charactersClass ? do
    margin nil (Size.rem 0.5) (Size.rem 0.5) (Size.rem 0.5)
    Geometry.padding (Size.rem 0.5) (Size.rem 0.75) (Size.rem 0.5) (Size.rem 0.75)
    Clay.borderRadius (Size.rem 0.5) (Size.rem 0.5) (Size.rem 0.5) (Size.rem 0.5)
    backgroundColor white
    border (px 1) solid shellBorder
    color deepTeal

  -- The narrow layout's furniture is hidden in the wide layout;
  -- the media query below dresses it.
  byOwnId blocksButtonId ? display Display.displayNone
  byOwnId paletteBackdropId ? display Display.displayNone

  narrowStyles

-- | The narrow layout (at most 720px wide - the same width the
-- glue switches behaviour at; the two must move together): the
-- shell stacks into one column, the right column becomes a strip
-- across the top, and the Blocks button and backdrop appear.
--
-- Clay's 'query' requires a media type, so the query says @all@:
-- @media all and (max-width: 720px)@, which selects exactly the
-- viewports the feature alone would (ADR 0014).
narrowStyles :: Css
narrowStyles =
  query Media.all [Media.maxWidth (px 720)] $ do
    byOwnId strokeAppId ? flexDirection Flex.column

    (byOwnId strokeAppId `Selector.deep` Elements.main_) ?
      Geometry.minHeight nil

    byOwnClass rightColumnClass ? do
      Flex.order (-1)
      width auto

    byOwnClass stageClass ? do
      flexDirection Flex.row
      Geometry.aspectRatio auto
      Flex.alignItems Clay.center

    (byOwnClass stageClass `Selector.deep` Elements.svg) ? do
      width (px 60)
      height (px 45)
      Flex.flex 0 0 auto

    byOwnClass consoleClass ? do
      Geometry.marginTop nil
      Flex.flex 1 1 (pct 0)

    byOwnClass charactersClass ? display Display.displayNone

    byOwnId blocksButtonId ? do
      display Display.block
      position Display.absolute
      Geometry.left (Size.rem 1)
      Geometry.bottom (Size.rem 1)
      Display.zIndex 70
      Geometry.padding (Size.rem 0.7) (Size.rem 1.25) (Size.rem 0.7) (Size.rem 1.25)
      border nil Clay.none white
      Clay.borderRadius (px 999) (px 999) (px 999) (px 999)
      backgroundColor memoTeal
      color white
      -- The button is the glue's element, not the Miso view's, so
      -- Clay's raw escape states the inherited family exactly;
      -- fontFamily has no inherit form (ADR 0014).
      "font-family" Stylesheet.-: "inherit"
      fontSize (Size.rem 1)
      fontWeight Font.bold
      Box.boxShadow
        ( pure
            ( Box.bsColor
                shadowColour
                (Box.shadowWithBlur nil (Size.rem 0.25) (Size.rem 0.75))
            )
        )
      Display.cursor Display.pointer

    byOwnId paletteBackdropId ? do
      display Display.block
      position Display.absolute
      Geometry.top nil
      Geometry.right nil
      Geometry.bottom nil
      Geometry.left nil
      Display.zIndex 40
      backgroundColor shadowColour

    (byOwnId paletteBackdropId Selector.# Selector.attr "hidden") ?
      display Display.displayNone
