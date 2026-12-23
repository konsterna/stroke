-- | The abstract syntax tree of Stroke's pure expression layer.
--
-- The functional concept this module demonstrates is the algebraic
-- data type as the definition of a language: the whole grammar is
-- one type, each form is one constructor, and every tool that works
-- on programs (the evaluator today, the type checker and the block
-- editor later) is a function over this type that the compiler
-- forces to handle every case.
--
-- Every node is an expression: there is no statement type, no
-- assignment form, and no loop form, and there never will be
-- (docs/SPEC.md, Guardrails). Sequence exists only in the monad
-- layer, which this slice does not implement yet.
--
-- The tree stores node kinds and values only - never label text -
-- so a program is identical in every UI language (ADR 0007).
module Stroke.Ast
  ( Expr (..)
  , ArithOp (..)
  , CompareOp (..)
  ) where

import Data.Text (Text)
import Stroke.Name (Name)

-- | Binary arithmetic operators. Division is by zero-checked at
-- evaluation time; see 'Stroke.Eval.EvalError'.
data ArithOp
  = Add
  | Subtract
  | Multiply
  | Divide
  deriving (Eq, Show)

-- | Comparison operators. The ordering operators apply to numbers
-- only; 'EqualTo' and 'NotEqualTo' apply to any two values except
-- functions, which are not comparable.
data CompareOp
  = LessThan
  | LessThanOrEqual
  | GreaterThan
  | GreaterThanOrEqual
  | EqualTo
  | NotEqualTo
  deriving (Eq, Show)

-- | A pure Stroke expression.
data Expr
  = -- | A number literal. Numbers are exact rationals: a child who
    -- divides 1 by 3 and multiplies by 3 gets 1 back.
    NumberLit Rational
  | -- | A text literal.
    TextLit Text
  | -- | A boolean literal.
    BoolLit Bool
  | -- | A variable reference, resolved against the environment.
    Var Name
  | -- | Arithmetic on two number expressions.
    Arith ArithOp Expr Expr
  | -- | A comparison, producing a boolean.
    Compare CompareOp Expr Expr
  | -- | @if@ as an expression: condition, then-branch, else-branch.
    IfExpr Expr Expr Expr
  | -- | Immutable binding: @Let name bound body@ binds the value of
    -- @bound@ to @name@ inside @body@ only. There is no assignment;
    -- this is the only way a name gains a value.
    Let Name Expr Expr
  | -- | A one-argument function. Multi-argument functions are built
    -- by currying, as in Haskell.
    Lambda Name Expr
  | -- | Function application.
    Apply Expr Expr
  | -- | A list of expressions, evaluated element by element.
    ListLit [Expr]
  | -- | @MapExpr function list@: apply a function to every element.
    MapExpr Expr Expr
  | -- | @FilterExpr predicate list@: keep the elements for which
    -- the predicate returns true.
    FilterExpr Expr Expr
  | -- | @FoldExpr step initial list@: fold a list to one value with
    -- a curried two-argument step function, from the left:
    -- @step (step initial first) second ...@.
    FoldExpr Expr Expr Expr
  deriving (Eq, Show)
