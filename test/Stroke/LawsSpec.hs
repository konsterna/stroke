-- | The laws of the language, stated as QuickCheck properties:
-- the identities evaluation obeys, and the monoid laws of
-- pictures and sounds. A law is a claim about every program,
-- not one example, so the suite generates the programs and
-- checks. The picture and sound generators live here, with
-- the laws that use them.
module Stroke.LawsSpec (spec) where

-- The identity properties below state the monoid laws in their
-- literal form (mempty <> sound, sound <> mempty) on purpose: a
-- law suite is a readable specification, and rewriting the laws
-- to dodge the linter would hide what they claim. HLint's two
-- monoid-law hints are therefore ignored for this file only.
{- HLINT ignore "Monoid law, left identity" -}
{- HLINT ignore "Monoid law, right identity" -}

import Data.Ratio ((%))
import Stroke.Ast (ArithOp (..), Expr (..))
import Stroke.Eval (eval, evalIn)
import Stroke.Name (Name (..))
import Stroke.Picture (Color (..), Picture (..), flattenPicture)
import qualified Stroke.Picture as Picture
import Stroke.Sound
  ( NoteEvent (..)
  , Performance (..)
  , Sound (..)
  , Waveform (..)
  , flattenSound
  , soundLength
  )
import qualified Stroke.Sound as Sound
import Stroke.TestHelpers
  ( addFn
  , doubleFn
  , genRational
  , identityFn
  , listOf
  , num
  , prop
  , vlistOf
  , vnum
  )
import Stroke.Value (Value (..), emptyEnv, extendEnv)
import Test.Hspec (Spec, describe)
import Test.QuickCheck (forAll, (==>))
import qualified Test.QuickCheck as QC

-- | A small exact rational for picture geometry: whole and half
-- units in a modest range, so generated pictures stay readable
-- when a property fails.
genSmallRational :: QC.Gen Rational
genSmallRational = QC.elements [fromInteger n / 2 | n <- [-6 .. 10]]

genColor :: QC.Gen Color
genColor =
  QC.oneof
    [ QC.elements
        [Red, Orange, Yellow, Green, Blue, Purple, Pink, Brown, Black, White, Teal]
    , Rgb <$> genSmallRational <*> genSmallRational <*> genSmallRational
    ]

-- | One drawn thing, with no composition around it. The
-- triangle shape is qualified at its one use: this module
-- also reads 'Stroke.Sound.Triangle', the waveform, and the
-- bare name here is the waveform's - a sound's timbre is
-- named far oftener below than a picture's triangle is.
genLeafPicture :: QC.Gen Picture
genLeafPicture =
  QC.oneof
    [ pure EmptyPicture
    , Circle <$> genSmallRational
    , Rectangle <$> genSmallRational <*> genSmallRational
    , Line <$> genSmallRational <*> genSmallRational
    , Picture.Triangle <$> genSmallRational <*> genSmallRational
    , TextPicture <$> QC.elements ["", "hi", "hello"]
    , pure MemoPicture
    ]

-- | Pictures of bounded depth: leaves, overlays of smaller
-- pictures, and one wrapper (a color or a transform) around a
-- smaller picture.
genPicture :: QC.Gen Picture
genPicture = QC.sized go
  where
    go size
      | size <= 1 = genLeafPicture
      | otherwise =
          let smaller = go (size `div` 2)
           in QC.oneof
                [ genLeafPicture
                , Overlay <$> smaller <*> smaller
                , Colored <$> genColor <*> smaller
                , Translated <$> genSmallRational <*> genSmallRational <*> smaller
                , Rotated <$> genSmallRational <*> smaller
                , Scaled <$> genSmallRational <*> smaller
                ]

-- | A pitch for a generated sound: a MIDI note number in and
-- around the treble staff, kept whole - generated sounds are
-- melodies a learner could hum, not microtonal studies.
genPitch :: QC.Gen Rational
genPitch = QC.elements (map fromInteger [36, 48, 55, 59, 60, 62, 64, 65, 67, 69, 71, 72])

-- | A length in beats for a generated sound: nothing and less
-- than nothing included, so the laws are stated over the
-- sounds that sound nothing too, not only the well-behaved
-- ones.
genBeats :: QC.Gen Rational
genBeats = QC.elements [-1, 0, 1 % 2, 1, 2, 3]

-- | A transposition for a generated sound: whole octaves and
-- the intervals between them, in both directions, and none.
genSemitones :: QC.Gen Rational
genSemitones = QC.elements (map fromInteger [-12, -5, 0, 7, 12])

-- | A waveform for a generated sound: the three timbres a
-- wave can give a sound, so the laws below are stated over
-- waved sounds too, not only unwaved ones. The triangle is
-- qualified: 'Stroke.Picture.Triangle' is a shape, and this
-- module imports both families.
genWaveform :: QC.Gen Waveform
genWaveform = QC.elements [Sine, Sound.Triangle, Square]

-- | One sounding thing, with no composition around it: a note
-- or a rest.
genLeafSound :: QC.Gen Sound
genLeafSound =
  QC.oneof
    [ Note <$> genPitch <*> genBeats
    , Rest <$> genBeats
    ]

-- | Sounds of bounded depth: leaves, the two compositions of
-- smaller sounds, a transposition around a smaller sound,
-- and a wave around a smaller sound.
genSound :: QC.Gen Sound
genSound = QC.sized go
  where
    go size
      | size <= 1 = genLeafSound
      | otherwise =
          let smaller = go (size `div` 2)
           in QC.oneof
                [ genLeafSound
                , Sequence <$> smaller <*> smaller
                , Together <$> smaller <*> smaller
                , Transposed <$> genSemitones <*> smaller
                , Waveformed <$> genWaveform <*> smaller
                ]

-- | An event moved later by the given number of beats: the
-- shift a sequence applies to its second sound's performance.
-- The event's waveform rides along untouched: a shift moves
-- an event in time, and time is all it moves.
shiftEvent :: Rational -> NoteEvent -> NoteEvent
shiftEvent delay (NoteEvent start pitch beats waveform) =
  NoteEvent (start + delay) pitch beats waveform

spec :: Spec
spec = do
  describe "laws (QuickCheck)" $ do
    prop "addition of numbers commutes" $
      forAll genRational $ \a ->
        forAll genRational $ \b ->
          eval (Arith Add (NumberLit a) (NumberLit b))
            == eval (Arith Add (NumberLit b) (NumberLit a))
    prop "let x = v in x is v" $
      forAll genRational $ \r ->
        eval (Let (Name "x") (NumberLit r) (Var (Name "x")))
          == Right (VNumber r)
    prop "map with the identity function changes nothing" $
      \(xs :: [Integer]) ->
        eval (MapExpr identityFn (listOf xs)) == Right (vlistOf xs)
    prop "filter with a constantly true predicate changes nothing" $
      \(xs :: [Integer]) ->
        eval (FilterExpr (Lambda (Name "x") (BoolLit True)) (listOf xs))
          == Right (vlistOf xs)
    prop "filter with a constantly false predicate empties the list" $
      \(xs :: [Integer]) ->
        eval (FilterExpr (Lambda (Name "x") (BoolLit False)) (listOf xs))
          == Right (VList [])
    prop "folding with addition sums the list" $
      \(xs :: [Integer]) ->
        eval (FoldExpr addFn (num 0) (listOf xs))
          == Right (vnum (sum xs))
    prop "an unused extra binding never changes a result" $
      \(xs :: [Integer]) ->
        let expr = MapExpr doubleFn (listOf xs)
            env = extendEnv (Name "unused") (vnum 99) emptyEnv
         in evalIn env expr == eval expr
    prop "evaluation is deterministic" $
      \(xs :: [Integer]) ->
        let expr = FoldExpr addFn (num 1) (listOf xs)
         in eval expr == eval expr
    prop "the empty picture is a left identity for overlay" $
      forAll genPicture $ \picture ->
        EmptyPicture <> picture == picture
    prop "the empty picture is a right identity for overlay" $
      forAll genPicture $ \picture ->
        picture <> EmptyPicture == picture
    prop "overlay is associative" $
      forAll genPicture $ \a ->
        forAll genPicture $ \b ->
          forAll genPicture $ \c ->
            (a <> b) <> c == a <> (b <> c)
    prop "flattening an overlay appends the drawings, in order" $
      forAll genPicture $ \a ->
        forAll genPicture $ \b ->
          flattenPicture (a <> b) == flattenPicture a ++ flattenPicture b
    prop "the zero-length rest is a left identity for sequence" $
      forAll genSound $ \sound ->
        Sequence (Rest 0) sound == sound
    prop "the zero-length rest is a right identity for sequence" $
      forAll genSound $ \sound ->
        Sequence sound (Rest 0) == sound
    prop "sequence is associative" $
      forAll genSound $ \a ->
        forAll genSound $ \b ->
          forAll genSound $ \c ->
            Sequence (Sequence a b) c == Sequence a (Sequence b c)
    prop "the zero-length rest is a left identity for playing together" $
      forAll genSound $ \sound ->
        Together (Rest 0) sound == sound
    prop "the zero-length rest is a right identity for playing together" $
      forAll genSound $ \sound ->
        Together sound (Rest 0) == sound
    prop "playing together is commutative" $
      forAll genSound $ \a ->
        forAll genSound $ \b ->
          Together a b == Together b a
    prop "playing together is associative" $
      forAll genSound $ \a ->
        forAll genSound $ \b ->
          forAll genSound $ \c ->
            Together (Together a b) c == Together a (Together b c)
    prop "silence is a left identity for parallel composition" $
      forAll genSound $ \sound ->
        mempty <> sound == sound
    prop "silence is a right identity for parallel composition" $
      forAll genSound $ \sound ->
        sound <> mempty == sound
    prop "parallel composition is associative" $
      forAll genSound $ \a ->
        forAll genSound $ \b ->
          forAll genSound $ \c ->
            (a <> b) <> c == a <> (b <> c)
    prop "transposing by nothing changes nothing" $
      forAll genSound $ \sound ->
        Transposed 0 sound == sound
    prop "transpositions add up" $
      forAll genSemitones $ \a ->
        forAll genSemitones $ \b ->
          forAll genSound $ \sound ->
            Transposed a (Transposed b sound) == Transposed (a + b) sound
    prop "a sequence lasts the sum of its parts" $
      forAll genSound $ \a ->
        forAll genSound $ \b ->
          soundLength (Sequence a b) == soundLength a + soundLength b
    prop "sounds played together last as long as the longer of them" $
      forAll genSound $ \a ->
        forAll genSound $ \b ->
          soundLength (Together a b) == max (soundLength a) (soundLength b)
    prop "a sequence's events are its first sound's, then its second's shifted" $
      forAll genSound $ \a ->
        forAll genSound $ \b ->
          performanceEvents (flattenSound (Sequence a b))
            == performanceEvents (flattenSound a)
              ++ map
                (shiftEvent (soundLength a))
                (performanceEvents (flattenSound b))
    prop "a wave sets every event's waveform, and nothing else about them" $
      forAll genWaveform $ \waveform ->
        forAll genSound $ \sound ->
          let waved = performanceEvents (flattenSound (Waveformed waveform sound))
              plain = performanceEvents (flattenSound sound)
           in map eventWaveform waved == replicate (length plain) waveform
                && map (\e -> (eventStart e, eventPitch e, eventLength e)) waved
                  == map (\e -> (eventStart e, eventPitch e, eventLength e)) plain
    prop "an outer wave wins over an inner wave" $
      forAll genWaveform $ \outer ->
        forAll genWaveform $ \inner ->
          forAll genSound $ \sound ->
            flattenSound (Waveformed outer (Waveformed inner sound))
              == flattenSound (Waveformed outer sound)
    prop "division by a non-zero rational is exact" $
      forAll genRational $ \a ->
        forAll genRational $ \b ->
          b /= 0 ==>
            eval (Arith Divide (NumberLit a) (NumberLit b))
              == Right (VNumber (a / b))
