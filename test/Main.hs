-- | Tests for the pure core of stroke-core.
--
-- Written before the implementation (strict TDD): the first run of
-- this suite against the not-yet-written 'Stroke.Eval' module is
-- the verified RED. The QuickCheck properties state the laws the
-- language itself teaches: evaluation is deterministic, an unused
-- binding never changes a result (referential transparency), and
-- map / filter / fold obey their identities.
--
-- The examples live in one module per area of the core, mirroring
-- the source: 'Stroke.EvalSpec' for the evaluator,
-- 'Stroke.PictureSpec' for pictures, 'Stroke.SoundSpec' for
-- sounds, 'Stroke.BlocklySpec' for the workspace parser,
-- 'Stroke.ProjectSpec' for the project file format,
-- 'Stroke.ProgramSpec' for running whole activities,
-- 'Stroke.TagSpec' for the tags blocks carry, and
-- 'Stroke.LawsSpec' for the laws. This module only runs them,
-- in that order.
module Main (main) where

import Stroke.BlocklySpec as BlocklySpec
import Stroke.EvalSpec as EvalSpec
import Stroke.LawsSpec as LawsSpec
import Stroke.PictureSpec as PictureSpec
import Stroke.ProgramSpec as ProgramSpec
import Stroke.ProjectSpec as ProjectSpec
import Stroke.SoundSpec as SoundSpec
import Stroke.TagSpec as TagSpec
import Test.Hspec (hspec)

main :: IO ()
main =
  hspec $ do
    EvalSpec.spec
    PictureSpec.spec
    SoundSpec.spec
    BlocklySpec.spec
    ProjectSpec.spec
    ProgramSpec.spec
    TagSpec.spec
    LawsSpec.spec
