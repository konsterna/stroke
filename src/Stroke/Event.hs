-- | Events: the things that happen to a running activity.
--
-- The functional concept this module demonstrates is the
-- algebraic data type as the vocabulary of a boundary. The
-- shell's world is full of happenings - a clock ticking, a
-- learner clicking the stage - and none of them is a command
-- or a callback: each one arrives in a program as a value of
-- this type, is received by the program's @update@ function,
-- and is taken apart by pattern matching (ADR 0026), the way
-- any other value is. Nothing about an event is hidden state:
-- a run of an activity is a list of these, and replaying the
-- list replays the run.
--
-- 'Event' is the language's first built-in algebraic data
-- type (ADR 0026): its constructors are part of the language,
-- not defined by the learner, and each carries exactly the
-- facts of its happening as exact Stroke numbers. The set is
-- deliberately small - the clock and the stage click - and
-- grows by ADR, not by accumulation: a key press is the named
-- next addition, recorded in ADR 0026 and not built here.
module Stroke.Event
  ( Event (..)
  , stepsPerSecond
  , tickAtStep
  ) where

-- | Something that happened to an activity, as data.
data Event
  = -- | The activity clock ticked. The number is the time
    -- since the activity started, in seconds - an exact
    -- rational, like every Stroke number, so a program that
    -- reasons about time reasons exactly.
    Tick Rational
  | -- | The learner clicked the stage. The two numbers are
    -- where, in the stage's own coordinates: the origin at
    -- the centre, @x@ growing to the right and @y@ up, the
    -- canvas running from -100 to 100 across and -75 to 75
    -- up (docs/SPEC.md, ADR 0017) - the same coordinates a
    -- picture is drawn in, so a click and a drawing can be
    -- compared directly. A click at the canvas's edge is a
    -- whole number here; a click between the stage's pixels
    -- is the exact fraction of them the shell measured.
    Click Rational Rational
  deriving (Eq, Show)

-- | How many ticks the activity clock delivers in a second.
-- The step is fixed - the same for every activity, every
-- run - because a run must be replayable: the event list of
-- a run names its ticks by their step count, and a step
-- count means the same time in every replay only if the
-- rate never varies.
stepsPerSecond :: Int
stepsPerSecond = 30

-- | The tick event of a step count: the @n@th tick of a run
-- carries @n@ steps' worth of seconds. The first tick of a
-- run is step 1 - an activity is told about time only once
-- some has passed - and step 30 carries exactly one second.
tickAtStep :: Int -> Event
tickAtStep step =
  Tick (fromIntegral step / fromIntegral stepsPerSecond)
