-- | Names of bindings in Stroke programs.
--
-- The functional concept this module demonstrates is the newtype as
-- a refinement: a 'Name' is a 'Text' that the type system keeps
-- apart from every other text. The rest of the core never passes
-- raw text around where a binding name is meant, so a name and a
-- text literal can never be confused by accident - the mistake is
-- a compile error, not a runtime surprise. This is "parse, don't
-- validate" in its smallest form.
module Stroke.Name
  ( Name (..)
  ) where

import Data.Text (Text)

-- | The name of a @let@ binding, a lambda parameter, or a variable
-- reference. Constructed directly; any text is a legal name at this
-- layer (the block editor restricts what a learner can type).
newtype Name = Name {unName :: Text}
  deriving (Eq, Ord, Show)
