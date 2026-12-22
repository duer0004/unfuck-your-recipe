import { describe, expect, test } from "vitest";

import { parseTextRecipe } from "@/lib/recipe/text-recipe";

describe("parseTextRecipe", () => {
  test("reads a caption with bullets and a call to action", () => {
    const recipe =
      parseTextRecipe(`@cook GARLIC NOODLES 😍 comment “recipe” and I’ll dm you!
.
Ingredients
▢ 8 oz. noodles
▢ 2 Tbsp. butter
▢ Salt, to taste
For Garnish:
▢ 1 green onion
.
Method:
1. Boil the noodles.
2. Toss with the butter.
.
#noodles #dinner`);

    expect(recipe).toEqual({
      title: "Garlic noodles",
      ingredients: [
        { items: ["8 oz. noodles", "2 Tbsp. butter", "Salt, to taste"] },
        { heading: "For Garnish", items: ["1 green onion"] },
      ],
      steps: [{ items: ["Boil the noodles.", "Toss with the butter."] }],
    });
  });

  test("reads a caption that arrives as one long line", () => {
    const recipe = parseTextRecipe(
      "Weeknight Tomato Pasta 🍝 Ingredients: -1 lb rigatoni -2 cups tomato sauce -1–2 tbsp olive oil -Salt, to taste . " +
        "1. Heat the olive oil in a large pan over medium heat until it shimmers. 2. Add 2 cups of tomato sauce and simmer for 10 minutes, stirring now and then. " +
        "3. Boil the rigatoni until it is tender, then stir it into the sauce and serve. #pasta",
    );

    expect(recipe?.title).toBe("Weeknight Tomato Pasta");
    expect(recipe?.ingredients).toEqual([
      {
        items: [
          "1 lb rigatoni",
          "2 cups tomato sauce",
          "1–2 tbsp olive oil",
          "Salt, to taste",
        ],
      },
    ]);
    expect(recipe?.steps[0].items).toHaveLength(3);
  });

  test("finds ingredients and steps without any headings", () => {
    const recipe = parseTextRecipe(`Quick Slaw
1 cup shredded cabbage
½ cup mayo
Salt and pepper
In a large bowl, whisk the mayo until it is smooth.
Fold in the cabbage.`);

    expect(recipe?.ingredients[0].items).toHaveLength(3);
    expect(recipe?.steps[0].items).toHaveLength(2);
  });

  test("skips the story and the comments on a pasted page", () => {
    const recipe = parseTextRecipe(`Skip to content
Ingredients
Here is why I love good butter in this one.
Lemon Bars
Jump to Recipe
Ingredients
1x
2x
1 cup flour
2 lemons
½ cup sugar
Directions
Heat the oven to 350°F.
Bake for 20 minutes.
Notes
Keep these in the fridge.
Comments
5 stars from me!`);

    expect(recipe?.ingredients).toEqual([
      { items: ["1 cup flour", "2 lemons", "½ cup sugar"] },
    ]);
    expect(recipe?.steps).toEqual([
      { items: ["Heat the oven to 350°F.", "Bake for 20 minutes."] },
    ]);
  });

  test("does not mistake a long comment section for the recipe", () => {
    const comments = Array.from(
      { length: 30 },
      (_, index) => `Add more garlic, that is what I did ${index} times.`,
    );
    const recipe = parseTextRecipe(
      [
        "Ingredients",
        "2 lemons",
        "1 cup sugar",
        "Steps",
        "Mix it all.",
        "Notes",
        "Ingredients",
        "1 star from me",
        ...comments,
      ].join("\n"),
    );

    expect(recipe?.ingredients[0].items).toEqual(["2 lemons", "1 cup sugar"]);
  });

  test("never uses an ingredient as the title", () => {
    expect(parseTextRecipe("Pie\n1 cup flour\n2 apples")?.title).toBe("Pie");
    expect(parseTextRecipe("1 cup flour\n2 apples")?.title).toBe("Recipe");
  });

  test("returns nothing when there is no recipe", () => {
    expect(parseTextRecipe("Best dinner ever 😍 #foodie")).toBeNull();
    expect(parseTextRecipe("")).toBeNull();
  });
});
