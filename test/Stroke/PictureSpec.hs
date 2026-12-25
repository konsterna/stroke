-- | Examples for pictures: the picture expressions of the
-- evaluator, the drawing a picture flattens to ('Stroke.Picture'),
-- and the colors. A picture is a value, and these examples
-- treat it as one: built by expressions, compared by its drawing.
module Stroke.PictureSpec (spec) where

import Stroke.Ast (ArithOp (..), CompareOp (..), Expr (..))
import Stroke.Eval (EvalError (..), eval)
import Stroke.Name (Name (..))
import Stroke.Picture
  ( Color (..)
  , Leaf (..)
  , LeafShape (..)
  , Picture (..)
  , Transform (..)
  , colorHex
  , defaultColor
  , flattenPicture
  , lineStrokeWidth
  , textFontSize
  )
import Stroke.TestHelpers (num)
import Stroke.Value (Value (..), ValueKind (..))
import Test.Hspec (Spec, describe, it, shouldBe)

spec :: Spec
spec = do
  describe "pictures" $ do
    it "evaluates a circle to a picture value" $
      eval (CircleExpr (num 50)) `shouldBe` Right (VPicture (Circle 50))
    it "evaluates a rectangle to a picture value" $
      eval (RectangleExpr (num 80) (num 50))
        `shouldBe` Right (VPicture (Rectangle 80 50))
    it "evaluates the blank block to the empty picture" $
      eval BlankExpr `shouldBe` Right (VPicture EmptyPicture)
    it "evaluates the memo block to Memo's picture" $
      eval MemoExpr `shouldBe` Right (VPicture MemoPicture)
    it "overlays two pictures, the second on top of the first" $
      eval (OverlayExpr (CircleExpr (num 50)) (RectangleExpr (num 80) (num 50)))
        `shouldBe` Right (VPicture (Overlay (Circle 50) (Rectangle 80 50)))
    it "colors a picture" $
      eval (ColorExpr (NamedColorExpr Red) (CircleExpr (num 50)))
        `shouldBe` Right (VPicture (Colored Red (Circle 50)))
    it "evaluates a named color to a color value" $
      eval (NamedColorExpr Teal) `shouldBe` Right (VColor Teal)
    it "evaluates an rgb color to a color value" $
      eval (RgbExpr (num 64) (num 160) (num 200))
        `shouldBe` Right (VColor (Rgb 64 160 200))
    it "keeps an rgb color's numbers exact as written" $
      eval (RgbExpr (num 300) (num 0) (num 0))
        `shouldBe` Right (VColor (Rgb 300 0 0))
    it "computes an rgb color's components" $
      eval (RgbExpr (Arith Add (num 30) (num 34)) (num 160) (num 200))
        `shouldBe` Right (VColor (Rgb 64 160 200))
    it "paints a picture in a mixed color" $
      eval
        ( ColorExpr
            (RgbExpr (num 64) (num 160) (num 200))
            (CircleExpr (num 50))
        )
        `shouldBe` Right (VPicture (Colored (Rgb 64 160 200) (Circle 50)))
    it "a color can be named with a let and used where a color fits" $
      eval
        ( Let
            (Name "brand")
            (RgbExpr (num 64) (num 160) (num 200))
            (ColorExpr (Var (Name "brand")) (CircleExpr (num 50)))
        )
        `shouldBe` Right (VPicture (Colored (Rgb 64 160 200) (Circle 50)))
    it "evaluates a line to a picture value" $
      eval (LineExpr (num 50) (num 50))
        `shouldBe` Right (VPicture (Line 50 50))
    it "evaluates a triangle to a picture value" $
      eval (TriangleExpr (num 60) (num 50))
        `shouldBe` Right (VPicture (Triangle 60 50))
    it "evaluates a text picture to a picture value" $
      eval (TextPictureExpr (TextLit "hello"))
        `shouldBe` Right (VPicture (TextPicture "hello"))
    it "a text picture's words can be named with a let" $
      eval
        ( Let
            (Name "caption")
            (TextLit "roof")
            (TextPictureExpr (Var (Name "caption")))
        )
        `shouldBe` Right (VPicture (TextPicture "roof"))
    it "rejects a line whose end is not a number" $
      eval (LineExpr (TextLit "far") (num 0))
        `shouldBe` Left (TypeMismatch KindNumber KindText)
    it "rejects a triangle whose height is not a number" $
      eval (TriangleExpr (num 60) (TextLit "tall"))
        `shouldBe` Left (TypeMismatch KindNumber KindText)
    it "rejects a text picture whose words are not text" $
      eval (TextPictureExpr (num 3))
        `shouldBe` Left (TypeMismatch KindText KindNumber)
    it "moves a picture by the two numbers it is given" $
      eval (MoveExpr (CircleExpr (num 50)) (num 20) (num 30))
        `shouldBe` Right (VPicture (Translated 20 30 (Circle 50)))
    it "turns a picture by the degrees it is given" $
      eval (RotateExpr (CircleExpr (num 50)) (num 45))
        `shouldBe` Right (VPicture (Rotated 45 (Circle 50)))
    it "scales a picture by the factor it is given" $
      eval (ScaleExpr (CircleExpr (num 50)) (num 2))
        `shouldBe` Right (VPicture (Scaled 2 (Circle 50)))
    it "rejects a circle whose radius is not a number" $
      eval (CircleExpr (TextLit "big"))
        `shouldBe` Left (TypeMismatch KindNumber KindText)
    it "rejects overlaying a number" $
      eval (OverlayExpr (num 1) (CircleExpr (num 50)))
        `shouldBe` Left (TypeMismatch KindPicture KindNumber)
    it "rejects overlaying onto a number" $
      eval (OverlayExpr (CircleExpr (num 50)) (num 1))
        `shouldBe` Left (TypeMismatch KindPicture KindNumber)
    it "rejects coloring a number" $
      eval (ColorExpr (NamedColorExpr Blue) (num 3))
        `shouldBe` Left (TypeMismatch KindPicture KindNumber)
    it "rejects painting with a value that is not a color" $
      eval (ColorExpr (num 3) (CircleExpr (num 50)))
        `shouldBe` Left (TypeMismatch KindColor KindNumber)
    it "rejects an rgb color whose component is not a number" $
      eval (RgbExpr (TextLit "lots") (num 0) (num 0))
        `shouldBe` Left (TypeMismatch KindNumber KindText)
    it "rejects moving a picture by a text" $
      eval (MoveExpr (CircleExpr (num 50)) (TextLit "left") (num 0))
        `shouldBe` Left (TypeMismatch KindNumber KindText)
    it "compares two pictures that draw the same thing as equal" $
      eval
        ( Compare
            EqualTo
            ( OverlayExpr
                (OverlayExpr (CircleExpr (num 1)) (CircleExpr (num 2)))
                (CircleExpr (num 3))
            )
            ( OverlayExpr
                (CircleExpr (num 1))
                (OverlayExpr (CircleExpr (num 2)) (CircleExpr (num 3)))
            )
        )
        `shouldBe` Right (VBool True)
    it "compares two pictures that draw different things as unequal" $
      eval (Compare EqualTo (CircleExpr (num 1)) (CircleExpr (num 2)))
        `shouldBe` Right (VBool False)

  describe "picture drawings (flattening)" $ do
    it "flattens an overlay into its leaves, in drawing order" $
      flattenPicture (Circle 1 <> Rectangle 2 3 <> MemoPicture)
        `shouldBe` [ Leaf (LeafCircle 1) Nothing []
                   , Leaf (LeafRectangle 2 3) Nothing []
                   , Leaf LeafMemo Nothing []
                   ]
    it "flattens the empty picture to no leaves" $
      flattenPicture EmptyPicture `shouldBe` []
    it "an outer color reaches the leaves that have none of their own" $
      flattenPicture (Colored Red (Circle 1 <> Colored Blue (Circle 2)))
        `shouldBe` [ Leaf (LeafCircle 1) (Just Red) []
                   , Leaf (LeafCircle 2) (Just Blue) []
                   ]
    it "a mixed color reaches the leaves like a named one, exact as written" $
      flattenPicture (Colored (Rgb 300 0 0) (Circle 1))
        `shouldBe` [Leaf (LeafCircle 1) (Just (Rgb 300 0 0)) []]
    it "transforms gather on the leaves they wrap, outermost first" $
      flattenPicture (Translated 3 4 (Rotated 90 (Circle 1)))
        `shouldBe` [Leaf (LeafCircle 1) Nothing [MoveBy 3 4, TurnBy 90]]
    it "flattens a line, a triangle, and a text picture to their leaves" $
      flattenPicture (Line 50 50 <> Triangle 60 50 <> TextPicture "hello")
        `shouldBe` [ Leaf (LeafLine 50 50) Nothing []
                   , Leaf (LeafTriangle 60 50) Nothing []
                   , Leaf (LeafText "hello") Nothing []
                   ]
    it "a color reaches a line leaf, to paint its stroke" $
      flattenPicture (Colored Red (Line 10 20))
        `shouldBe` [Leaf (LeafLine 10 20) (Just Red) []]
    it "the line's stroke width and the text size are the documented constants" $ do
      lineStrokeWidth `shouldBe` 3
      textFontSize `shouldBe` 16
    it "a transform around an overlay reaches every leaf inside it" $
      flattenPicture (Scaled 2 (Circle 1 <> Rectangle 2 3))
        `shouldBe` [ Leaf (LeafCircle 1) Nothing [ScaleBy 2]
                   , Leaf (LeafRectangle 2 3) Nothing [ScaleBy 2]
                   ]

  describe "colors" $ do
    it "every named color has a rendering hex" $ do
      colorHex Red `shouldBe` "#E74C3C"
      colorHex Blue `shouldBe` "#3498DB"
      colorHex Teal `shouldBe` "#2AA198"
    it "a mixed color resolves to the hex of its components" $
      colorHex (Rgb 64 160 200) `shouldBe` "#40A0C8"
    it "a mixed color's components are rounded to the nearest whole number" $
      colorHex (Rgb (502 / 5) (503 / 5) 0) `shouldBe` "#646500"
    it "a mixed color's components are clamped to the range a screen can show" $
      colorHex (Rgb 300 (-20) 260) `shouldBe` "#FF00FF"
    it "the default color is Memo's teal" $
      defaultColor `shouldBe` Teal
