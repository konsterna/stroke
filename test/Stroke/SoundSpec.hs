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
  , Waveform (..)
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
    it "gives a sound a waveform" $
      eval (WaveExpr Square (NoteExpr (num 60) (num 1)))
        `shouldBe` Right (VSound (Waveformed Square (Note 60 1)))
    it "rejects waving a number" $
      eval (WaveExpr Sine (num 1))
        `shouldBe` Left (TypeMismatch KindSound KindNumber)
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
    it "compares the same notes in two waveforms as unequal" $
      eval
        ( Compare
            EqualTo
            (WaveExpr Square (NoteExpr (num 60) (num 1)))
            (NoteExpr (num 60) (num 1))
        )
        `shouldBe` Right (VBool False)

  describe "sound performances (flattening)" $ do
    it "flattens a note to one event, at the start" $
      flattenSound (Note 60 2)
        `shouldBe` Performance [NoteEvent 0 60 2 Triangle] 2
    it "flattens a rest to no events, and its length in time" $
      flattenSound (Rest 3) `shouldBe` Performance [] 3
    it "a sequence starts the second sound when the first ends" $
      flattenSound (Sequence (Note 60 1) (Note 62 2))
        `shouldBe` Performance [NoteEvent 0 60 1 Triangle, NoteEvent 1 62 2 Triangle] 3
    it "sounds played together start together and last as long as the longer" $
      flattenSound (Together (Note 60 2) (Note 67 1))
        `shouldBe` Performance [NoteEvent 0 60 2 Triangle, NoteEvent 0 67 1 Triangle] 2
    it "events that start together are ordered by pitch, so a performance is canonical" $
      flattenSound (Together (Note 67 1) (Note 60 1))
        `shouldBe` Performance [NoteEvent 0 60 1 Triangle, NoteEvent 0 67 1 Triangle] 1
    it "a rest moves what follows it later" $
      flattenSound (Sequence (Rest 1) (Note 60 1))
        `shouldBe` Performance [NoteEvent 1 60 1 Triangle] 2
    it "a transposition shifts every pitch and no start" $
      flattenSound (Transposed 12 (Sequence (Note 60 1) (Note 62 1)))
        `shouldBe` Performance [NoteEvent 0 72 1 Triangle, NoteEvent 1 74 1 Triangle] 2
    it "transpositions accumulate on the way down" $
      flattenSound (Transposed 5 (Transposed 7 (Note 60 1)))
        `shouldBe` Performance [NoteEvent 0 72 1 Triangle] 1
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

  describe "sound waveforms (timbre as part of the performance)" $ do
    it "an unwaved note sounds in the triangle waveform" $
      flattenSound (Note 60 1)
        `shouldBe` Performance [NoteEvent 0 60 1 Triangle] 1
    it "a wave sets every event of a sequence" $
      flattenSound (Waveformed Square (Sequence (Note 60 1) (Note 62 1)))
        `shouldBe` Performance
          [NoteEvent 0 60 1 Square, NoteEvent 1 62 1 Square]
          2
    it "a wave sets every event of a chord" $
      flattenSound (Waveformed Sine (Together (Note 60 2) (Note 67 2)))
        `shouldBe` Performance
          [NoteEvent 0 60 2 Sine, NoteEvent 0 67 2 Sine]
          2
    it "a wave reaches the notes under a transposition" $
      flattenSound (Waveformed Square (Transposed 12 (Note 60 1)))
        `shouldBe` Performance [NoteEvent 0 72 1 Square] 1
    it "a transposition does not disturb a sound's waveforms" $
      flattenSound (Transposed 12 (Waveformed Square (Note 60 1)))
        `shouldBe` Performance [NoteEvent 0 72 1 Square] 1
    it "nested waves: the outer wave wins for its whole subtree" $
      flattenSound (Waveformed Sine (Waveformed Square (Note 60 1)))
        `shouldBe` Performance [NoteEvent 0 60 1 Sine] 1
    it "an inner wave still governs the part the outer wave does not cover" $
      flattenSound
        ( Sequence
            (Waveformed Square (Note 60 1))
            (Waveformed Sine (Note 62 1))
        )
        `shouldBe` Performance
          [NoteEvent 0 60 1 Square, NoteEvent 1 62 1 Sine]
          2
    it "two performances differing only in waveform are different performances" $
      flattenSound (Waveformed Square (Note 60 1))
        `shouldBe` Performance [NoteEvent 0 60 1 Square] 1
    it "a chord of one note in two waveforms is the same chord either way round" $
      flattenSound
        (Together (Waveformed Square (Note 60 1)) (Waveformed Sine (Note 60 1)))
        `shouldBe` flattenSound
          (Together (Waveformed Sine (Note 60 1)) (Waveformed Square (Note 60 1)))
