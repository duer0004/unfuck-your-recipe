import { describe, expect, test } from "vitest";

import { parseHtml, readLines } from "@/lib/recipe/html";
import {
  formatDuration,
  readStructuredRecipe,
} from "@/lib/recipe/structured-data";

const page = (data: unknown) =>
  parseHtml(
    `<script type="application/ld+json">${JSON.stringify(data)}</script>`,
  );

describe("readStructuredRecipe", () => {
  test("finds a recipe inside a graph and cleans its text", () => {
    const recipe = readStructuredRecipe(
      page({
        "@graph": [
          { "@type": "WebPage" },
          {
            "@type": ["Recipe"],
            name: "Mac &amp; cheese",
            recipeYield: ["4", "4 bowls"],
            totalTime: "PT1H15M",
            recipeIngredient: ["1&nbsp;cup <b>milk</b>"],
            recipeInstructions: [
              { "@type": "HowToStep", text: "Warm the milk." },
              "Stir.",
            ],
          },
        ],
      }),
    );

    expect(recipe).toEqual({
      title: "Mac & cheese",
      servings: "4 bowls",
      time: "1 hr 15 min",
      ingredients: [{ items: ["1 cup milk"] }],
      steps: [{ items: ["Warm the milk.", "Stir."] }],
    });
  });

  test("keeps the sections that steps are grouped in", () => {
    const recipe = readStructuredRecipe(
      page({
        "@type": "Recipe",
        name: "Pie",
        recipeIngredient: ["1 crust"],
        recipeInstructions: [
          {
            "@type": "HowToSection",
            name: "Crust",
            itemListElement: [{ "@type": "HowToStep", text: "Roll it." }],
          },
        ],
      }),
    );

    expect(recipe?.steps).toEqual([{ heading: "Crust", items: ["Roll it."] }]);
  });

  test("splits instructions that are one block of markup", () => {
    const recipe = readStructuredRecipe(
      page({
        "@type": "Recipe",
        name: "Toast",
        recipeIngredient: ["1 slice bread"],
        recipeInstructions: "<p>1. Toast it.</p><p>2. Eat it.</p>",
      }),
    );

    expect(recipe?.steps).toEqual([{ items: ["Toast it.", "Eat it."] }]);
  });

  test("reads microdata", () => {
    const recipe = readStructuredRecipe(
      parseHtml(`
      <div itemscope itemtype="https://schema.org/Recipe">
        <h1 itemprop="name">Tea</h1>
        <li itemprop="recipeIngredient">1 tea bag</li>
        <div itemprop="recipeInstructions"><p>Steep.</p><p>Drink.</p></div>
      </div>`),
    );

    expect(recipe?.ingredients).toEqual([{ items: ["1 tea bag"] }]);
    expect(recipe?.steps).toEqual([{ items: ["Steep.", "Drink."] }]);
  });

  test("survives broken data", () => {
    expect(
      readStructuredRecipe(
        parseHtml('<script type="application/ld+json">{oops</script>'),
      ),
    ).toBeNull();
  });
});

test("formatDuration", () => {
  expect(formatDuration("PT90M")).toBe("1 hr 30 min");
  expect(formatDuration("P0DT0H20M")).toBe("20 min");
  expect(formatDuration("PT0M")).toBeUndefined();
  expect(formatDuration("40 minutes")).toBe("40 minutes");
});

test("readLines copes with very deep nesting", () => {
  const depth = 50_000;
  const html = "<div>".repeat(depth) + "Salt" + "</div>".repeat(depth);
  expect(readLines(parseHtml(html))).toBe("Salt");
});
