-- | Programs: whole activities, and running them.
--
-- The functional concept this module demonstrates is the
-- fold as the shape of a running program. The pure layer
-- ('Stroke.Eval') evaluates one expression; an activity - the
-- skeleton of docs/SPEC.md - is three expressions with a life
-- over time: an @init@ that is the first model, an @update@
-- that answers each event with the next model, and a @view@
-- that draws a model as a picture. Running one is a fold over
-- its event list: start from @init@'s value, apply @update@
-- to each event and the model it follows, and draw with
-- @view@ at every step. Nothing here holds state between
-- steps - the model is a value the caller carries from one
-- step to the next, exactly as a learner's own @update@
-- receives and returns it - so a shell can stop a run, resume
-- it, or replay it from its event list, and the test suite
-- can drive a whole activity without a browser.
module Stroke.Program
  ( Program (..)
  , startProgram
  , stepProgram
  , runProgram
  , viewPicture
  ) where

import Stroke.Ast (Expr)
import Stroke.Eval (EvalError (..), applyValue, eval)
import Stroke.Event (Event)
import Stroke.Picture (Picture)
import Stroke.Value (Value (..), ValueKind (..), kindOf)

-- | A whole activity, as its three expressions: the skeleton
-- of docs/SPEC.md, before any of it is evaluated. The three
-- are expressions like any other - in the editor they are the
-- three slots of one frame block (ADR 0026), and the parser
-- that reads the frame is what builds this type.
data Program = Program
  { -- | The starting model: an expression of any value.
    programInit :: Expr
  , -- | @Event -> Model -> Model@: a function of two
    -- arguments, curried like every Stroke function.
    programUpdate :: Expr
  , -- | @Model -> Picture@: a function whose answer must be
    -- a picture.
    programView :: Expr
  }
  deriving (Eq, Show)

-- | Start an activity: evaluate its @init@, and draw the
-- first model with its @view@. The answer is the model and
-- the picture the stage first shows; a refusal in either
-- expression is the refusal a learner must fix before the
-- activity can run at all.
startProgram :: Program -> Either EvalError (Value, Picture)
startProgram program = do
  model <- eval (programInit program)
  picture <- viewPicture program model
  pure (model, picture)

-- | Deliver one event to a running activity: apply its
-- @update@ to the event and then to the current model, and
-- draw the model that answers. The model going in is a value
-- a previous step (or 'startProgram') produced; the model
-- coming out is a value the next step takes. An event is
-- delivered whole, as a 'Stroke.Value.VEvent' - @update@
-- receives it the way it receives any argument, and takes it
-- apart by pattern matching.
stepProgram :: Program -> Event -> Value -> Either EvalError (Value, Picture)
stepProgram program event model = do
  nextModel <- deliver program event model
  picture <- viewPicture program nextModel
  pure (nextModel, picture)

-- | Run an activity over a whole event list: start it, then
-- deliver the events in order - the fold of docs/SPEC.md,
-- stated as one function. The answer is the final model and
-- its picture; the first refusal along the way ends the run
-- and is the answer, as a fold over 'Either' short-circuits.
runProgram :: Program -> [Event] -> Either EvalError (Value, Picture)
runProgram program events = do
  (model, picture) <- startProgram program
  deliverAll model picture events
  where
    deliverAll model picture [] = Right (model, picture)
    deliverAll model _picture (event : rest) = do
      (nextModel, nextPicture) <- stepProgram program event model
      deliverAll nextModel nextPicture rest

-- | One delivery, without the drawing: @update@ applied to
-- the event, and the function that answers applied to the
-- model. Each application can refuse in its own way - an
-- @update@ that is not a function, an @update@ whose answer
-- to an event is not a function either - and each refusal is
-- the evaluator's 'TypeMismatch', naming the function that
-- was expected and the value that arrived.
deliver :: Program -> Event -> Value -> Either EvalError Value
deliver program event model = do
  update <- eval (programUpdate program)
  ready <- applyValue update (VEvent event)
  applyValue ready model

-- | Draw a model: apply the activity's @view@ to it, and
-- require the answer to be a picture. A @view@ that answers
-- with anything else is refused by kind - the stage can only
-- draw pictures, and a number on it would be a lie about what
-- the program made.
viewPicture :: Program -> Value -> Either EvalError Picture
viewPicture program model = do
  view <- eval (programView program)
  answer <- applyValue view model
  case answer of
    VPicture picture -> Right picture
    other -> Left (TypeMismatch KindPicture (kindOf other))
