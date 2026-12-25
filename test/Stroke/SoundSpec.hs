-- | Examples for sounds: the sound expressions of the
-- evaluator, and the performance a sound flattens to
-- ('Stroke.Sound'). A sound is a value, and these examples
-- treat it as one: built by expressions, compared by its
-- performance.
module Stroke.SoundSpec (spec) where

import Stroke.Ast (CompareOp (..), Expr (..))
import Stroke.Eval (EvalError (..), eval)
import Stroke.Name (Name (..))
import Stroke.Sound
  ( NoteEvent (..)
  , Performance (..)
  , Sound (..)
  , flattenSound
  , soundLength
  )
import Stroke.TestHelpers (num)
import Stroke.Value (Value (..), ValueKind (..))
import Test.Hspec (Spec, describe, it, shouldBe)

spec :: Spec
spec = do
  describe "sounds" $ do
    it "evaluates a note to a sound value" $
      eval (NoteExpr (num 60) (num 1)) `shouldBe` Right (VSound (Note 60 1))
    it "evaluates a rest to a sound value" $
      eval (RestExpr (num 2)) `shouldBe` Right (VSound (Rest 2))
    it "sequences two sounds, the second after the first" $
      eval (SequenceExpr (NoteExpr (num 60) (num 1)) (NoteExpr (num 62) (num 1)))
        `shouldBe` Right (VSound (Sequence (Note 60 1) (Note 62 1)))
    it "plays two sounds together" $
      eval (TogetherExpr (NoteExpr (num 60) (num 2)) (NoteExpr (num 67) (num 2)))
        `shouldBe` Right (VSound (Together (Note 60 2) (Note 67 2)))
    it "transposes a sound by the semitones it is given" $
      eval (TransposeExpr (NoteExpr (num 60) (num 1)) (num 12))
        `shouldBe` Right (VSound (Transposed 12 (Note 60 1)))
    it "a sound can be named with a let and used where a sound fits" $
      eval
        ( Let
            (Name "tune")
            (NoteExpr (num 60) (num 1))
            (SequenceExpr (Var (Name "tune")) (Var (Name "tune")))
        )
        `shouldBe` Right (VSound (Sequence (Note 60 1) (Note 60 1)))
    it "rejects a note whose pitch is not a number" $
      eval (NoteExpr (TextLit "high") (num 1))
        `shouldBe` Left (TypeMismatch KindNumber KindText)
    it "rejects a note whose length is not a number" $
      eval (NoteExpr (num 60) (TextLit "long"))
        `shouldBe` Left (TypeMismatch KindNumber KindText)
    it "rejects a rest whose length is not a number" $
      eval (RestExpr (TextLit "a while"))
        `shouldBe` Left (TypeMismatch KindNumber KindText)
    it "rejects sequencing a number" $
      eval (SequenceExpr (num 1) (NoteExpr (num 60) (num 1)))
        `shouldBe` Left (TypeMismatch KindSound KindNumber)
    it "rejects playing a number together with a sound" $
      eval (TogetherExpr (NoteExpr (num 60) (num 1)) (num 1))
        `shouldBe` Left (TypeMismatch KindSound KindNumber)
    it "rejects transposing a number" $
      eval (TransposeExpr (num 1) (num 12))
        `shouldBe` Left (TypeMismatch KindSound KindNumber)
    it "rejects transposing by a text" $
      eval (TransposeExpr (NoteExpr (num 60) (num 1)) (TextLit "up"))
        `shouldBe` Left (TypeMismatch KindNumber KindText)
    it "compares a chord with its sides swapped as equal" $
      eval
        ( Compare
            EqualTo
            (TogetherExpr (NoteExpr (num 60) (num 1)) (NoteExpr (num 67) (num 1)))
            (TogetherExpr (NoteExpr (num 67) (num 1)) (NoteExpr (num 60) (num 1)))
        )
        `shouldBe` Right (VBool True)
    it "compares two different melodies as unequal" $
      eval
        ( Compare
            EqualTo
            (SequenceExpr (NoteExpr (num 60) (num 1)) (NoteExpr (num 62) (num 1)))
            (SequenceExpr (NoteExpr (num 62) (num 1)) (NoteExpr (num 60) (num 1)))
        )
        `shouldBe` Right (VBool False)

  describe "sound performances (flattening)" $ do
    it "flattens a note to one event, at the start" $
      flattenSound (Note 60 2)
        `shouldBe` Performance [NoteEvent 0 60 2] 2
    it "flattens a rest to no events, and its length in time" $
      flattenSound (Rest 3) `shouldBe` Performance [] 3
    it "a sequence starts the second sound when the first ends" $
      flattenSound (Sequence (Note 60 1) (Note 62 2))
        `shouldBe` Performance [NoteEvent 0 60 1, NoteEvent 1 62 2] 3
    it "sounds played together start together and last as long as the longer" $
      flattenSound (Together (Note 60 2) (Note 67 1))
        `shouldBe` Performance [NoteEvent 0 60 2, NoteEvent 0 67 1] 2
    it "events that start together are ordered by pitch, so a performance is canonical" $
      flattenSound (Together (Note 67 1) (Note 60 1))
        `shouldBe` Performance [NoteEvent 0 60 1, NoteEvent 0 67 1] 1
    it "a rest moves what follows it later" $
      flattenSound (Sequence (Rest 1) (Note 60 1))
        `shouldBe` Performance [NoteEvent 1 60 1] 2
    it "a transposition shifts every pitch and no start" $
      flattenSound (Transposed 12 (Sequence (Note 60 1) (Note 62 1)))
        `shouldBe` Performance [NoteEvent 0 72 1, NoteEvent 1 74 1] 2
    it "transpositions accumulate on the way down" $
      flattenSound (Transposed 5 (Transposed 7 (Note 60 1)))
        `shouldBe` Performance [NoteEvent 0 72 1] 1
    it "a note with no length sounds nothing and takes no time" $ do
      flattenSound (Note 60 0) `shouldBe` Performance [] 0
      flattenSound (Note 60 (-1)) `shouldBe` Performance [] 0
    it "a rest with a negative length adds no time" $
      flattenSound (Rest (-2)) `shouldBe` Performance [] 0
    it "a sound's length is its performance's length" $ do
      soundLength (Sequence (Note 60 1) (Rest 2)) `shouldBe` 3
      soundLength (Together (Note 60 3) (Note 62 1)) `shouldBe` 3
    it "two sounds with the same performance are equal, however they were built" $ do
      Sequence (Note 60 1) (Rest 0) `shouldBe` Note 60 1
      Together (Note 60 1) (Note 67 1) `shouldBe` Together (Note 67 1) (Note 60 1)
