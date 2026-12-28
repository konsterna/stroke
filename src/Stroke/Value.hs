-- | Values: the result of evaluating a Stroke expression, and the
-- environments that bind names to values.
--
-- The functional concept this module demonstrates is state as data:
-- an environment is an ordinary immutable value that is passed in
-- and returned, never a hidden global that changes behind the
-- reader's back - the same discipline Stroke teaches about the
-- learner's own programs, applied to the implementation.
module Stroke.Value
  ( Value (..)
  , ValueKind (..)
  , kindOf
  , Env
  , emptyEnv
  , extendEnv
  , lookupEnv
  ) where

import Data.Map.Strict (Map)
import qualified Data.Map.Strict as Map
import Data.Text (Text)
import Stroke.Ast (Expr)
import Stroke.Event (Event)
import Stroke.Name (Name)
import Stroke.Picture (Color, Picture)
import Stroke.Sound (Sound)

-- | An evaluation environment: an immutable mapping from names to
-- values. Extending an environment returns a new one; nothing is
-- ever mutated or rebound in place.
newtype Env = Env (Map Name Value)
  deriving (Eq, Show)

-- | The environment with no bindings.
emptyEnv :: Env
emptyEnv = Env Map.empty

-- | A new environment with one more binding than the given one.
extendEnv :: Name -> Value -> Env -> Env
extendEnv name value (Env bindings) = Env (Map.insert name value bindings)

-- | The value bound to a name, if any.
lookupEnv :: Name -> Env -> Maybe Value
lookupEnv name (Env bindings) = Map.lookup name bindings

-- | A Stroke value. Functions are closures: a parameter, a body,
-- and the environment the function was defined in, captured as a
-- value. There is no hidden state anywhere in this type.
data Value
  = VNumber Rational
  | VText Text
  | VBool Bool
  | VList [Value]
  | VPicture Picture
  | VColor Color
  | VSound Sound
  | -- | An event, delivered to a running activity (ADR 0026).
    -- Events are values like any other: an @update@ function
    -- receives one as an ordinary argument, may store it in
    -- the model, and takes it apart by pattern matching.
    VEvent Event
  | VClosure Name Expr Env
  deriving (Eq, Show)

-- | The kind of a value, used in error reports: a learner-facing
-- classification, deliberately coarser than a type.
data ValueKind
  = KindNumber
  | KindText
  | KindBool
  | KindList
  | KindPicture
  | KindColor
  | KindSound
  | KindEvent
  | KindFunction
  deriving (Eq, Show)

-- | The kind of a given value.
kindOf :: Value -> ValueKind
kindOf value = case value of
  VNumber _ -> KindNumber
  VText _ -> KindText
  VBool _ -> KindBool
  VList _ -> KindList
  VPicture _ -> KindPicture
  VColor _ -> KindColor
  VSound _ -> KindSound
  VEvent _ -> KindEvent
  VClosure {} -> KindFunction
