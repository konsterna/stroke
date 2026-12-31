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
import Miso.Types (Attribute)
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
import Stroke.Web.Format (formatValue)
import Stroke.Web.Language
  ( Words (..)
  , allLanguages
  , languageName
  , wordsFor
  )
import Stroke.Web.Picture (memoSvg, pictureSvg)
import Stroke.Web.Types
  ( Action (..)
  , ActivityState (..)
  , ColorMode (..)
  , Display (..)
  , EditMenuState (..)
  , FileMenuState (..)
  , Language (..)
  , Model (..)
  , SettingsMenuState (..)
  )

-- | The view function: the model, drawn as the toolbar over
-- the three-pane homage layout. There is deliberately no
-- second, shell-drawn palette beside the workspace pane: one
-- drawer, and it is the working one.
viewModel :: Text -> Model -> View context props Model Action
viewModel stamp model =
  let words = wordsFor (language model)
  in H.div_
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
            ( settingsMenuButtonView words
                : settingsMenuDropdownViews
                  (settingsMenu model)
                  (colorMode model)
                  (language model)
            )
        , H.nav_
            [class_ (ms fileMenuClass)]
            ( fileMenuButtonView words
                : fileMenuDropdownViews words (fileMenu model)
            )
        , H.nav_
            [class_ (ms editMenuClass)]
            ( editMenuButtonView words
                : editMenuDropdownViews
                  (editMenu model)
                  (turboMode model)
                  words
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
                    ++ stageSoundViews words (display model) (tempo model)
                    ++ stageActivityViews words (activity model)
                    ++ [ H.div_
                           [id_ (ms consoleId), class_ (ms consoleClass)]
                           [text (ms (displayText (display model)))]
                       ]
                )
            , H.div_
                [class_ (ms charactersClass)]
                [text (ms (memoWord words))]
            ]
        ]
    ]

-- | The File menu's button (ADR 0021): an original document
-- glyph, the word File, and a small caret - the menu-button
-- form modelled on Scratch's screen menu, drawn in our own
-- assets on our own ground. Pressing it opens the menu, and
-- pressing it again closes it.
fileMenuButtonView :: Words -> View context props Model Action
fileMenuButtonView words =
  H.button_
    [ class_ (ms fileMenuButtonClass)
    , onClick ToggleFileMenu
    ]
    [ fileGlyphSvg
    , text (ms (fileWord words))
    , caretSvg
    ]

-- | What stands under the File button when the menu is open:
-- a scrim over the whole page, whose press is the press that
-- closes the menu, and the list itself - exactly the three
-- things a learner can do with a project, in the modelled
-- menu's order. Choosing one closes the menu (each item's own
-- update does that), as does pressing the button again.
fileMenuDropdownViews ::
  Words -> FileMenuState -> [View context props Model Action]
fileMenuDropdownViews words state = case state of
  FileMenuClosed -> []
  FileMenuOpen ->
    [ H.div_
        [ class_ (ms menuScrimClass)
        , onClick CloseFileMenu
        ]
        []
    , H.div_
        [class_ (ms fileMenuListClass)]
        [ fileMenuItemView NewProject (newWord words)
        , fileMenuItemView
            LoadProjectFromComputer
            (loadWord words)
        , fileMenuItemView DownloadProject (saveWord words)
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

-- | The Edit menu's button (ADR 0031): Lucide's pencil, the
-- word Edit, and a small caret, in the toolbar's menu-button
-- form, in the seat after File that Scratch's arrangement
-- gives it. Pressing it opens the menu, and pressing it
-- again closes it.
editMenuButtonView :: Words -> View context props Model Action
editMenuButtonView words =
  H.button_
    [ class_ (ms editMenuButtonClass)
    , onClick ToggleEditMenu
    ]
    [ pencilIcon
    , text (ms (editWord words))
    , caretSvg
    ]

-- | What stands under the Edit button when the menu is open:
-- the closing scrim, and the list - one item, Turbo Mode,
-- carrying a check while the mode stands on, so the menu
-- says which way the mode stands, not only that it offers
-- it. Picking the item flips the mode and closes the menu
-- (the pick's own update does that).
editMenuDropdownViews ::
  EditMenuState ->
  Bool ->
  Words ->
  [View context props Model Action]
editMenuDropdownViews state standing words = case state of
  EditMenuClosed -> []
  EditMenuOpen ->
    [ H.div_
        [ class_ (ms menuScrimClass)
        , onClick CloseEditMenu
        ]
        []
    , H.div_
        [class_ (ms editMenuListClass)]
        [ H.button_
            [ class_ (ms editMenuItemClass)
            , onClick ToggleTurboMode
            ]
            [ text (ms check)
            , text (ms (turboModeWord words))
            ]
        ]
    ]
  where
    check = if standing then "\10003 " else ""

-- | The Settings menu's button (ADR 0030): an original gear
-- glyph and a small caret, in the toolbar's menu-button form,
-- in the seat beside File that Scratch's arrangement gives
-- it. Pressing it opens the menu, and pressing it again
-- closes it.
settingsMenuButtonView :: Words -> View context props Model Action
settingsMenuButtonView words =
  H.button_
    [ class_ (ms settingsMenuButtonClass)
    , onClick ToggleSettingsMenu
    ]
    [ gearGlyphSvg
    , text (ms (settingsWord words))
    , caretSvg
    ]

-- | What stands under the Settings button when the menu is
-- open: the closing scrim, and the list - one item, the
-- Color Mode, with its own submenu of the two palettes when
-- the item has been opened (Scratch's arrangement, ADR 0030).
-- The standing choice carries a check mark, so the menu says
-- which palette the page is in, not only which it offers.
settingsMenuDropdownViews ::
  SettingsMenuState ->
  ColorMode ->
  Language ->
  [View context props Model Action]
settingsMenuDropdownViews state mode language = case state of
  SettingsMenuClosed -> []
  _ ->
    [ H.div_
        [ class_ (ms menuScrimClass)
        , onClick CloseSettingsMenu
        ]
        []
    , H.div_
        [class_ (ms settingsMenuListClass)]
        ( [languageItemView, colorModeItemView]
            ++ languageSubmenuViews state language
            ++ colorModeSubmenuViews state mode words
        )
    ]
  where
    words = wordsFor language
    languageItemView =
      H.button_
        [ class_ (ms settingsMenuItemClass)
        , onClick OpenLanguageMenu
        ]
        [ globeIcon
        , text (ms (languageWord words))
        , submenuCaretSvg
        ]
    colorModeItemView =
      H.button_
        [ class_ (ms settingsMenuItemClass)
        , onClick OpenColorModeMenu
        ]
        [ paletteIcon
        , text (ms (colorModeWord words))
        , submenuCaretSvg
        ]

-- | The Language submenu (ADR 0032): the languages' own
-- names for themselves, the standing one checked. The names
-- are not translated - a reader finds their language by its
-- own name, whatever language the page currently stands in.
-- Picking one hands the choice to the glue, which rewords
-- the whole editor, and closes the menu (the pick's own
-- update does both).
languageSubmenuViews ::
  SettingsMenuState -> Language -> [View context props Model Action]
languageSubmenuViews state language = case state of
  SettingsMenuLanguageOpen ->
    [ H.div_
        [class_ (ms settingsSubmenuListClass)]
        (map (languageChoiceView language) allLanguages)
    ]
  _ -> []

-- | One language in the Language submenu: a check when it is
-- the language the page stands in, and the language's own
-- name for itself.
languageChoiceView ::
  Language -> Language -> View context props Model Action
languageChoiceView standing choice =
  H.button_
    [ class_ (ms settingsMenuItemClass)
    , onClick (PickLanguage choice)
    ]
    [ text (ms check)
    , text (ms (languageName choice))
    ]
  where
    check = if standing == choice then "\10003 " else ""

-- | Lucide's globe (ADR 0030's vendoring, ADR 0032): the
-- Language item's icon, the one the Settings menu's second
-- item carries, in the menu's one icon family.
globeIcon :: View context props Model Action
globeIcon =
  lucideIcon "globe" [class_ (ms colorModeIconClass)]
    [ S.circle_ [SP.cx_ "12", SP.cy_ "12", SP.r_ "10"]
    , S.path_
        [ SP.d_
            "M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"
        ]
    , S.path_ [SP.d_ "M2 12h20"]
    ]

-- | The Color Mode submenu: the two palettes' names, the
-- standing one checked. Picking one hands the choice to the
-- glue and closes the menu (the pick's own update does that).
colorModeSubmenuViews ::
  SettingsMenuState ->
  ColorMode ->
  Words ->
  [View context props Model Action]
colorModeSubmenuViews state mode words = case state of
  SettingsMenuColorModeOpen ->
    [ H.div_
        [class_ (ms settingsSubmenuListClass)]
        [ colorModeChoiceView mode DefaultColorMode (defaultWord words)
        , colorModeChoiceView
            mode
            HighContrastColorMode
            (highContrastWord words)
        ]
    ]
  _ -> []

-- | One palette in the Color Mode submenu: a check when it
-- is the palette the page stands in, the palette's icon, and
-- its name - Scratch's arrangement of the three (ADR 0030).
-- Default's icon is the palette; High Contrast's is the
-- half-dark circle that says what the mode does.
colorModeChoiceView ::
  ColorMode -> ColorMode -> Text -> View context props Model Action
colorModeChoiceView standing choice label =
  H.button_
    [ class_ (ms settingsMenuItemClass)
    , onClick (PickColorMode choice)
    ]
    [ text (ms check)
    , icon
    , text (ms label)
    ]
  where
    check = if standing == choice then "\10003 " else ""
    icon = case choice of
      DefaultColorMode -> paletteIcon
      HighContrastColorMode -> contrastIcon

-- | The shell's UI icons are Lucide's (lucide-static
-- 1.97.0, ISC licence; the icons in use are named in
-- ADR 0030): one family, drawn on the 24-grid at a 2-unit
-- stroke in the current colour, so every glyph in the
-- chrome shares one hand and one weight. Their path data
-- stands in this file as data, credited in the ADR; the
-- arrangement they stand in is Scratch's, the drawings are
-- the library's, and no Scratch asset is used (ADR 0006).
-- This function is the frame every one of them hangs in:
-- the shared viewBox and stroke, the icon's name for the
-- page to read, and any attributes the seat adds.
lucideIcon ::
  Text ->
  [Attribute Model Action] ->
  [View context props Model Action] ->
  View context props Model Action
lucideIcon name extraAttributes children =
  S.svg_
    ( [ SP.viewBox_ "0 0 24 24"
      , textProp "fill" "none"
      , textProp "stroke" "currentColor"
      , textProp "stroke-width" "2"
      , textProp "stroke-linecap" "round"
      , textProp "stroke-linejoin" "round"
      , textProp "data-icon" (ms name)
      ]
        ++ extraAttributes
    )
    children

-- | The Settings button's glyph: Lucide's settings icon -
-- a toothed wheel around a centre circle.
gearGlyphSvg :: View context props Model Action
gearGlyphSvg =
  lucideIcon "settings" []
    [ S.path_
        [ SP.d_
            "M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"
        ]
    , S.circle_ [SP.cx_ "12", SP.cy_ "12", SP.r_ "3"]
    ]

-- | The Color Mode item's icon, and Default's: Lucide's
-- palette - the board, with its four paint dots filled.
paletteIcon :: View context props Model Action
paletteIcon =
  lucideIcon "palette" [class_ (ms colorModeIconClass)]
    ( S.path_
        [ SP.d_
            "M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z"
        ]
        : [ S.circle_
              [ SP.cx_ (ms cx)
              , SP.cy_ (ms cy)
              , SP.r_ ".5"
              , textProp "fill" "currentColor"
              ]
          | (cx, cy) <- [("13.5", "6.5"), ("17.5", "10.5"), ("6.5", "12.5"), ("8.5", "7.5")]
          ]
    )

-- | High Contrast's icon in the submenu: Lucide's contrast
-- - a circle, its right half filled by the path the icon
-- draws across it.
contrastIcon :: View context props Model Action
contrastIcon =
  lucideIcon "contrast" [class_ (ms colorModeIconClass)]
    [ S.circle_ [SP.cx_ "12", SP.cy_ "12", SP.r_ "10"]
    , S.path_ [SP.d_ "M12 18a6 6 0 0 0 0-12z"]
    ]

-- | The Edit button's glyph: Lucide's pencil, the icon
-- ADR 0030's amendment named for this menu before it stood.
pencilIcon :: View context props Model Action
pencilIcon =
  lucideIcon "pencil" []
    [ S.path_
        [ SP.d_
            "M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"
        ]
    , S.path_ [SP.d_ "m15 5 4 4"]
    ]

-- | The Color Mode item's submenu caret: Lucide's
-- chevron-right, at the item's right end.
submenuCaretSvg :: View context props Model Action
submenuCaretSvg =
  lucideIcon "chevron-right" [class_ (ms submenuCaretClass)]
    [S.path_ [SP.d_ "m9 18 6-6-6-6"]]

-- | The File button's glyph: Lucide's file icon - a page
-- with a folded corner, in the same family as the Settings
-- glyph, taking the button's own colour.
fileGlyphSvg :: View context props Model Action
fileGlyphSvg =
  lucideIcon "file" []
    [ S.path_
        [ SP.d_
            "M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"
        ]
    , S.path_ [SP.d_ "M14 2v5a1 1 0 0 0 1 1h5"]
    ]

-- | The menu buttons' caret: Lucide's chevron-down, small
-- beside the word.
caretSvg :: View context props Model Action
caretSvg =
  lucideIcon "chevron-down" [] [S.path_ [SP.d_ "m6 9 6 6 6-6"]]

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
stageSoundViews ::
  Words -> Display -> Int -> [View context props Model Action]
stageSoundViews words shown tempoBpm = case shown of
  ShowingSound sound ->
    [ H.div_
        [class_ (ms soundControlsClass)]
        [ H.button_
            [ class_ (ms playSoundClass)
            , onClick (PlaySound sound)
            ]
            [text (ms ("▶ " <> playWord words))]
        , tempoControlView words tempoBpm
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
tempoControlView ::
  Words -> Int -> View context props Model Action
tempoControlView words tempoBpm =
  H.span_
    [class_ (ms tempoClass)]
    [ H.button_
        [ class_ (ms tempoButtonClass)
        , onClick SlowerTempo
        ]
        [text "−"]
    , H.span_ [] [text (ms (tempoLabel words tempoBpm))]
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
tempoLabel :: Words -> Int -> Text
tempoLabel words tempoBpm =
  Text.pack (show tempoBpm) <> tempoUnitWord words

-- | The stage's activity controls (ADR 0026): the row of
-- buttons an activity workspace carries and an expression
-- workspace does not. The row offers what the state allows -
-- Run and Reset while idle, Stop and Reset while running -
-- so a press always means what it says, and a control that
-- could do nothing is not drawn. The buttons stand on the
-- stage pane, where the Play control stands (ADR 0020).
stageActivityViews ::
  Words -> ActivityState -> [View context props Model Action]
stageActivityViews words state = case state of
  NoActivity -> []
  ActivityIdle _ ->
    [ H.div_
        [class_ (ms activityControlsClass)]
        [ activityControlView RunActivity ("▶ " <> runWord words)
        , activityControlView ResetActivity ("↺ " <> resetWord words)
        ]
    ]
  ActivityRunning _ _ _ ->
    [ H.div_
        [class_ (ms activityControlsClass)]
        [ activityControlView StopActivity ("■ " <> stopWord words)
        , activityControlView ResetActivity ("↺ " <> resetWord words)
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
