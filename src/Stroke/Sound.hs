-- | Sounds: the second thing a Stroke learner composes.
--
-- The functional concept this module demonstrates is that one
-- value can carry two monoids at once. A sound is built from
-- notes and rests, and sounds combine in two ways: in
-- 'Sequence', where the second sound starts when the first
-- ends (a melody), and in 'Together', where both sounds start
-- at once (a chord). Each composition is a monoid, and the
-- two share one identity - the zero-length rest, a silence
-- that takes no time. Playing together is the composition
-- the SPEC writes @<>@, so it is the one the 'Semigroup' and
-- 'Monoid' instances state; sequence is named by its own
-- constructor, the way overlay names the picture composition.
-- The test suite states both monoids' laws as QuickCheck
-- properties, and the transposition laws besides.
--
-- Two sounds are equal when they are the same performance:
-- 'flattenSound' computes a sound's performance - the note
-- events it sounds, in start order, and the total length in
-- beats - and the 'Eq' instance compares performances. That
-- is what makes the laws true as stated: @Together a b@ and
-- @Together b a@ are different trees, but they flatten to the
-- same performance, so they are equal, the way two different
-- sums that name the same number are equal. It is the same
-- discipline as 'Stroke.Picture.Picture', one value family
-- over: a sound means its performance the way a picture
-- means its drawing.
--
-- A performance's events are canonical: ordered by start,
-- and, for events that start together, by pitch, then by
-- length, then by waveform. The tie-break is what lets
-- parallel composition commute exactly - without it, a
-- chord's performance would remember which side of the
-- chord each note was written on, and @Together a b@ and
-- @Together b a@ would differ in the order of simultaneous
-- notes.
--
-- Pitches are MIDI note numbers - 60 is middle C, each whole
-- number one semitone - because that is the numbering the
-- wider music world already agrees on, and a learner who
-- meets it here will meet it again in every other tool.
-- Lengths are beats, and every number is an exact rational:
-- a note a third of a beat long is a third of a beat long.
-- Turning beats into seconds and pitches into frequencies
-- is the renderer's business, at the boundary (the web shell
-- plays a performance through Web Audio); the core never
-- speaks seconds or hertz.
--
-- Every event also carries a waveform - the note's timbre,
-- the shape of its vibration. Timbre is part of the sound
-- itself, the way color is part of a picture (ADR 0018): a
-- 'Waveformed' wrapper gives a whole sound one waveform, so
-- two sounds that differ only in timbre are different
-- sounds, and playing a square-wave melody against a sine
-- one is a thing a program can say. A note no wave reaches
-- sounds in the triangle waveform, the one waveform phase 1
-- played everything in. Tempo, by contrast, is not here at
-- all: it belongs to the performance's rendering, never to
-- the sound (ADR 0020, as amended).
module Stroke.Sound
  ( Sound (..)
  , Waveform (..)
  , NoteEvent (..)
  , Performance (..)
  , flattenSound
  , soundLength
  ) where

import Data.List (sortBy)
import Data.Maybe (fromMaybe)
import Data.Ord (comparing)

-- | A waveform: the shape of a note's vibration - its
-- timbre. Three shapes are named, the ones a learner can
-- tell apart by ear: the sine, smooth and plain; the
-- triangle, soft and a little hollow; the square, bright
-- and buzzy. The type is the whole list - a waveform is one
-- of these, never a name that might not be one - and the
-- shell's audio layer sounds each with the oscillator of
-- the same shape. The order of the constructors is the
-- canonical order 'flattenSound' settles simultaneous
-- events by (see 'NoteEvent'), nothing more.
data Waveform
  = Sine
  | Triangle
  | Square
  deriving (Eq, Ord, Show)

-- | A sound: a value, composed from notes, rests, and other
-- sounds. There is no playhead, no tempo, and no other hidden
-- state - a sound means the same performance wherever it is
-- used, which is what lets a learner name one with a @let@
-- and use it twice.
data Sound
  = -- | A note: a pitch (a MIDI note number; 60 is middle C)
    -- sounded for a length in beats. A note whose length is
    -- not positive sounds nothing and takes no time, the way
    -- a shape of no size draws nothing (see 'flattenSound');
    -- the value itself keeps both numbers exact as written.
    Note Rational Rational
  | -- | A rest: silence for a length in beats. The
    -- zero-length rest is the identity of both compositions.
    -- A rest whose length is not positive takes no time.
    Rest Rational
  | -- | Two sounds in sequence: the second starts when the
    -- first ends, and the whole lasts the sum of its parts.
    -- This is the melody composition.
    Sequence Sound Sound
  | -- | Two sounds played together: both start at once, and
    -- the whole lasts as long as the longer of them. This is
    -- the chord composition - the @<>@ of sounds.
    Together Sound Sound
  | -- | A sound with every pitch shifted by the given number
    -- of semitones: up for a positive number, down for a
    -- negative one. Starts and lengths are untouched.
    Transposed Rational Sound
  | -- | A sound given a waveform: every note in it sounds
    -- in the given timbre. Where waves nest, the outer wave
    -- wins for its whole subtree - a wave is read from the
    -- outside in, so the widest statement a program makes
    -- about its sound's timbre is the one that sounds; a
    -- wave around one part of a sequence still governs that
    -- part, which no outer wave covers.
    Waveformed Waveform Sound
  deriving (Show)

-- | Playing together is the sound composition the SPEC
-- writes @<>@: associative, with silence as identity - a
-- monoid, stated as instances so the rest of the language
-- can use the operators directly. Sequence, the other
-- composition, is the 'Sequence' constructor itself; it is
-- a monoid too, on the same identity, and the test suite
-- states its laws on the constructor.
instance Semigroup Sound where
  (<>) = Together

-- | The identity of 'Together': the zero-length rest.
instance Monoid Sound where
  mempty = Rest 0

-- | Two sounds are equal when they are the same performance:
-- their flattenings are equal (see the module header). The
-- instance is written by hand, not derived, because the
-- derived one would compare trees - and the laws are about
-- performances, not trees.
instance Eq Sound where
  left == right = flattenSound left == flattenSound right

-- | One sounded note of a performance: the beat it starts
-- on, its pitch (a MIDI note number), its length in
-- beats - all exact rationals, as the program wrote them -
-- and the waveform it sounds in, its timbre.
data NoteEvent = NoteEvent
  { eventStart :: Rational
  , eventPitch :: Rational
  , eventLength :: Rational
  , eventWaveform :: Waveform
  }
  deriving (Eq, Show)

-- | A sound as its performance: the note events it sounds,
-- in start order (events that start together ordered by
-- pitch, then by length, then by waveform, so the
-- performance is canonical), and the total length in beats
-- - how long the sound lasts from its first beat to its
-- end, rests included.
data Performance = Performance
  { performanceEvents :: [NoteEvent]
  , performanceLength :: Rational
  }
  deriving (Eq, Show)

-- | A sound's performance: its events, canonically ordered,
-- and its total length. A sequence's events are its first
-- sound's events followed by its second's, shifted later by
-- the first sound's length - no event of the second starts
-- before the first sound ends - so the canonical order is
-- the order 'flattenWithin' already gathers them in, and
-- the sort below only settles the events a chord starts
-- together. The waveform stands last in that settling for
-- the same reason the pitch stands in it at all: a chord
-- that sounds one note in two waveforms must flatten to
-- the same performance whichever side each wave was
-- written on, or playing together would not commute.
flattenSound :: Sound -> Performance
flattenSound sound =
  let (events, total) = flattenWithin 0 0 Nothing sound
   in Performance (sortBy (comparing eventOrder) events) total
  where
    eventOrder event =
      ( eventStart event
      , eventPitch event
      , eventLength event
      , eventWaveform event
      )

-- | How long a sound lasts, in beats: its performance's
-- total length, named because it is the one fact about a
-- sound the shell's console states.
soundLength :: Sound -> Rational
soundLength = performanceLength . flattenSound

-- | Flatten under a start offset (the beat this sound begins
-- on, within a sequence around it), a transposition
-- gathered so far, and the waveform in force - the wave of
-- the outermost 'Waveformed' wrapper around this sound, if
-- any wave wraps it at all. The result is the sound's
-- events - not yet canonically ordered; 'flattenSound'
-- orders them - and the length the sound itself takes,
-- which is what a sequence adds and a chord takes the
-- longer of. A length a leaf takes is never negative: a
-- note or rest whose length is not positive takes no time
-- at all.
flattenWithin ::
  Rational -> Rational -> Maybe Waveform -> Sound -> ([NoteEvent], Rational)
flattenWithin offset shift waveInForce sound = case sound of
  Note pitch beats
    | beats <= 0 -> ([], 0)
    | otherwise ->
        ( [ NoteEvent
              offset
              (pitch + shift)
              beats
              (fromMaybe Triangle waveInForce)
          ]
        , beats
        )
  Rest beats -> ([], max 0 beats)
  Sequence first second ->
    let (firstEvents, firstLength) =
          flattenWithin offset shift waveInForce first
        (secondEvents, secondLength) =
          flattenWithin (offset + firstLength) shift waveInForce second
     in (firstEvents ++ secondEvents, firstLength + secondLength)
  Together first second ->
    let (firstEvents, firstLength) =
          flattenWithin offset shift waveInForce first
        (secondEvents, secondLength) =
          flattenWithin offset shift waveInForce second
     in (firstEvents ++ secondEvents, max firstLength secondLength)
  Transposed amount inner ->
    flattenWithin offset (shift + amount) waveInForce inner
  Waveformed waveform inner ->
    -- The first wave met on the way in - the outermost -
    -- is the one in force for the whole subtree; a wave
    -- already in force is kept, and this one governs only
    -- where no outer wave does.
    let inForce = case waveInForce of
          Just outer -> Just outer
          Nothing -> Just waveform
     in flattenWithin offset shift inForce inner
