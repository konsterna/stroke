-- | Shared building blocks for the stroke-core test suite: the
-- 'prop' runner that states a QuickCheck property as an hspec
-- example, and the small expression and value constructors the
-- examples in every spec module are written in, so an example
-- reads the same in whichever file it lives.
module Stroke.TestHelpers
  ( prop
  , num
  , vnum
  , listOf
  , vlistOf
  , identityFn
  , doubleFn
  , addFn
  , genRational
  ) where

import Data.Ratio ((%))
import Stroke.Ast (ArithOp (..), Expr (..))
import Stroke.Name (Name (..))
import Stroke.Value (Value (..))
import Test.Hspec (Spec, it, shouldBe)
import Test.QuickCheck (getPositive)
import qualified Test.QuickCheck as QC

-- | Run a QuickCheck property as an hspec example. (Written out by
-- hand so the suite needs no glue package: QuickCheck reports, and
-- a failed property is a failed example.)
prop :: QC.Testable prop => String -> prop -> Spec
prop name property =
  it name $ do
    result <-
      QC.quickCheckWithResult QC.stdArgs {QC.chatty = False} property
    QC.isSuccess result `shouldBe` True


num :: Integer -> Expr
num n = NumberLit (fromInteger n)

vnum :: Integer -> Value
vnum n = VNumber (fromInteger n)

listOf :: [Integer] -> Expr
listOf = ListLit . map num

vlistOf :: [Integer] -> Value
vlistOf = VList . map vnum

identityFn :: Expr
identityFn = Lambda (Name "x") (Var (Name "x"))

doubleFn :: Expr
doubleFn = Lambda (Name "x") (Arith Multiply (Var (Name "x")) (num 2))

addFn :: Expr
addFn =
  Lambda
    (Name "acc")
    (Lambda (Name "x") (Arith Add (Var (Name "acc")) (Var (Name "x"))))

genRational :: QC.Gen Rational
genRational = do
  n <- QC.arbitrary
  d <- getPositive <$> QC.arbitrary
  pure (n % d)
