/** A list with an optional heading, such as "For the sauce". */
export type RecipeSection = {
  heading?: string;
  items: string[];
};

export type Recipe = {
  title: string;
  servings?: string;
  time?: string;
  ingredients: RecipeSection[];
  steps: RecipeSection[];
};

export type RecipeSource = {
  url: string;
  name: string;
};

export type RecipeResult =
  | {
      ok: true;
      recipe: Recipe;
      /** Missing when the person pasted the recipe text themselves. */
      source?: RecipeSource;
      /** Something the reader should know, such as a missing half. */
      notice?: string;
    }
  | {
      ok: false;
      message: string;
      /** A place the recipe might be, when we could not read it. */
      link?: RecipeSource;
    };
