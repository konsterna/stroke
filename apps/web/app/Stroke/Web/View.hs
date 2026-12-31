{-# LANGUAGE OverloadedStrings #-}

-- | The shell's view: the model, drawn as the toolbar over
-- the three-pane Scratch homage layout (ADR 0006).
--
-- The functional concept this module demonstrates is the
-- view as a pure function of the model. Every element the
-- page shows around the editor - the toolbar and its File
-- menu (ADR 0016, ADR 0021), the stage with its drawing, its
-- sound and activity controls, and the console - is computed
-- from the model alone, so what stands on the page is always
-- a portrait of the state, never a second copy of it. The
-- workspace pane itself is an empty element with a fixed id:
-- the JavaScript glue injects Blockly into it, toolbox
-- included, because the workspace - palette and all - is
-- Blockly's surface, while everything around it is this
-- module's.
module Stroke.Web.View (viewModel) where

import Data.Text (Text)
import qualified Data.Text as Text
import Miso (MisoString, View, ms, text)
import qualified Miso.Html as H
import Miso.Html.Event (onClick)
import Miso.Html.Property (alt_, class_, id_, src_)
import Miso.Property (textProp)
import qualified Miso.Svg as S
import qualified Miso.Svg.Property as SP
import Stroke.Value (Value (..))
import Stroke.Web.Classes
  ( activityControlClass
  , activityControlsClass
  , blocklyWorkspaceId
  , buildStampClass
  , charactersClass
  , consoleClass
  , consoleId
  , fileMenuButtonClass
  , fileMenuClass
  , fileMenuItemClass
  , fileMenuListClass
  , logoClass
  , menuScrimClass
  , panesClass
  , playSoundClass
  , rightColumnClass
  , settingsMenuButtonClass
  , settingsMenuClass
  , settingsMenuItemClass
  , settingsMenuListClass
  , settingsSubmenuListClass
  , colorModeIconClass
  , submenuCaretClass
  , soundControlsClass
  , stageClass
  , strokeAppId
  , tempoButtonClass
  , tempoClass
  , toolbarClass
  , wordmarkClass
  )
import Stroke.Web.Format (formatValue)
import Stroke.Web.Picture (memoSvg, pictureSvg)
import Stroke.Web.Types
  ( Action (..)
  , ActivityState (..)
  , ColorMode (..)
  , Display (..)
  , FileMenuState (..)
  , Model (..)
  , SettingsMenuState (..)
  )

-- | The view function: the model, drawn as the toolbar over
-- the three-pane homage layout. There is deliberately no
-- second, shell-drawn palette beside the workspace pane: one
-- drawer, and it is the working one.
viewModel :: Text -> Model -> View context props Model Action
viewModel stamp model =
  H.div_
    [id_ (ms strokeAppId)]
    [ H.header_
        [class_ (ms toolbarClass)]
        [ H.img_
            [ class_ (ms logoClass)
            , src_ "logo.svg"
            , alt_ "Stroke"
            ]
        , H.span_ [class_ (ms wordmarkClass)] [text "Stroke"]
        , H.nav_
            [class_ (ms settingsMenuClass)]
            ( settingsMenuButtonView
                : settingsMenuDropdownViews
                  (settingsMenu model)
                  (colorMode model)
            )
        , H.nav_
            [class_ (ms fileMenuClass)]
            ( fileMenuButtonView
                : fileMenuDropdownViews (fileMenu model)
            )
        , H.span_ [class_ (ms buildStampClass)] [text (ms stamp)]
        ]
    , H.div_
        [class_ (ms panesClass)]
        [ H.main_
            []
            [H.div_ [id_ (ms blocklyWorkspaceId)] []]
        , H.section_
            [class_ (ms rightColumnClass)]
            [ H.div_
                [class_ (ms stageClass)]
                ( stagePictureViews (display model)
                    ++ [memoSvg]
                    ++ stageSoundViews (display model) (tempo model)
                    ++ stageActivityViews (activity model)
                    ++ [ H.div_
                           [id_ (ms consoleId), class_ (ms consoleClass)]
                           [text (ms (displayText (display model)))]
                       ]
                )
            , H.div_
                [class_ (ms charactersClass)]
                [text "Memo"]
            ]
        ]
    ]

-- | The File menu's button (ADR 0021): an original document
-- glyph, the word File, and a small caret - the menu-button
-- form modelled on Scratch's screen menu, drawn in our own
-- assets on our own ground. Pressing it opens the menu, and
-- pressing it again closes it.
fileMenuButtonView :: View context props Model Action
fileMenuButtonView =
  H.button_
    [ class_ (ms fileMenuButtonClass)
    , onClick ToggleFileMenu
    ]
    [ fileGlyphSvg
    , text "File"
    , caretSvg
    ]

-- | What stands under the File button when the menu is open:
-- a scrim over the whole page, whose press is the press that
-- closes the menu, and the list itself - exactly the three
-- things a learner can do with a project, in the modelled
-- menu's order. Choosing one closes the menu (each item's own
-- update does that), as does pressing the button again.
fileMenuDropdownViews ::
  FileMenuState -> [View context props Model Action]
fileMenuDropdownViews state = case state of
  FileMenuClosed -> []
  FileMenuOpen ->
    [ H.div_
        [ class_ (ms menuScrimClass)
        , onClick CloseFileMenu
        ]
        []
    , H.div_
        [class_ (ms fileMenuListClass)]
        [ fileMenuItemView NewProject "New"
        , fileMenuItemView
            LoadProjectFromComputer
            "Load from your computer"
        , fileMenuItemView DownloadProject "Save to your computer"
        ]
    ]

-- | One item of the File menu's list.
fileMenuItemView ::
  Action -> Text -> View context props Model Action
fileMenuItemView action label =
  H.button_
    [ class_ (ms fileMenuItemClass)
    , onClick action
    ]
    [text (ms label)]

-- | The Settings menu's button (ADR 0030): an original gear
-- glyph and a small caret, in the toolbar's menu-button form,
-- in the seat beside File that Scratch's arrangement gives
-- it. Pressing it opens the menu, and pressing it again
-- closes it.
settingsMenuButtonView :: View context props Model Action
settingsMenuButtonView =
  H.button_
    [ class_ (ms settingsMenuButtonClass)
    , onClick ToggleSettingsMenu
    ]
    [ gearGlyphSvg
    , text "Settings"
    , caretSvg
    ]

-- | What stands under the Settings button when the menu is
-- open: the closing scrim, and the list - one item, the
-- Color Mode, with its own submenu of the two palettes when
-- the item has been opened (Scratch's arrangement, ADR 0030).
-- The standing choice carries a check mark, so the menu says
-- which palette the page is in, not only which it offers.
settingsMenuDropdownViews ::
  SettingsMenuState -> ColorMode -> [View context props Model Action]
settingsMenuDropdownViews state mode = case state of
  SettingsMenuClosed -> []
  _ ->
    [ H.div_
        [ class_ (ms menuScrimClass)
        , onClick CloseSettingsMenu
        ]
        []
    , H.div_
        [class_ (ms settingsMenuListClass)]
        ( colorModeItemView
            : colorModeSubmenuViews state mode
        )
    ]
  where
    colorModeItemView =
      H.button_
        [ class_ (ms settingsMenuItemClass)
        , onClick OpenColorModeMenu
        ]
        [ colorWheelSvg defaultWheelSegments
        , text "Color Mode"
        , submenuCaretSvg
        ]

-- | The Color Mode submenu: the two palettes' names, the
-- standing one checked. Picking one hands the choice to the
-- glue and closes the menu (the pick's own update does that).
colorModeSubmenuViews ::
  SettingsMenuState -> ColorMode -> [View context props Model Action]
colorModeSubmenuViews state mode = case state of
  SettingsMenuColorModeOpen ->
    [ H.div_
        [class_ (ms settingsSubmenuListClass)]
        [ colorModeChoiceView mode DefaultColorMode "Default"
        , colorModeChoiceView
            mode
            HighContrastColorMode
            "High Contrast"
        ]
    ]
  _ -> []

-- | One palette in the Color Mode submenu: a check when it
-- is the palette the page stands in, the palette's own wheel
-- icon, and its name - Scratch's arrangement of the three
-- (ADR 0030).
colorModeChoiceView ::
  ColorMode -> ColorMode -> Text -> View context props Model Action
colorModeChoiceView standing choice label =
  H.button_
    [ class_ (ms settingsMenuItemClass)
    , onClick (PickColorMode choice)
    ]
    [ text (ms check)
    , colorWheelSvg segments
    , text (ms label)
    ]
  where
    check = if standing == choice then "\10003 " else ""
    segments = case choice of
      DefaultColorMode -> defaultWheelSegments
      HighContrastColorMode -> highContrastWheelSegments

-- | The wheel icon's segments in the default palette: six
-- of the categories' own colours, in the strip's order.
defaultWheelSegments :: [Text]
defaultWheelSegments =
  ["#5b67a5", "#a55b99", "#86a55b", "#5ba55b", "#a58c5b", "#805ba5"]

-- | The wheel icon's segments in the high-contrast palette:
-- the same six categories, darkened as the mode darkens
-- them (ADR 0030's table).
highContrastWheelSegments :: [Text]
highContrastWheelSegments =
  ["#5b67a5", "#a55b99", "#657c44", "#478147", "#86724a", "#805ba5"]

-- | A colour wheel: six wedges of the given colours around
-- a centre, each separated by a hair of white - an original
-- drawing in the idiom of Scratch's Color Mode icon, in
-- Stroke's own colours, never Scratch's asset (ADR 0006).
colorWheelSvg :: [Text] -> View context props Model Action
colorWheelSvg segments =
  S.svg_
    [ SP.viewBox_ "0 0 24 24"
    , class_ (ms colorModeIconClass)
    ]
    [ S.path_
        [ SP.d_ (ms wedge)
        , SP.fill_ (ms segment)
        , textProp "stroke" "#ffffff"
        , textProp "stroke-width" "0.75"
        ]
    | (wedge, segment) <- zip wheelWedges segments
    ]

-- | The six wedge paths of the wheel, on the 24-grid: from
-- the centre out to a radius of 9 and along the arc, at
-- sixty-degree steps from the top.
wheelWedges :: [Text]
wheelWedges =
  [ "M12 12 L12.00 3.00 A9 9 0 0 1 19.79 7.50 Z"
  , "M12 12 L19.79 7.50 A9 9 0 0 1 19.79 16.50 Z"
  , "M12 12 L19.79 16.50 A9 9 0 0 1 12.00 21.00 Z"
  , "M12 12 L12.00 21.00 A9 9 0 0 1 4.21 16.50 Z"
  , "M12 12 L4.21 16.50 A9 9 0 0 1 4.21 7.50 Z"
  , "M12 12 L4.21 7.50 A9 9 0 0 1 12.00 3.00 Z"
  ]

-- | The Settings button's glyph: a gear as a ring with eight
-- short spokes - an original in the menu-button idiom, drawn
-- in the button's own colour like the File glyph (ADR 0006).
gearGlyphSvg :: View context props Model Action
gearGlyphSvg =
  S.svg_
    [ SP.viewBox_ "0 0 24 24"
    , textProp "fill" "none"
    , textProp "stroke" "currentColor"
    , textProp "stroke-width" "2"
    , textProp "stroke-linecap" "round"
    ]
    ( S.circle_ [SP.cx_ "12", SP.cy_ "12", SP.r_ "3.2"]
        : [ S.line_
              [ SP.x1_ x1
              , SP.y1_ y1
              , SP.x2_ x2
              , SP.y2_ y2
              ]
          | (x1, y1, x2, y2) <- gearSpokes
          ]
    )

-- | The gear's eight spokes, as (x1, y1, x2, y2) on the
-- 24-grid: from the ring's edge outward, at the compass
-- points and the diagonals between them.
gearSpokes :: [(MisoString, MisoString, MisoString, MisoString)]
gearSpokes =
  [ ("12", "4.5", "12", "7.5")
  , ("12", "16.5", "12", "19.5")
  , ("4.5", "12", "7.5", "12")
  , ("16.5", "12", "19.5", "12")
  , ("6.7", "6.7", "8.8", "8.8")
  , ("15.2", "15.2", "17.3", "17.3")
  , ("17.3", "6.7", "15.2", "8.8")
  , ("8.8", "15.2", "6.7", "17.3")
  ]

-- | The Color Mode item's submenu caret: a small filled
-- triangle pointing right, where the File button's caret
-- points down - the direction the submenu opens.
submenuCaretSvg :: View context props Model Action
submenuCaretSvg =
  S.svg_
    [ SP.viewBox_ "0 0 24 24"
    , textProp "fill" "currentColor"
    , class_ (ms submenuCaretClass)
    ]
    [S.path_ [SP.d_ "M8 5l8 7-8 7z"]]

-- | The File button's glyph: a page with a folded corner,
-- drawn as two strokes - an original in the menu-button
-- idiom, not Scratch's artwork (ADR 0006). The strokes take
-- the button's own colour, so the glyph sits in the bar's
-- palette rather than bringing one of its own.
fileGlyphSvg :: View context props Model Action
fileGlyphSvg =
  S.svg_
    [ SP.viewBox_ "0 0 24 24"
    , textProp "fill" "none"
    , textProp "stroke" "currentColor"
    , textProp "stroke-width" "2"
    , textProp "stroke-linecap" "round"
    , textProp "stroke-linejoin" "round"
    ]
    [ S.path_ [SP.d_ "M6 3h8l4 4v14H6z"]
    , S.path_ [SP.d_ "M14 3v4h4"]
    ]

-- | The File button's caret: a small filled triangle, drawn
-- small inside its own box so it reads as a caret beside the
-- word, not a second glyph competing with the document.
caretSvg :: View context props Model Action
caretSvg =
  S.svg_
    [ SP.viewBox_ "0 0 24 24"
    , textProp "fill" "currentColor"
    ]
    [S.path_ [SP.d_ "M8 9.5h8l-4 5.5z"]]

-- | The console's text for each display state. A picture is
-- named in the console like any other value - the console
-- writes values as text, and a picture's text is its kind -
-- while the stage itself carries the drawing. A sound is
-- named the same way, by its length; the hearing of it is
-- the Play control's business, not the console's.
displayText :: Display -> Text
displayText shown = case shown of
  WaitingForProgram -> "Build something in the workspace."
  ShowingValue value -> "= " <> value
  ShowingPicture _ -> "= <picture>"
  ShowingSound sound -> "= " <> formatValue (VSound sound)
  ShowingActivity _ modelText -> "= " <> modelText
  ShowingError message -> message

-- | The stage's drawing, when the program's value is a
-- picture: one SVG above Memo, who stays on stage as the host
-- whatever the program draws. Any other display has no drawing.
stagePictureViews :: Display -> [View context props Model Action]
stagePictureViews shown = case shown of
  ShowingPicture picture -> [pictureSvg picture]
  ShowingActivity picture _ -> [pictureSvg picture]
  _ -> []

-- | The stage's sound controls, when the program's value is
-- a sound: the Play control that hears the value on offer,
-- and beside it the tempo control. The button carries the
-- sound itself, so pressing it always plays the sound the
-- console is naming - a new evaluation replaces the
-- display, and with it the sound the button offers. The
-- tempo beside it is the shell's own (ADR 0020, as
-- amended): it sets how fast a performance sounds, never
-- what the sound is, so it stands with the rendering
-- controls and not in the program. Any other display has
-- no controls: there is nothing to hear.
stageSoundViews :: Display -> Int -> [View context props Model Action]
stageSoundViews shown tempoBpm = case shown of
  ShowingSound sound ->
    [ H.div_
        [class_ (ms soundControlsClass)]
        [ H.button_
            [ class_ (ms playSoundClass)
            , onClick (PlaySound sound)
            ]
            [text "▶ Play"]
        , tempoControlView tempoBpm
        ]
    ]
  _ -> []

-- | The tempo control: a step down, the tempo itself stated
-- in the words a learner reads - a number of beats per
-- minute - and a step up. The steps are the shell's own
-- bounds made visible: at the slowest tempo the down step
-- still stands (pressing it there changes nothing, the way
-- the update bounds it), because a control that vanishes at
-- its end would move the row it stands in.
tempoControlView :: Int -> View context props Model Action
tempoControlView tempoBpm =
  H.span_
    [class_ (ms tempoClass)]
    [ H.button_
        [ class_ (ms tempoButtonClass)
        , onClick SlowerTempo
        ]
        [text "−"]
    , H.span_ [] [text (ms (tempoLabel tempoBpm))]
    , H.button_
        [ class_ (ms tempoButtonClass)
        , onClick FasterTempo
        ]
        [text "+"]
    ]

-- | A tempo stated for a learner: the number, and what it
-- counts - "120 beats per minute". The control's own words,
-- so the number on the stage is never a bare figure whose
-- unit lives in a document.
tempoLabel :: Int -> Text
tempoLabel tempoBpm =
  Text.pack (show tempoBpm) <> " beats per minute"

-- | The stage's activity controls (ADR 0026): the row of
-- buttons an activity workspace carries and an expression
-- workspace does not. The row offers what the state allows -
-- Run and Reset while idle, Stop and Reset while running -
-- so a press always means what it says, and a control that
-- could do nothing is not drawn. The buttons stand on the
-- stage pane, where the Play control stands (ADR 0020).
stageActivityViews ::
  ActivityState -> [View context props Model Action]
stageActivityViews state = case state of
  NoActivity -> []
  ActivityIdle _ ->
    [ H.div_
        [class_ (ms activityControlsClass)]
        [ activityControlView RunActivity "▶ Run"
        , activityControlView ResetActivity "↺ Reset"
        ]
    ]
  ActivityRunning _ _ _ ->
    [ H.div_
        [class_ (ms activityControlsClass)]
        [ activityControlView StopActivity "■ Stop"
        , activityControlView ResetActivity "↺ Reset"
        ]
    ]

-- | One activity control: a button of the row, carrying its
-- action and its label.
activityControlView ::
  Action -> Text -> View context props Model Action
activityControlView action label =
  H.button_
    [ class_ (ms activityControlClass)
    , onClick action
    ]
    [text (ms label)]
