-- | Examples for the evaluator, 'Stroke.Eval': literals, the
-- operations on them, binding, functions, and the list
-- primitives. Each example states one behaviour of 'eval' as a
-- readable specification.
module Stroke.EvalSpec (spec) where

import Data.Ratio ((%))
import Stroke.Ast (ArithOp (..), CompareOp (..), Expr (..), LogicOp (..), Pattern (..))
import Stroke.Eval (EvalError (..), eval, matchPattern)
import Stroke.Event (Event (..))
import Stroke.Name (Name (..))
import Stroke.TestHelpers
  ( addFn
  , doubleFn
  , identityFn
  , listOf
  , num
  , vlistOf
  , vnum
  )
import Stroke.Value (Value (..), ValueKind (..))
import Test.Hspec (Spec, describe, it, shouldBe)

spec :: Spec
spec = do
  describe "literals" $ do
    it "evaluates a number literal to a number value" $
      eval (num 42) `shouldBe` Right (vnum 42)
    it "evaluates a text literal" $
      eval (TextLit "hello") `shouldBe` Right (VText "hello")
    it "evaluates a boolean literal" $
      eval (BoolLit True) `shouldBe` Right (VBool True)

  describe "arithmetic" $ do
    it "adds two numbers" $
      eval (Arith Add (num 2) (num 3)) `shouldBe` Right (vnum 5)
    it "divides exactly, as rationals" $
      eval (Arith Divide (num 1) (num 4)) `shouldBe` Right (VNumber (1 % 4))
    it "reports division by zero as data, not an exception" $
      eval (Arith Divide (num 1) (num 0)) `shouldBe` Left DivisionByZero
    it "rejects arithmetic on text" $
      eval (Arith Add (TextLit "a") (num 1))
        `shouldBe` Left (TypeMismatch KindNumber KindText)

  describe "comparison" $ do
    it "compares numbers with less-than" $
      eval (Compare LessThan (num 2) (num 3)) `shouldBe` Right (VBool True)
    it "tests equality across kinds as false, not an error" $
      eval (Compare EqualTo (num 1) (TextLit "one")) `shouldBe` Right (VBool False)
    it "refuses to compare functions" $
      eval (Compare EqualTo identityFn identityFn)
        `shouldBe` Left (NotComparable KindFunction)
    it "rejects ordering on text" $
      eval (Compare LessThan (TextLit "a") (TextLit "b"))
        `shouldBe` Left (TypeMismatch KindNumber KindText)

  describe "boolean logic" $ do
    -- The expression that must never be evaluated in the
    -- short-circuit examples below: (1 / 0) = 0, whose left side
    -- is a division by zero.
    let unreachable = Compare EqualTo (Arith Divide (num 1) (num 0)) (num 0)
    it "and is true only when both sides are true" $ do
      eval (Logic And (BoolLit True) (BoolLit True)) `shouldBe` Right (VBool True)
      eval (Logic And (BoolLit True) (BoolLit False)) `shouldBe` Right (VBool False)
      eval (Logic And (BoolLit False) (BoolLit True)) `shouldBe` Right (VBool False)
      eval (Logic And (BoolLit False) (BoolLit False)) `shouldBe` Right (VBool False)
    it "or is false only when both sides are false" $ do
      eval (Logic Or (BoolLit True) (BoolLit True)) `shouldBe` Right (VBool True)
      eval (Logic Or (BoolLit True) (BoolLit False)) `shouldBe` Right (VBool True)
      eval (Logic Or (BoolLit False) (BoolLit True)) `shouldBe` Right (VBool True)
      eval (Logic Or (BoolLit False) (BoolLit False)) `shouldBe` Right (VBool False)
    it "does not evaluate the right side of and when the left is false" $
      eval (Logic And (BoolLit False) unreachable) `shouldBe` Right (VBool False)
    it "does not evaluate the right side of or when the left is true" $
      eval (Logic Or (BoolLit True) unreachable) `shouldBe` Right (VBool True)
    it "does evaluate the right side when the left does not decide" $ do
      eval (Logic And (BoolLit True) unreachable) `shouldBe` Left DivisionByZero
      eval (Logic Or (BoolLit False) unreachable) `shouldBe` Left DivisionByZero
    it "rejects non-boolean operands" $ do
      eval (Logic And (num 1) (BoolLit True))
        `shouldBe` Left (TypeMismatch KindBool KindNumber)
      eval (Logic And (BoolLit True) (num 1))
        `shouldBe` Left (TypeMismatch KindBool KindNumber)
      eval (Logic Or (TextLit "a") (BoolLit False))
        `shouldBe` Left (TypeMismatch KindBool KindText)

  describe "negation" $ do
    it "negates true to false" $
      eval (Not (BoolLit True)) `shouldBe` Right (VBool False)
    it "negates false to true" $
      eval (Not (BoolLit False)) `shouldBe` Right (VBool True)
    it "negating twice returns the original value" $ do
      eval (Not (Not (BoolLit True))) `shouldBe` Right (VBool True)
      eval (Not (Not (BoolLit False))) `shouldBe` Right (VBool False)
    it "rejects a non-boolean operand" $ do
      eval (Not (num 1))
        `shouldBe` Left (TypeMismatch KindBool KindNumber)
      eval (Not (TextLit "a"))
        `shouldBe` Left (TypeMismatch KindBool KindText)

  describe "if expressions" $ do
    it "takes the then branch when the condition is true" $
      eval (IfExpr (BoolLit True) (num 1) (num 2)) `shouldBe` Right (vnum 1)
    it "takes the else branch when the condition is false" $
      eval (IfExpr (BoolLit False) (num 1) (num 2)) `shouldBe` Right (vnum 2)
    it "rejects a non-boolean condition" $
      eval (IfExpr (num 1) (num 2) (num 3))
        `shouldBe` Left (TypeMismatch KindBool KindNumber)

  describe "binding and variables" $ do
    it "looks up a let-bound name" $
      eval (Let (Name "x") (num 7) (Var (Name "x"))) `shouldBe` Right (vnum 7)
    it "reports an unbound variable by name" $
      eval (Var (Name "missing"))
        `shouldBe` Left (UnboundVariable (Name "missing"))
    it "does not leak a let binding outside its body" $
      eval (Let (Name "x") (num 1) (Var (Name "y")))
        `shouldBe` Left (UnboundVariable (Name "y"))

  describe "functions" $ do
    it "applies a lambda" $
      eval (Apply doubleFn (num 21)) `shouldBe` Right (vnum 42)
    it "captures the defining environment (closures)" $ do
      let expr =
            Let
              (Name "base")
              (num 10)
              ( Let
                  (Name "addBase")
                  (Lambda (Name "x") (Arith Add (Var (Name "x")) (Var (Name "base"))))
                  (Apply (Var (Name "addBase")) (num 5))
              )
      eval expr `shouldBe` Right (vnum 15)
    it "rejects applying a non-function" $
      eval (Apply (num 3) (num 4))
        `shouldBe` Left (TypeMismatch KindFunction KindNumber)

  describe "lists and higher-order primitives" $ do
    it "evaluates a list literal element by element" $
      eval (ListLit [num 1, Arith Add (num 1) (num 1)])
        `shouldBe` Right (vlistOf [1, 2])
    it "maps a function over a list" $
      eval (MapExpr doubleFn (listOf [1, 2, 3]))
        `shouldBe` Right (vlistOf [2, 4, 6])
    it "rejects mapping over a non-list" $
      eval (MapExpr doubleFn (num 5))
        `shouldBe` Left (TypeMismatch KindList KindNumber)
    it "filters with a predicate" $ do
      let isPositive =
            Lambda (Name "x") (Compare GreaterThan (Var (Name "x")) (num 0))
      eval (FilterExpr isPositive (listOf [2, -1, 3, 0]))
        `shouldBe` Right (vlistOf [2, 3])
    it "rejects a predicate that does not return a boolean" $
      eval (FilterExpr doubleFn (listOf [1]))
        `shouldBe` Left (TypeMismatch KindBool KindNumber)
    it "folds a list to a single value, from the left" $
      eval (FoldExpr addFn (num 0) (listOf [1, 2, 3, 4]))
        `shouldBe` Right (vnum 10)
    it "propagates an error from inside a mapped function" $
      eval (MapExpr (Lambda (Name "x") (Arith Divide (Var (Name "x")) (num 0))) (listOf [1]))
        `shouldBe` Left DivisionByZero

  describe "pattern matching" $ do
    -- The match expression (ADR 0025): the value it is given is
    -- tried against each case's pattern from the top, the first
    -- pattern that fits wins, and its body is the answer, with
    -- the names the pattern bound standing in it. A pattern
    -- either fits a value or it does not - there is no third
    -- outcome and no error in not fitting; the only refusal is
    -- a match no case of which fits.
    it "fits a number pattern by exact value" $ do
      eval
        ( MatchExpr
            (num 2)
            [ (NumberPattern 1, num 10)
            , (NumberPattern 2, num 20)
            ]
        )
        `shouldBe` Right (vnum 20)
      eval
        ( MatchExpr
            (Arith Divide (num 1) (num 3))
            [(NumberPattern (1 % 3), num 10), (WildcardPattern, num 20)]
        )
        `shouldBe` Right (vnum 10)
    it "fits text and boolean patterns by their values" $ do
      eval
        ( MatchExpr
            (TextLit "memo")
            [ (TextPattern "turtle", num 10)
            , (TextPattern "memo", num 20)
            ]
        )
        `shouldBe` Right (vnum 20)
      eval
        ( MatchExpr
            (BoolLit False)
            [ (BoolPattern True, num 10)
            , (BoolPattern False, num 20)
            ]
        )
        `shouldBe` Right (vnum 20)
    it "takes the first case whose pattern fits" $ do
      eval
        ( MatchExpr
            (num 1)
            [ (NumberPattern 1, num 10)
            , (WildcardPattern, num 20)
            ]
        )
        `shouldBe` Right (vnum 10)
      eval
        ( MatchExpr
            (num 1)
            [ (WildcardPattern, num 20)
            , (NumberPattern 1, num 10)
            ]
        )
        `shouldBe` Right (vnum 20)
    it "binds a name pattern to the whole value" $
      eval
        ( MatchExpr
            (listOf [1, 2])
            [(NamePattern (Name "xs"), Var (Name "xs"))]
        )
        `shouldBe` Right (vlistOf [1, 2])
    it "binds nothing for a wildcard pattern" $ do
      eval
        (MatchExpr (num 42) [(WildcardPattern, num 7)])
        `shouldBe` Right (vnum 7)
      eval
        (MatchExpr (num 42) [(WildcardPattern, Var (Name "anything"))])
        `shouldBe` Left (UnboundVariable (Name "anything"))
    it "fits the empty-list pattern only to the empty list" $ do
      eval
        ( MatchExpr
            (listOf [])
            [ (NilPattern, num 10)
            , (WildcardPattern, num 20)
            ]
        )
        `shouldBe` Right (vnum 10)
      eval
        ( MatchExpr
            (listOf [1])
            [ (NilPattern, num 10)
            , (WildcardPattern, num 20)
            ]
        )
        `shouldBe` Right (vnum 20)
    it "binds the head and the tail of a list for a cons pattern" $ do
      let byHeadAndTail body =
            MatchExpr
              (listOf [1, 2, 3])
              [ ( ConsPattern
                    (NamePattern (Name "head"))
                    (NamePattern (Name "tail"))
                , body
                )
              ]
      eval (byHeadAndTail (Var (Name "head"))) `shouldBe` Right (vnum 1)
      eval (byHeadAndTail (Var (Name "tail")))
        `shouldBe` Right (vlistOf [2, 3])
    it "fits a pattern nested inside a cons pattern" $ do
      -- 1 : rest - the head position holds a pattern of its
      -- own, so the case fits only a list that starts with 1,
      -- and binds the rest of it.
      let startsWithOne scrutinee =
            MatchExpr
              scrutinee
              [ ( ConsPattern
                    (NumberPattern 1)
                    (NamePattern (Name "rest"))
                , Var (Name "rest")
                )
              , (WildcardPattern, listOf [])
              ]
      eval (startsWithOne (listOf [1, 2, 3]))
        `shouldBe` Right (vlistOf [2, 3])
      eval (startsWithOne (listOf [9, 2, 3]))
        `shouldBe` Right (vlistOf [])
    it "keeps a case's bindings inside that case's body" $ do
      -- The name a pattern binds shadows an outer binding of
      -- the same name inside its body, and only there: outside
      -- the match, the outer binding is untouched.
      let program =
            Let
              (Name "x")
              (num 100)
              ( Arith
                  Add
                  ( MatchExpr
                      (listOf [7])
                      [ ( ConsPattern
                            (NamePattern (Name "x"))
                            WildcardPattern
                        , Var (Name "x")
                        )
                      ]
                  )
                  (Var (Name "x"))
              )
      eval program `shouldBe` Right (vnum 107)
      -- A name bound by one case is not bound in another: the
      -- second case below is the one taken, and its body asks
      -- for a name only the first case would have bound.
      eval
        ( MatchExpr
            (listOf [])
            [ ( ConsPattern
                  (NamePattern (Name "head"))
                  WildcardPattern
              , num 1
              )
            , (WildcardPattern, Var (Name "head"))
            ]
        )
        `shouldBe` Left (UnboundVariable (Name "head"))
    it "never evaluates the bodies of the cases it does not take" $ do
      let unreachable = Arith Divide (num 1) (num 0)
      eval
        ( MatchExpr
            (num 1)
            [ (NumberPattern 1, num 10)
            , (WildcardPattern, unreachable)
            ]
        )
        `shouldBe` Right (vnum 10)
    it "reports an error in the value itself, before any case" $
      eval
        ( MatchExpr
            (Arith Divide (num 1) (num 0))
            [(WildcardPattern, num 10)]
        )
        `shouldBe` Left DivisionByZero
    it "refuses, by name, a match no case of which fits" $ do
      eval
        (MatchExpr (listOf [1]) [(NilPattern, num 10)])
        `shouldBe` Left NoMatchingCase
      eval
        (MatchExpr (num 5) [(NumberPattern 6, num 10)])
        `shouldBe` Left NoMatchingCase
      eval (MatchExpr (num 5) []) `shouldBe` Left NoMatchingCase

  describe "matchPattern" $ do
    -- The pure matcher the match expression is built on: a
    -- pattern and a value, answered with the bindings the fit
    -- makes, or with no answer at all.
    it "answers with no bindings for a fitting literal" $ do
      matchPattern (NumberPattern 2) (vnum 2) `shouldBe` Just []
      matchPattern (TextPattern "memo") (VText "memo") `shouldBe` Just []
      matchPattern (BoolPattern True) (VBool True) `shouldBe` Just []
    it "does not fit a literal of a different value or kind" $ do
      matchPattern (NumberPattern 2) (vnum 3) `shouldBe` Nothing
      matchPattern (NumberPattern 2) (VText "2") `shouldBe` Nothing
      matchPattern (BoolPattern True) (vnum 1) `shouldBe` Nothing
    it "binds the value for a name pattern, and nothing for a wildcard" $ do
      matchPattern (NamePattern (Name "x")) (vnum 42)
        `shouldBe` Just [(Name "x", vnum 42)]
      matchPattern WildcardPattern (vnum 42) `shouldBe` Just []
    it "fits the empty-list pattern only to the empty list" $ do
      matchPattern NilPattern (VList []) `shouldBe` Just []
      matchPattern NilPattern (vlistOf [1]) `shouldBe` Nothing
      matchPattern NilPattern (vnum 0) `shouldBe` Nothing
    it "binds the head and the tail for a cons pattern" $
      matchPattern
        ( ConsPattern
            (NamePattern (Name "head"))
            (NamePattern (Name "tail"))
        )
        (vlistOf [1, 2, 3])
        `shouldBe` Just
          [ (Name "head", vnum 1)
          , (Name "tail", vlistOf [2, 3])
          ]
    it "does not fit a cons pattern to the empty list or a non-list" $ do
      matchPattern
        (ConsPattern WildcardPattern WildcardPattern)
        (VList [])
        `shouldBe` Nothing
      matchPattern
        (ConsPattern WildcardPattern WildcardPattern)
        (vnum 1)
        `shouldBe` Nothing

  describe "event patterns" $ do
    -- The constructor patterns of the activity skeleton
    -- (ADR 0026): an event is a value like any other, and a
    -- tick or click pattern fits it the way a cons pattern
    -- fits a list - by fitting the patterns it carries to the
    -- parts the event carries.
    it "fits a tick pattern to a tick, binding the seconds it carries" $
      matchPattern
        (TickPattern (NamePattern (Name "t")))
        (VEvent (Tick (3 % 2)))
        `shouldBe` Just [(Name "t", VNumber (3 % 2))]
    it "fits the pattern inside a tick pattern to the seconds, exactly" $ do
      matchPattern
        (TickPattern (NumberPattern 2))
        (VEvent (Tick 2))
        `shouldBe` Just []
      matchPattern
        (TickPattern (NumberPattern 2))
        (VEvent (Tick 3))
        `shouldBe` Nothing
    it "does not fit a tick pattern to a click" $
      matchPattern
        (TickPattern (NamePattern (Name "t")))
        (VEvent (Click 1 2))
        `shouldBe` Nothing
    it "fits a click pattern to a click, binding both coordinates" $
      matchPattern
        ( ClickPattern
            (NamePattern (Name "x"))
            (NamePattern (Name "y"))
        )
        (VEvent (Click 3 4))
        `shouldBe` Just [(Name "x", vnum 3), (Name "y", vnum 4)]
    it "fits the patterns inside a click pattern to the coordinates" $ do
      matchPattern
        (ClickPattern (NumberPattern 0) WildcardPattern)
        (VEvent (Click 0 9))
        `shouldBe` Just []
      matchPattern
        (ClickPattern (NumberPattern 0) WildcardPattern)
        (VEvent (Click 1 9))
        `shouldBe` Nothing
    it "does not fit a click pattern to a tick" $
      matchPattern
        (ClickPattern WildcardPattern WildcardPattern)
        (VEvent (Tick 1))
        `shouldBe` Nothing
    it "does not fit an event pattern to a value that is not an event" $ do
      matchPattern
        (TickPattern (NamePattern (Name "t")))
        (vnum 1)
        `shouldBe` Nothing
      matchPattern
        (ClickPattern WildcardPattern WildcardPattern)
        (vlistOf [1, 2])
        `shouldBe` Nothing
