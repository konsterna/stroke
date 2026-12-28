-- | Examples for running a whole activity, 'Stroke.Program':
-- the skeleton of docs/SPEC.md - an @init@, an @update@ that
-- receives events, a @view@ that draws the model - stepped
-- purely, one event at a time, with no browser anywhere in
-- sight. A run is a fold over an event list, and these
-- examples state that fold on a small counter activity whose
-- whole behaviour can be checked by hand.
module Stroke.ProgramSpec (spec) where

import Data.Ratio ((%))
import Stroke.Ast (ArithOp (..), Expr (..), Pattern (..))
import Stroke.Eval (EvalError (..))
import Stroke.Event (Event (..), tickAtStep)
import Stroke.Name (Name (..))
import Stroke.Picture (Picture (..))
import Stroke.Program
  ( Program (..)
  , runProgram
  , startProgram
  , stepProgram
  )
import Stroke.TestHelpers (num, vnum)
import Stroke.Value (Value (..), ValueKind (..))
import Test.Hspec (Spec, describe, it, shouldBe)

-- | The counter activity of the examples: the model is a
-- number, a tick adds one to it, a click adds the click's two
-- coordinates to it, anything else leaves it alone, and the
-- view draws it as the radius of a circle.
counter :: Program
counter =
  Program
    { programInit = num 10
    , programUpdate =
        Lambda
          (Name "event")
          ( Lambda
              (Name "model")
              ( MatchExpr
                  (Var (Name "event"))
                  [ ( TickPattern (NamePattern (Name "t"))
                    , Arith Add (Var (Name "model")) (num 1)
                    )
                  , ( ClickPattern
                        (NamePattern (Name "x"))
                        (NamePattern (Name "y"))
                    , Arith
                        Add
                        (Arith Add (Var (Name "model")) (Var (Name "x")))
                        (Var (Name "y"))
                    )
                  , (WildcardPattern, Var (Name "model"))
                  ]
              )
          )
    , programView = Lambda (Name "model") (CircleExpr (Var (Name "model")))
    }

-- | An activity whose model is the clock itself: a tick
-- replaces the model with the seconds the tick carries, so a
-- run's model states exactly what the tick payload is.
clock :: Program
clock =
  Program
    { programInit = num 0
    , programUpdate =
        Lambda
          (Name "event")
          ( Lambda
              (Name "model")
              ( MatchExpr
                  (Var (Name "event"))
                  [ (TickPattern (NamePattern (Name "t")), Var (Name "t"))
                  , (WildcardPattern, Var (Name "model"))
                  ]
              )
          )
    , programView = Lambda (Name "model") (CircleExpr (Var (Name "model")))
    }

spec :: Spec
spec = do
  describe "the activity clock" $ do
    it "ticks thirty times a second, in exact seconds" $ do
      tickAtStep 0 `shouldBe` Tick 0
      tickAtStep 1 `shouldBe` Tick (1 % 30)
      tickAtStep 30 `shouldBe` Tick 1
      tickAtStep 45 `shouldBe` Tick (3 % 2)

  describe "starting an activity" $ do
    it "evaluates init and draws the first view of it" $
      startProgram counter `shouldBe` Right (vnum 10, Circle 10)
    it "reports a refusal in init as data" $
      startProgram
        counter {programInit = Arith Divide (num 1) (num 0)}
        `shouldBe` Left DivisionByZero
    it "refuses a view that is not a function" $
      startProgram counter {programView = num 5}
        `shouldBe` Left (TypeMismatch KindFunction KindNumber)
    it "refuses a view whose answer is not a picture" $
      startProgram
        counter {programView = Lambda (Name "model") (Var (Name "model"))}
        `shouldBe` Left (TypeMismatch KindPicture KindNumber)

  describe "stepping an activity" $ do
    it "delivers a tick to update and draws the new model" $
      stepProgram counter (tickAtStep 1) (vnum 10)
        `shouldBe` Right (vnum 11, Circle 11)
    it "delivers a click with its coordinates to update" $
      stepProgram counter (Click 3 4) (vnum 10)
        `shouldBe` Right (vnum 17, Circle 17)
    it "refuses an update that is not a function" $
      stepProgram counter {programUpdate = num 5} (Tick 0) (vnum 10)
        `shouldBe` Left (TypeMismatch KindFunction KindNumber)
    it "refuses an update whose answer to an event is not a function" $
      stepProgram
        counter {programUpdate = Lambda (Name "event") (num 5)}
        (Tick 0)
        (vnum 10)
        `shouldBe` Left (TypeMismatch KindFunction KindNumber)
    it "carries a match's refusal out of update, by name" $
      stepProgram
        counter
          { programUpdate =
              Lambda
                (Name "event")
                ( Lambda
                    (Name "model")
                    ( MatchExpr
                        (Var (Name "event"))
                        [ ( TickPattern (NamePattern (Name "t"))
                          , Var (Name "model")
                          )
                        ]
                    )
                )
          }
        (Click 1 2)
        (vnum 10)
        `shouldBe` Left NoMatchingCase
    it "reports a refusal the view meets only after a step" $
      stepProgram
        counter
          { programInit = num 1
          , programUpdate =
              Lambda
                (Name "event")
                ( Lambda
                    (Name "model")
                    (Arith Subtract (Var (Name "model")) (num 1))
                )
          , programView =
              Lambda
                (Name "model")
                ( CircleExpr
                    (Arith Divide (num 10) (Var (Name "model")))
                )
          }
        (Tick 0)
        (vnum 1)
        `shouldBe` Left DivisionByZero

  describe "running an activity over an event list" $ do
    it "folds the events from the initial model, in order" $
      runProgram counter [tickAtStep 1, tickAtStep 2, Click 3 4]
        `shouldBe` Right (vnum 19, Circle 19)
    it "runs an empty event list to the starting state" $
      runProgram counter [] `shouldBe` Right (vnum 10, Circle 10)
    it "hands update the tick's seconds, exactly" $
      runProgram clock [tickAtStep 45]
        `shouldBe` Right (VNumber (3 % 2), Circle (3 % 2))
    it "stops the fold at the first refusal" $
      runProgram
        counter
          { programUpdate =
              Lambda
                (Name "event")
                ( Lambda
                    (Name "model")
                    ( MatchExpr
                        (Var (Name "event"))
                        [ ( TickPattern (NamePattern (Name "t"))
                          , Var (Name "model")
                          )
                        ]
                    )
                )
          }
        [tickAtStep 1, Click 1 2, tickAtStep 3]
        `shouldBe` Left NoMatchingCase
