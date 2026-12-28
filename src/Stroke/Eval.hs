-- | The evaluator for Stroke's pure expression layer.
--
-- The functional concept this module demonstrates is the
-- interpreter as a pure function: 'eval' takes an expression and
-- returns either a value or a structured error, and nothing else
-- can happen - no printing, no state, no surprises. Same expression,
-- same environment, same result, every time; the test suite states
-- this as a QuickCheck law, because referential transparency is the
-- first idea Stroke teaches.
--
-- Errors are values of 'EvalError', never exceptions, so a learner
-- (or an editor) can be shown exactly what went wrong and where the
-- language refused to guess.
module Stroke.Eval
  ( EvalError (..)
  , eval
  , evalIn
  , matchPattern
  , applyValue
  ) where

import Data.Text (Text)
import Stroke.Ast (ArithOp (..), CompareOp (..), Expr (..), LogicOp (..), Pattern (..))
import Stroke.Event (Event (..))
import Stroke.Name (Name)
import Stroke.Picture (Color (..), Picture (..))
import Stroke.Sound (Sound (..))
import Stroke.Value
  ( Env
  , Value (..)
  , ValueKind (..)
  , emptyEnv
  , extendEnv
  , kindOf
  , lookupEnv
  )

-- | Everything that can go wrong while evaluating a pure
-- expression, as data. There is one constructor per refusal, and
-- each carries exactly the information a learner needs.
data EvalError
  = -- | A variable was referenced with no binding in scope.
    UnboundVariable Name
  | -- | A value of the wrong kind reached an operation:
    -- the kind that was expected, and the kind that arrived.
    TypeMismatch ValueKind ValueKind
  | -- | Division by zero. Reported, never thrown.
    DivisionByZero
  | -- | Two functions were asked to compare equal. Functions are
    -- not comparable values in Stroke.
    NotComparable ValueKind
  | -- | A match was given a value no case's pattern fits
    -- (ADR 0025). Stroke does not check a match's cases in
    -- advance - a learner is free to write a match that fits
    -- only some values - so the refusal arrives here, as data,
    -- when a value falls through every case.
    NoMatchingCase
  deriving (Eq, Show)

-- | Evaluate an expression in the empty environment.
eval :: Expr -> Either EvalError Value
eval = evalIn emptyEnv

-- | Evaluate an expression in a given environment.
--
-- This is a structural recursion over the expression tree: every
-- constructor of 'Expr' has exactly one case here, and the
-- compiler's exhaustiveness check (with @-Wall -Werror@) is what
-- guarantees the evaluator is total - a new expression form cannot
-- be added without deciding what it means.
evalIn :: Env -> Expr -> Either EvalError Value
evalIn env expr = case expr of
  NumberLit n -> Right (VNumber n)
  TextLit t -> Right (VText t)
  BoolLit b -> Right (VBool b)
  Var name -> case lookupEnv name env of
    Just value -> Right value
    Nothing -> Left (UnboundVariable name)
  Arith op lhs rhs -> do
    left <- evalNumber env lhs
    right <- evalNumber env rhs
    applyArith op left right
  Compare op lhs rhs -> do
    left <- evalIn env lhs
    right <- evalIn env rhs
    applyCompare op left right
  Logic op lhs rhs -> do
    -- Short-circuiting, like the branches of an @if@: when the
    -- left operand already decides the answer, the right operand
    -- is not evaluated at all, so an error inside it - a division
    -- by zero, say - is never even seen. Only when the left
    -- operand leaves the answer open is the right one asked.
    left <- evalBool env lhs
    case (op, left) of
      (And, False) -> Right (VBool False)
      (Or, True) -> Right (VBool True)
      _ -> VBool <$> evalBool env rhs
  Not operand -> do
    operandValue <- evalBool env operand
    Right (VBool (not operandValue))
  IfExpr condition thenBranch elseBranch -> do
    conditionValue <- evalIn env condition
    case conditionValue of
      VBool True -> evalIn env thenBranch
      VBool False -> evalIn env elseBranch
      other -> Left (TypeMismatch KindBool (kindOf other))
  MatchExpr scrutinee cases -> do
    -- The value is evaluated once, before any case is tried:
    -- an error in it is reported before the cases are even
    -- looked at, and no case's body is evaluated unless its
    -- pattern is the one that fits.
    value <- evalIn env scrutinee
    firstFittingCase env value cases
  Let name bound body -> do
    boundValue <- evalIn env bound
    evalIn (extendEnv name boundValue env) body
  Lambda parameter body -> Right (VClosure parameter body env)
  Apply function argument -> do
    functionValue <- evalIn env function
    argumentValue <- evalIn env argument
    applyValue functionValue argumentValue
  ListLit elements -> VList <$> traverse (evalIn env) elements
  MapExpr function list -> do
    functionValue <- evalIn env function
    elements <- evalList env list
    VList <$> traverse (applyValue functionValue) elements
  FilterExpr predicate list -> do
    predicateValue <- evalIn env predicate
    elements <- evalList env list
    VList <$> filterByPredicate predicateValue elements
  FoldExpr step initial list -> do
    stepValue <- evalIn env step
    initialValue <- evalIn env initial
    elements <- evalList env list
    foldFromLeft stepValue initialValue elements
  CircleExpr radius -> do
    radiusValue <- evalNumber env radius
    Right (VPicture (Circle radiusValue))
  RectangleExpr width height -> do
    widthValue <- evalNumber env width
    heightValue <- evalNumber env height
    Right (VPicture (Rectangle widthValue heightValue))
  LineExpr x y -> do
    xValue <- evalNumber env x
    yValue <- evalNumber env y
    Right (VPicture (Line xValue yValue))
  TriangleExpr width height -> do
    widthValue <- evalNumber env width
    heightValue <- evalNumber env height
    Right (VPicture (Triangle widthValue heightValue))
  TextPictureExpr textExpr -> do
    textValue <- evalText env textExpr
    Right (VPicture (TextPicture textValue))
  BlankExpr -> Right (VPicture EmptyPicture)
  MemoExpr -> Right (VPicture MemoPicture)
  OverlayExpr below above -> do
    belowValue <- evalPicture env below
    aboveValue <- evalPicture env above
    Right (VPicture (Overlay belowValue aboveValue))
  NamedColorExpr color -> Right (VColor color)
  RgbExpr red green blue -> do
    redValue <- evalNumber env red
    greenValue <- evalNumber env green
    blueValue <- evalNumber env blue
    Right (VColor (Rgb redValue greenValue blueValue))
  ColorExpr color picture -> do
    colorValue <- evalColor env color
    pictureValue <- evalPicture env picture
    Right (VPicture (Colored colorValue pictureValue))
  MoveExpr picture dx dy -> do
    pictureValue <- evalPicture env picture
    dxValue <- evalNumber env dx
    dyValue <- evalNumber env dy
    Right (VPicture (Translated dxValue dyValue pictureValue))
  RotateExpr picture degrees -> do
    pictureValue <- evalPicture env picture
    degreesValue <- evalNumber env degrees
    Right (VPicture (Rotated degreesValue pictureValue))
  ScaleExpr picture factor -> do
    pictureValue <- evalPicture env picture
    factorValue <- evalNumber env factor
    Right (VPicture (Scaled factorValue pictureValue))
  NoteExpr pitch beats -> do
    pitchValue <- evalNumber env pitch
    beatsValue <- evalNumber env beats
    Right (VSound (Note pitchValue beatsValue))
  RestExpr beats -> do
    beatsValue <- evalNumber env beats
    Right (VSound (Rest beatsValue))
  SequenceExpr first second -> do
    firstValue <- evalSound env first
    secondValue <- evalSound env second
    Right (VSound (Sequence firstValue secondValue))
  TogetherExpr first second -> do
    firstValue <- evalSound env first
    secondValue <- evalSound env second
    Right (VSound (Together firstValue secondValue))
  TransposeExpr sound semitones -> do
    soundValue <- evalSound env sound
    semitonesValue <- evalNumber env semitones
    Right (VSound (Transposed semitonesValue soundValue))
  WaveExpr waveform sound -> do
    soundValue <- evalSound env sound
    Right (VSound (Waveformed waveform soundValue))

-- | Try a match's cases against a value, from the top: the
-- first case whose pattern fits is the answer - its body,
-- evaluated in the environment extended with the bindings
-- the fit made, which are in scope in that body and nowhere
-- else. A value no case fits is 'NoMatchingCase': a refusal,
-- never a crash, and the bodies of the cases not taken are
-- never evaluated.
firstFittingCase :: Env -> Value -> [(Pattern, Expr)] -> Either EvalError Value
firstFittingCase _ _ [] = Left NoMatchingCase
firstFittingCase env value ((pat, body) : rest) =
  case matchPattern pat value of
    Just bindings -> evalIn (extendWithBindings bindings env) body
    Nothing -> firstFittingCase env value rest

-- | An environment extended with a list of bindings, in
-- order: a later binding of the same name stands where an
-- earlier one did, the way a list of 'let's would nest. (The
-- block parser refuses a pattern that binds one name twice,
-- so a program from the editor never leans on this order; a
-- hand-built pattern still has a defined meaning.)
extendWithBindings :: [(Name, Value)] -> Env -> Env
extendWithBindings bindings env =
  foldl' (\scope (name, value) -> extendEnv name value scope) env bindings

-- | Does a pattern fit a value, and if it does, what does the
-- fit bind? A pure question with a two-part answer: 'Nothing'
-- when the pattern does not fit, and the bindings the fit
-- makes - in the order the names stand in the pattern - when
-- it does. Not fitting is never an error: a number pattern
-- that meets a text simply does not fit it, and a cons
-- pattern that meets the empty list does not fit either, so
-- the match moves on to its next case. A literal fits only
-- the one value it names - a number pattern by exact rational
-- equality, so the pattern @1\/3@ fits the value of @1 \/ 3@
-- itself, never an approximation of it.
matchPattern :: Pattern -> Value -> Maybe [(Name, Value)]
matchPattern pat value = case (pat, value) of
  (NumberPattern wanted, VNumber actual)
    | wanted == actual -> Just []
  (TextPattern wanted, VText actual)
    | wanted == actual -> Just []
  (BoolPattern wanted, VBool actual)
    | wanted == actual -> Just []
  (NamePattern name, _) -> Just [(name, value)]
  (WildcardPattern, _) -> Just []
  (NilPattern, VList []) -> Just []
  (ConsPattern headPattern tailPattern, VList (first : rest)) -> do
    headBindings <- matchPattern headPattern first
    tailBindings <- matchPattern tailPattern (VList rest)
    Just (headBindings ++ tailBindings)
  -- The event patterns (ADR 0026) fit an event by fitting the
  -- patterns they carry to the numbers the event carries: a
  -- tick's pattern meets the tick's seconds as a number, and
  -- a click's two patterns meet its two coordinates. Fitting
  -- a constructor is fitting its parts - the same move the
  -- cons pattern makes over a list's parts.
  (TickPattern secondsPattern, VEvent (Tick seconds)) ->
    matchPattern secondsPattern (VNumber seconds)
  (ClickPattern xPattern yPattern, VEvent (Click x y)) -> do
    xBindings <- matchPattern xPattern (VNumber x)
    yBindings <- matchPattern yPattern (VNumber y)
    Just (xBindings ++ yBindings)
  -- Every other pairing is a pattern meeting a value it does
  -- not describe: a literal of the wrong kind, the empty-list
  -- pattern meeting a list with items, a cons pattern meeting
  -- anything but a non-empty list, an event pattern meeting
  -- the other event or no event at all. None of them fits.
  _ -> Nothing

-- | Evaluate an expression that must produce a boolean.
evalBool :: Env -> Expr -> Either EvalError Bool
evalBool env expr = do
  value <- evalIn env expr
  case value of
    VBool b -> Right b
    other -> Left (TypeMismatch KindBool (kindOf other))

-- | Evaluate an expression that must produce a number.
evalNumber :: Env -> Expr -> Either EvalError Rational
evalNumber env expr = do
  value <- evalIn env expr
  case value of
    VNumber n -> Right n
    other -> Left (TypeMismatch KindNumber (kindOf other))

-- | Evaluate an expression that must produce a text.
evalText :: Env -> Expr -> Either EvalError Text
evalText env expr = do
  value <- evalIn env expr
  case value of
    VText text -> Right text
    other -> Left (TypeMismatch KindText (kindOf other))

-- | Evaluate an expression that must produce a color.
evalColor :: Env -> Expr -> Either EvalError Color
evalColor env expr = do
  value <- evalIn env expr
  case value of
    VColor color -> Right color
    other -> Left (TypeMismatch KindColor (kindOf other))

-- | Evaluate an expression that must produce a picture.
evalPicture :: Env -> Expr -> Either EvalError Picture
evalPicture env expr = do
  value <- evalIn env expr
  case value of
    VPicture picture -> Right picture
    other -> Left (TypeMismatch KindPicture (kindOf other))

-- | Evaluate an expression that must produce a sound.
evalSound :: Env -> Expr -> Either EvalError Sound
evalSound env expr = do
  value <- evalIn env expr
  case value of
    VSound sound -> Right sound
    other -> Left (TypeMismatch KindSound (kindOf other))

-- | Evaluate an expression that must produce a list, and return
-- its elements.
evalList :: Env -> Expr -> Either EvalError [Value]
evalList env expr = do
  value <- evalIn env expr
  case value of
    VList elements -> Right elements
    other -> Left (TypeMismatch KindList (kindOf other))

-- | Apply an already-evaluated function value to an argument value.
-- The only functions are closures, so application extends the
-- environment the closure captured when it was defined - not the
-- environment of the caller. This is lexical scoping, and the test
-- suite pins it down with an example. It is exported for the one
-- caller outside evaluation itself: 'Stroke.Program', which runs
-- an activity by applying its @update@ and @view@ functions to
-- values - an event, a model - that were never expressions.
applyValue :: Value -> Value -> Either EvalError Value
applyValue function argument = case function of
  VClosure parameter body capturedEnv ->
    evalIn (extendEnv parameter argument capturedEnv) body
  other -> Left (TypeMismatch KindFunction (kindOf other))

-- | Arithmetic on two numbers. Division checks its divisor first:
-- in Stroke, dividing by zero is an answer (an error value), not
-- a crash.
applyArith :: ArithOp -> Rational -> Rational -> Either EvalError Value
applyArith op left right = case op of
  Add -> Right (VNumber (left + right))
  Subtract -> Right (VNumber (left - right))
  Multiply -> Right (VNumber (left * right))
  Divide
    | right == 0 -> Left DivisionByZero
    | otherwise -> Right (VNumber (left / right))

-- | Comparison of two values, dispatched to the two helpers below.
applyCompare :: CompareOp -> Value -> Value -> Either EvalError Value
applyCompare op left right = case op of
  LessThan -> applyOrdering (<) left right
  LessThanOrEqual -> applyOrdering (<=) left right
  GreaterThan -> applyOrdering (>) left right
  GreaterThanOrEqual -> applyOrdering (>=) left right
  EqualTo -> applyEquality (==) left right
  NotEqualTo -> applyEquality (/=) left right

-- | An ordering comparison. Numbers only: anything else is a type
-- mismatch naming the first value that is not a number.
applyOrdering
  :: (Rational -> Rational -> Bool)
  -> Value
  -> Value
  -> Either EvalError Value
applyOrdering relation left right = case (left, right) of
  (VNumber a, VNumber b) -> Right (VBool (relation a b))
  (VNumber _, other) -> Left (TypeMismatch KindNumber (kindOf other))
  (other, _) -> Left (TypeMismatch KindNumber (kindOf other))

-- | An equality comparison. Any two values may be compared - values
-- of different kinds are simply unequal - except functions, which
-- cannot be compared at all.
applyEquality
  :: (Value -> Value -> Bool)
  -> Value
  -> Value
  -> Either EvalError Value
applyEquality relation left right = case (left, right) of
  (VClosure {}, _) -> Left (NotComparable KindFunction)
  (_, VClosure {}) -> Left (NotComparable KindFunction)
  _ -> Right (VBool (relation left right))

-- | Keep the elements a predicate accepts. The predicate must
-- answer with a boolean for every element; anything else is a
-- type mismatch, reported on the first offending element.
filterByPredicate :: Value -> [Value] -> Either EvalError [Value]
filterByPredicate predicate elements =
  concat <$> traverse keepIfAccepted elements
  where
    keepIfAccepted element = do
      verdict <- applyValue predicate element
      case verdict of
        VBool True -> Right [element]
        VBool False -> Right []
        other -> Left (TypeMismatch KindBool (kindOf other))

-- | A left fold over evaluated elements, written as explicit
-- recursion so the order is visible: the step function is curried,
-- so folding applies it to the accumulator first and to the next
-- element second, one element at a time, left to right.
foldFromLeft :: Value -> Value -> [Value] -> Either EvalError Value
foldFromLeft _step accumulator [] = Right accumulator
foldFromLeft step accumulator (element : rest) = do
  withAccumulator <- applyValue step accumulator
  nextAccumulator <- applyValue withAccumulator element
  foldFromLeft step nextAccumulator rest
