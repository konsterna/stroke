{-# LANGUAGE OverloadedStrings #-}

-- | Sound playback at the boundary: a sound value, flattened
-- by the core to its performance, written as JSON, and handed
-- to the glue's audio layer - and the tempo it sounds at.
--
-- The functional concept this module demonstrates is the
-- split between a value and its rendering. The performance
-- is the core's exact data; the JSON is a rendering of it,
-- the way an SVG attribute is a rendering of a picture, and
-- the one approximation in the shell (rationals printed as
-- decimals) lives here and is named as such. The tempo
-- stands with the rendering for the same reason (ADR 0020,
-- as amended): a sound value says how many beats it lasts,
-- never how fast they go, so the tempo is the shell's own
-- state - its starting point and its bounds live here, with
-- the playing they govern.
module Stroke.Web.Playback
  ( playSound
  , defaultTempo
  , slowestTempo
  , fastestTempo
  , tempoStep
  )
where

import Data.Text (Text)
import qualified Data.Text as Text
import Miso.DSL (JSVal, toJSVal)
import Stroke.Sound
  ( NoteEvent (..)
  , Performance (..)
  , Sound
  , Waveform
  , flattenSound
  )
import qualified Stroke.Sound as Sound

-- | Play a sound value at a tempo: flatten it to its
-- performance in the core, write the performance as JSON,
-- and hand the text - and the tempo, the shell's own - to
-- the glue's audio layer (@window.strokePlaySound@), which
-- sounds one oscillator per event (ADR 0020, as amended).
-- The tempo travels beside the performance, never inside
-- it: the same performance sounds at any tempo, so the
-- tempo changes nothing the core decided. This function is
-- the whole of playback on the Haskell side - a rendering
-- of a pure value at the boundary, the way the picture
-- renderer renders a picture.
playSound :: Int -> Sound -> IO ()
playSound tempoBpm sound = do
  eventsJson <- toJSVal (performanceJson sound)
  tempoValue <- toJSVal tempoBpm
  playSoundJson eventsJson tempoValue

-- | A performance as JSON text: an array of event objects,
-- each with its @start@, @pitch@, and @beats@ - the data the
-- audio layer schedules from - and its @wave@, the name of
-- the waveform the event sounds in. The writing is by hand
-- because the shape is three numbers and a name in a fixed
-- frame; the numbers themselves are the one approximation
-- here (see 'performanceJsonNumber').
performanceJson :: Sound -> Text
performanceJson sound =
  "["
    <> Text.intercalate ", " (map eventJson (performanceEvents performance))
    <> "]"
  where
    performance = flattenSound sound
    eventJson event =
      "{\"start\": "
        <> performanceJsonNumber (eventStart event)
        <> ", \"pitch\": "
        <> performanceJsonNumber (eventPitch event)
        <> ", \"beats\": "
        <> performanceJsonNumber (eventLength event)
        <> ", \"wave\": \""
        <> waveformJsonName (eventWaveform event)
        <> "\"}"

-- | A waveform's name in the performance JSON: the name the
-- audio layer's oscillators are called by, which is the
-- waveform's own name in small letters - the boundary's
-- spelling of the core's value, the way 'colorHex' is a
-- color's.
waveformJsonName :: Waveform -> Text
waveformJsonName waveform = case waveform of
  Sound.Sine -> "sine"
  Sound.Triangle -> "triangle"
  Sound.Square -> "square"

-- | A number for the performance JSON: the decimal the
-- 'Double' conversion prints. A performance handed to the
-- audio layer is a rendering, like an SVG attribute (see
-- 'svgNumber'): the core's rationals stay exact, and only
-- their sounding is approximate - no ear can hear the
-- difference between a third of a beat and its decimal.
performanceJsonNumber :: Rational -> Text
performanceJsonNumber number =
  Text.pack (show (fromRational number :: Double))

-- | Hand a performance's JSON - and the tempo it is to
-- sound at - to the glue's audio layer,
-- @window.strokePlaySound@, which the glue installs when it
-- loads. The call checks for the function first, the way
-- 'readBuildStamp' checks for the build-info: a partial page
-- without the glue simply has nothing that can sound, and
-- pressing Play there is silently without effect rather than
-- an error. The import string is a JavaScript function
-- expression, as with 'installWorkspaceCallback' below.
foreign import javascript unsafe
  "((eventsJson, tempo) => { if (window.strokePlaySound) { window.strokePlaySound(eventsJson, tempo); } })"
  playSoundJson :: JSVal -> JSVal -> IO ()

-- | The tempo a page starts at, in beats per minute: the
-- tempo phase 1 fixed for every playing (ADR 0020), kept
-- as the starting point now that the tempo is the shell's
-- to step.
defaultTempo :: Int
defaultTempo = 120

-- | The slowest tempo the control steps to, in beats per
-- minute: slow enough to hear a melody's notes one by one.
slowestTempo :: Int
slowestTempo = 40

-- | The fastest tempo the control steps to: brisk, and no
-- faster - a learner's tune at twice this is a blur, not a
-- tempo.
fastestTempo :: Int
fastestTempo = 200

-- | One press of the tempo control, in beats per minute:
-- five at a time, so the change is one a learner hears at
-- once, and the whole range is a handful of presses.
tempoStep :: Int
tempoStep = 5
