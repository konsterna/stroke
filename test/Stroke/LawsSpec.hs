-- | The laws of the language, stated as QuickCheck properties:
-- the identities evaluation obeys, and the monoid laws of
-- pictures. A law is a claim about every program, not one
-- example, so the suite generates the programs and checks. The
-- picture generators live here, with the laws that use them.
module Stroke.LawsSpec (spec) where

import Stroke.Ast (ArithOp (..), Expr (..))
import Stroke.Eval (eval, evalIn)
import Stroke.Name (Name (..))
import Stroke.Picture (Color (..), Picture (..), flattenPicture)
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

-- | One drawn thing, with no composition around it.
genLeafPicture :: QC.Gen Picture
genLeafPicture =
  QC.oneof
    [ pure EmptyPicture
    , Circle <$> genSmallRational
    , Rectangle <$> genSmallRational <*> genSmallRational
    , Line <$> genSmallRational <*> genSmallRational
    , Triangle <$> genSmallRational <*> genSmallRational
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
    prop "division by a non-zero rational is exact" $
      forAll genRational $ \a ->
        forAll genRational $ \b ->
          b /= 0 ==>
            eval (Arith Divide (NumberLit a) (NumberLit b))
              == Right (VNumber (a / b))
