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
-- of the shell Stroke itself renders - the layout, the toolbar,
-- the stage, the console, the character strip, and the narrow layout's furniture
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
module Stroke.Web.Styles
  ( shellCss
  , shellStylesheet
  , toolbarGroundHcComponents
  , memoTealHcComponents
  , shellBorderHcComponents
  , buttonTextOnToolbarGroundHc
  ) where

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
  , monospace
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
import qualified Clay.Pseudo as Pseudo
import qualified Clay.Selector as Selector
import qualified Clay.Size as Size
import qualified Clay.Stylesheet as Stylesheet
import Data.Text (Text)
import qualified Data.Text.Lazy as LazyText
import Stroke.Web.Classes
  ( activityControlClass
  , activityControlsClass
  , blocklyWorkspaceId
  , blocksButtonId
  , buildStampClass
  , charactersClass
  , consoleClass
  , fileMenuButtonClass
  , fileMenuClass
  , fileMenuItemClass
  , fileMenuListClass
  , logoClass
  , menuScrimClass
  , panesClass
  , paletteBackdropId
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
  , strokeAppId
  , tempoButtonClass
  , tempoClass
  , toolbarClass
  , wordmarkClass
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

-- | The toolbar's ground (ADR 0016): the complement of
-- Scratch's purple. Scratch's bar is #855CD6, whose hue is
-- 260 degrees; the hue opposite, at the same saturation and
-- lightness, is #ADD65C, a yellow-green. The homage inverts
-- the colour the way the accent inverts the Cat's orange:
-- the bar is recognisably the same place in the layout, in
-- the opposite colour. Scratch's own purple is never used.
toolbarGround :: Clay.Color
toolbarGround = rgb 173 214 92

-- The high-contrast chrome (ADR 0030): the colours the page's
-- own furniture wears in the High Contrast Color Mode, each
-- chosen against the words it carries, and exported as raw
-- components beside the colours built from them so the style
-- suite can compute the contrast ratios and check them
-- mechanically - the claim is a checked fact, not an
-- impression. The toolbar's ground darkens in its own
-- yellow-green family until white words on it pass the
-- floor; the buttons' teal darkens the same way; the borders
-- deepen until they stand clear of the white and the pale
-- shell ground alike. The console and the deep teal words on
-- light grounds already stood past the floor and do not move.
toolbarGroundHcComponents :: (Integer, Integer, Integer)
toolbarGroundHcComponents = (96, 124, 36)

toolbarGroundHC :: Clay.Color
toolbarGroundHC = rgb 96 124 36

memoTealHcComponents :: (Integer, Integer, Integer)
memoTealHcComponents = (24, 105, 93)

memoTealHC :: Clay.Color
memoTealHC = rgb 24 105 93

shellBorderHcComponents :: (Integer, Integer, Integer)
shellBorderHcComponents = (84, 106, 140)

shellBorderHC :: Clay.Color
shellBorderHC = rgb 84 106 140

-- | The text colour the toolbar and its menu buttons carry
-- in high contrast: white, named so the suite can check it
-- against the ground it stands on.
buttonTextOnToolbarGroundHc :: (Integer, Integer, Integer)
buttonTextOnToolbarGroundHc = (255, 255, 255)

-- | The class the glue sets on the page root in the High
-- Contrast Color Mode (ADR 0030): the high-contrast rules
-- below hang from it. The glue's own constant of the same
-- name is the other end of the wire; the harness checks the
-- class on the root when the mode is picked, so the two
-- cannot drift apart silently.
highContrastRootClass :: Text
highContrastRootClass = "stroke-high-contrast"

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
    flexDirection Flex.column
    height (vh 100)

  -- The toolbar (ADR 0016): a slim bar across the top, the
  -- logo at its left and the build stamp at its right, on the
  -- complementary ground. It is the shell's furniture in both
  -- layouts; the narrow rules below only shrink the stamp.
  byOwnClass toolbarClass ? do
    display Display.flex
    Flex.alignItems Clay.center
    Flex.flex 0 0 auto
    Geometry.padding (Size.rem 0.35) (Size.rem 0.75) (Size.rem 0.35) (Size.rem 0.75)
    backgroundColor toolbarGround
    color deepTeal

  byOwnClass logoClass ? do
    display Display.block
    height (Size.rem 1.75)
    width auto
    Geometry.marginRight (Size.rem 0.6)

  -- The wordmark is live text, not artwork, so it stays crisp
  -- at any size; the stack asks for a rounded face first (the
  -- homage's rounded letterforms, ADR 0006) and falls back to
  -- the shell's own stack where no rounded face is installed.
  -- No font is bundled yet.
  byOwnClass wordmarkClass ? do
    fontFamily
      ["Nunito", "Baloo 2", "Arial Rounded MT Bold", "Helvetica Neue", "Helvetica", "Arial"]
      [sansSerif]
    fontSize (Size.rem 1.3)
    fontWeight Font.bold

  -- The File menu (ADR 0021): the toolbar's first menu,
  -- modelled on Scratch's screen menu - a menu button in the
  -- bar (an original document glyph, the word File, and a
  -- caret) and a list that drops below it. The mimicry is the
  -- layout and the behaviour; the assets, the words, and the
  -- ground are Stroke's own (ADR 0006, ADR 0016). The wrapper
  -- is the list's anchor, so the list drops from the button's
  -- foot, over the panes.
  byOwnClass fileMenuClass ? do
    position Display.relative
    display Display.flex
    Flex.alignItems Clay.center
    Geometry.marginLeft (Size.rem 0.75)

  byOwnClass fileMenuButtonClass ? do
    display Display.flex
    Flex.alignItems Clay.center
    Geometry.padding (Size.rem 0.3) (Size.rem 0.6) (Size.rem 0.3) (Size.rem 0.6)
    border nil Clay.none white
    Clay.borderRadius (Size.rem 0.4) (Size.rem 0.4) (Size.rem 0.4) (Size.rem 0.4)
    backgroundColor toolbarGround
    color deepTeal
    -- The button is the Miso view's element, in the page's own
    -- stack; the raw escape states the inherited family
    -- exactly, as it does for the shell's other buttons
    -- (ADR 0014).
    "font-family" Stylesheet.-: "inherit"
    fontSize (Size.rem 1)
    fontWeight Font.bold
    Display.cursor Display.pointer

  (byOwnClass fileMenuButtonClass Selector.# Pseudo.hover) ?
    backgroundColor (rgba 16 49 46 0.12)

  -- The glyph and the caret inside the button are inline SVG
  -- the view draws; they take the button's text size, so the
  -- three parts of the button read as one line.
  (byOwnClass fileMenuButtonClass `Selector.deep` Elements.svg) ? do
    width (Size.rem 1.05)
    height (Size.rem 1.05)
    Flex.flex 0 0 auto

  byOwnClass fileMenuListClass ? do
    position Display.absolute
    Geometry.top (pct 100)
    Geometry.left nil
    Geometry.marginTop (Size.rem 0.45)
    Geometry.minWidth (Size.rem 13)
    display Display.flex
    flexDirection Flex.column
    Geometry.padding (Size.rem 0.35) nil (Size.rem 0.35) nil
    backgroundColor white
    border (px 1) solid shellBorder
    Clay.borderRadius (Size.rem 0.5) (Size.rem 0.5) (Size.rem 0.5) (Size.rem 0.5)
    Box.boxShadow
      ( pure
          ( Box.bsColor
              shadowColour
              (Box.shadowWithBlur nil (Size.rem 0.25) (Size.rem 0.75))
          )
      )
    Display.zIndex 1000

  byOwnClass fileMenuItemClass ? do
    display Display.block
    width (pct 100)
    Geometry.padding (Size.rem 0.5) (Size.rem 0.9) (Size.rem 0.5) (Size.rem 0.9)
    border nil Clay.none white
    backgroundColor white
    color deepTeal
    "font-family" Stylesheet.-: "inherit"
    -- Clay's text-align values name the CSS 2.1 keywords
    -- through side types this use does not need; the raw
    -- escape says the one keyword exactly (ADR 0014).
    "text-align" Stylesheet.-: "left"
    fontSize (Size.rem 0.95)
    Display.cursor Display.pointer

  (byOwnClass fileMenuItemClass Selector.# Pseudo.hover) ?
    backgroundColor shellBackground

  -- The scrim behind an open menu: the whole page, transparent,
  -- under the list and over everything else, so the click that
  -- lands anywhere else is the click that closes the menu.
  byOwnClass menuScrimClass ? do
    position Display.fixed
    Geometry.top nil
    Geometry.right nil
    Geometry.bottom nil
    Geometry.left nil
    Display.zIndex 990
    backgroundColor (rgba 0 0 0 0)

  -- The Settings menu (ADR 0030): the toolbar's second menu,
  -- in the seat Scratch's arrangement gives it beside File -
  -- a gear button, a list below it, and the Color Mode item's
  -- own submenu standing to the item's right. The dress is
  -- the File menu's, declaration for declaration: the two
  -- menus are one kind of furniture, and a reader who knows
  -- one knows the other.
  byOwnClass settingsMenuClass ? do
    position Display.relative
    display Display.flex
    Flex.alignItems Clay.center
    Geometry.marginLeft (Size.rem 0.75)

  byOwnClass settingsMenuButtonClass ? do
    display Display.flex
    Flex.alignItems Clay.center
    Geometry.padding (Size.rem 0.3) (Size.rem 0.6) (Size.rem 0.3) (Size.rem 0.6)
    border nil Clay.none white
    Clay.borderRadius (Size.rem 0.4) (Size.rem 0.4) (Size.rem 0.4) (Size.rem 0.4)
    backgroundColor toolbarGround
    color deepTeal
    "font-family" Stylesheet.-: "inherit"
    fontSize (Size.rem 1)
    fontWeight Font.bold
    Display.cursor Display.pointer

  (byOwnClass settingsMenuButtonClass Selector.# Pseudo.hover) ?
    backgroundColor (rgba 16 49 46 0.12)

  (byOwnClass settingsMenuButtonClass `Selector.deep` Elements.svg) ? do
    width (Size.rem 1.05)
    height (Size.rem 1.05)
    Flex.flex 0 0 auto

  byOwnClass settingsMenuListClass ? do
    position Display.absolute
    Geometry.top (pct 100)
    Geometry.left nil
    Geometry.marginTop (Size.rem 0.45)
    Geometry.minWidth (Size.rem 13)
    display Display.flex
    flexDirection Flex.column
    Geometry.padding (Size.rem 0.35) nil (Size.rem 0.35) nil
    backgroundColor white
    border (px 1) solid shellBorder
    Clay.borderRadius (Size.rem 0.5) (Size.rem 0.5) (Size.rem 0.5) (Size.rem 0.5)
    Box.boxShadow
      ( pure
          ( Box.bsColor
              shadowColour
              (Box.shadowWithBlur nil (Size.rem 0.25) (Size.rem 0.75))
          )
      )
    Display.zIndex 1000

  byOwnClass settingsMenuItemClass ? do
    display Display.flex
    Flex.alignItems Clay.center
    width (pct 100)
    Geometry.padding (Size.rem 0.5) (Size.rem 0.9) (Size.rem 0.5) (Size.rem 0.9)
    border nil Clay.none white
    backgroundColor white
    color deepTeal
    "font-family" Stylesheet.-: "inherit"
    "text-align" Stylesheet.-: "left"
    fontSize (Size.rem 0.95)
    Display.cursor Display.pointer

  (byOwnClass settingsMenuItemClass Selector.# Pseudo.hover) ?
    backgroundColor shellBackground

  -- The item's submenu caret: a small mark at the item's
  -- right end, the size of the words it stands beside. An
  -- unsized inline SVG would take its default viewport size
  -- and swamp the item, so the size is stated, as the menu
  -- buttons' glyphs state theirs.
  ( byOwnClass settingsMenuItemClass
      `Selector.deep` (Elements.svg Selector.# byClass submenuCaretClass)
    )
    ? do
      width (Size.rem 0.8)
      height (Size.rem 0.8)
      Flex.flex 0 0 auto
      Geometry.marginLeft auto

  -- A Color Mode wheel icon: a circle of the palette's own
  -- segments, standing before the item's word at the size
  -- Scratch's menu icons stand at, with the gap the words
  -- need from it.
  byOwnClass colorModeIconClass ? do
    width (Size.rem 1.5)
    height (Size.rem 1.5)
    Flex.flex 0 0 auto
    Geometry.marginRight (Size.rem 0.5)

  -- The Color Mode submenu: the settings list's own dress,
  -- standing to the list's right at the first item's height.
  byOwnClass settingsSubmenuListClass ? do
    position Display.absolute
    Geometry.top (Size.rem 0.35)
    Geometry.left (pct 100)
    Geometry.marginLeft (Size.rem 0.3)
    Geometry.minWidth (Size.rem 11)
    display Display.flex
    flexDirection Flex.column
    Geometry.padding (Size.rem 0.35) nil (Size.rem 0.35) nil
    backgroundColor white
    border (px 1) solid shellBorder
    Clay.borderRadius (Size.rem 0.5) (Size.rem 0.5) (Size.rem 0.5) (Size.rem 0.5)
    Box.boxShadow
      ( pure
          ( Box.bsColor
              shadowColour
              (Box.shadowWithBlur nil (Size.rem 0.25) (Size.rem 0.75))
          )
      )
    Display.zIndex 1001

  -- The Edit menu (ADR 0031): the toolbar's third menu, in
  -- the seat after File - a pencil button and a list below
  -- it. The dress is the other menus', declaration for
  -- declaration: the three menus are one kind of furniture.
  byOwnClass editMenuClass ? do
    position Display.relative
    display Display.flex
    Flex.alignItems Clay.center
    Geometry.marginLeft (Size.rem 0.75)

  byOwnClass editMenuButtonClass ? do
    display Display.flex
    Flex.alignItems Clay.center
    Geometry.padding (Size.rem 0.3) (Size.rem 0.6) (Size.rem 0.3) (Size.rem 0.6)
    border nil Clay.none white
    Clay.borderRadius (Size.rem 0.4) (Size.rem 0.4) (Size.rem 0.4) (Size.rem 0.4)
    backgroundColor toolbarGround
    color deepTeal
    "font-family" Stylesheet.-: "inherit"
    fontSize (Size.rem 1)
    fontWeight Font.bold
    Display.cursor Display.pointer

  (byOwnClass editMenuButtonClass Selector.# Pseudo.hover) ?
    backgroundColor (rgba 16 49 46 0.12)

  (byOwnClass editMenuButtonClass `Selector.deep` Elements.svg) ? do
    width (Size.rem 1.05)
    height (Size.rem 1.05)
    Flex.flex 0 0 auto

  byOwnClass editMenuListClass ? do
    position Display.absolute
    Geometry.top (pct 100)
    Geometry.left nil
    Geometry.marginTop (Size.rem 0.45)
    Geometry.minWidth (Size.rem 13)
    display Display.flex
    flexDirection Flex.column
    Geometry.padding (Size.rem 0.35) nil (Size.rem 0.35) nil
    backgroundColor white
    border (px 1) solid shellBorder
    Clay.borderRadius (Size.rem 0.5) (Size.rem 0.5) (Size.rem 0.5) (Size.rem 0.5)
    Box.boxShadow
      ( pure
          ( Box.bsColor
              shadowColour
              (Box.shadowWithBlur nil (Size.rem 0.25) (Size.rem 0.75))
          )
      )
    Display.zIndex 1000

  byOwnClass editMenuItemClass ? do
    display Display.block
    width (pct 100)
    Geometry.padding (Size.rem 0.5) (Size.rem 0.9) (Size.rem 0.5) (Size.rem 0.9)
    border nil Clay.none white
    backgroundColor white
    color deepTeal
    "font-family" Stylesheet.-: "inherit"
    "text-align" Stylesheet.-: "left"
    fontSize (Size.rem 0.95)
    Display.cursor Display.pointer

  (byOwnClass editMenuItemClass Selector.# Pseudo.hover) ?
    backgroundColor shellBackground

  byOwnClass buildStampClass ? do
    Geometry.marginLeft auto
    fontFamily [] [monospace]
    fontSize (Size.rem 0.8)

  -- The panes: the workspace and the stage column in a row
  -- below the toolbar, taking whatever height the bar leaves.
  byOwnClass panesClass ? do
    display Display.flex
    Flex.flex 1 1 (pct 0)
    Geometry.minHeight nil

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

  -- The picture canvas (ADR 0017): the SVG that draws the
  -- program's picture value takes the stage space the portrait
  -- and the console leave - the whole width, and whatever
  -- height remains - where Memo's own portrait keeps the fixed
  -- size the rule above gives every other stage SVG. The more
  -- specific selector (the picture class on the element) is
  -- what separates the two rules.
  ( byOwnClass stageClass
      `Selector.deep` (Elements.svg Selector.# byClass pictureClass)
    )
    ? do
      Flex.flex 1 1 (pct 0)
      width (pct 100)
      Geometry.minHeight nil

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

  -- The stage's Play control (ADR 0020): the button that hears
  -- a sound value, dressed as the shell's one other button -
  -- the Blocks button's teal pill - so the two controls a
  -- learner can press read as the same kind of thing. It sits
  -- in the sound controls row (below), in the stage's column
  -- between Memo's portrait and the console.
  byOwnClass playSoundClass ? do
    Geometry.padding (Size.rem 0.45) (Size.rem 1.1) (Size.rem 0.45) (Size.rem 1.1)
    border nil Clay.none white
    Clay.borderRadius (px 999) (px 999) (px 999) (px 999)
    backgroundColor memoTeal
    color white
    -- The button is the Miso view's element, in the page's own
    -- stack; the raw escape states the inherited family
    -- exactly, as it does for the Blocks button below
    -- (ADR 0014).
    "font-family" Stylesheet.-: "inherit"
    fontSize (Size.rem 1)
    fontWeight Font.bold
    Display.cursor Display.pointer

  -- The sound controls row (ADR 0020, as amended): Play and
  -- the tempo control in one row at the stage's foot, which
  -- the console's automatic top margin leaves there, as it
  -- left Play alone before the tempo joined it. The row
  -- carries the top margin the button carried alone.
  byOwnClass soundControlsClass ? do
    display Display.flex
    flexDirection Flex.row
    Flex.alignItems Clay.center
    Geometry.marginTop (Size.rem 0.5)

  -- The tempo control (ADR 0020, as amended): its statement
  -- - the tempo in beats per minute, in words - between its
  -- two step buttons, standing beside Play in the sound
  -- controls row. The statement is the stage's own text, in
  -- the deep teal the character strip writes in; the group
  -- spaces itself from Play with its left margin.
  byOwnClass tempoClass ? do
    display Display.flex
    flexDirection Flex.row
    Flex.alignItems Clay.center
    Geometry.marginLeft (Size.rem 0.75)
    color deepTeal
    fontSize (Size.rem 0.95)

  -- The tempo step buttons: Play's teal pill, a step smaller
  -- - a step is a nudge, not the main act - with the side
  -- margins that space the pair from the statement between
  -- them.
  byOwnClass tempoButtonClass ? do
    Geometry.padding (Size.rem 0.3) (Size.rem 0.7) (Size.rem 0.3) (Size.rem 0.7)
    border nil Clay.none white
    Clay.borderRadius (px 999) (px 999) (px 999) (px 999)
    backgroundColor memoTeal
    color white
    "font-family" Stylesheet.-: "inherit"
    fontSize (Size.rem 1)
    fontWeight Font.bold
    Display.cursor Display.pointer
    margin nil (Size.rem 0.35) nil (Size.rem 0.35)

  -- The activity controls (ADR 0026): the row of Run, Stop,
  -- and Reset buttons the stage pane carries in activity
  -- mode, standing where the Play control stands - in the
  -- stage's column, at its foot - and dressed as the same
  -- teal pills, so every control a learner can press on the
  -- stage reads as the same kind of thing. The row is a flex
  -- row of the buttons; the buttons space themselves with
  -- their side margins.
  byOwnClass activityControlsClass ? do
    display Display.flex
    flexDirection Flex.row
    Flex.alignItems Clay.center
    Geometry.marginTop (Size.rem 0.5)

  byOwnClass activityControlClass ? do
    Geometry.padding (Size.rem 0.45) (Size.rem 1.1) (Size.rem 0.45) (Size.rem 1.1)
    border nil Clay.none white
    Clay.borderRadius (px 999) (px 999) (px 999) (px 999)
    backgroundColor memoTeal
    color white
    "font-family" Stylesheet.-: "inherit"
    fontSize (Size.rem 1)
    fontWeight Font.bold
    Display.cursor Display.pointer
    margin nil (Size.rem 0.25) nil (Size.rem 0.25)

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

  highContrastStyles

  narrowStyles

-- | The High Contrast Color Mode's chrome (ADR 0030): the
-- same furniture, in the darkened palette, scoped under the
-- root class the glue sets on the page. Only the colours
-- move; every measure above stands. The toolbar and its two
-- menu buttons take the darkened ground with white words,
-- the buttons of the stage and the narrow layout take the
-- darkened teal, and the borders of the lists, the stage and
-- the character strip deepen to the border colour.
highContrastStyles :: Css
highContrastStyles = do
  let underRoot selector =
        (html Selector.# byClass highContrastRootClass)
          `Selector.deep` selector
  underRoot (byOwnClass toolbarClass) ? do
    backgroundColor toolbarGroundHC
    color white

  underRoot (byOwnClass fileMenuButtonClass) ? do
    backgroundColor toolbarGroundHC
    color white

  underRoot
    (byOwnClass fileMenuButtonClass Selector.# Pseudo.hover)
    ? backgroundColor (rgba 255 255 255 0.18)

  underRoot (byOwnClass settingsMenuButtonClass) ? do
    backgroundColor toolbarGroundHC
    color white

  underRoot
    (byOwnClass settingsMenuButtonClass Selector.# Pseudo.hover)
    ? backgroundColor (rgba 255 255 255 0.18)

  underRoot (byOwnClass editMenuButtonClass) ? do
    backgroundColor toolbarGroundHC
    color white

  underRoot
    (byOwnClass editMenuButtonClass Selector.# Pseudo.hover)
    ? backgroundColor (rgba 255 255 255 0.18)

  underRoot (byOwnClass fileMenuListClass) ?
    border (px 1) solid shellBorderHC

  underRoot (byOwnClass settingsMenuListClass) ?
    border (px 1) solid shellBorderHC

  underRoot (byOwnClass settingsSubmenuListClass) ?
    border (px 1) solid shellBorderHC

  underRoot (byOwnClass editMenuListClass) ?
    border (px 1) solid shellBorderHC

  underRoot (byOwnClass playSoundClass) ?
    backgroundColor memoTealHC

  underRoot (byOwnClass tempoButtonClass) ?
    backgroundColor memoTealHC

  underRoot (byOwnClass activityControlClass) ?
    backgroundColor memoTealHC

  underRoot (byOwnId blocksButtonId) ?
    backgroundColor memoTealHC

  underRoot (byOwnClass stageClass) ?
    border (px 1) solid shellBorderHC

  underRoot (byOwnClass charactersClass) ?
    border (px 1) solid shellBorderHC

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

    -- The panes stack in the narrow layout (the stage strip
    -- across the top is the right column, ordered first); the
    -- toolbar above them does not move, only its stamp
    -- shrinks, staying legible.
    byOwnClass panesClass ? flexDirection Flex.column

    byOwnClass buildStampClass ? fontSize (Size.rem 0.7)

    -- The bar's left end tightens with the stamp: the wordmark
    -- shrinks a step and the File menu moves closer, so the
    -- logo, the menu, and the stamp still share the bar.
    byOwnClass wordmarkClass ? fontSize (Size.rem 1.05)

    byOwnClass fileMenuClass ? Geometry.marginLeft (Size.rem 0.35)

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

    -- In the strip the picture canvas shares the row with
    -- Memo's portrait and the console: a flexible width at the
    -- portrait's height.
    ( byOwnClass stageClass
        `Selector.deep` (Elements.svg Selector.# byClass pictureClass)
      )
      ? do
        Flex.flex 1 1 (pct 0)
        width auto
        height (px 45)
        Geometry.minWidth nil

    byOwnClass consoleClass ? do
      Geometry.marginTop nil
      Flex.flex 1 1 (pct 0)

    -- In the strip the sound controls row keeps its own
    -- width in the stage's row, as Play did alone.
    byOwnClass soundControlsClass ? do
      Geometry.marginTop nil
      Flex.flex 0 0 auto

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
