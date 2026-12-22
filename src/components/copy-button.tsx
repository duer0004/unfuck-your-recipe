"use client";

import { useState } from "react";

import type { Recipe, RecipeSection, RecipeSource } from "@/lib/recipe/types";

type CopyButtonProps = {
  recipe: Recipe;
  source?: RecipeSource;
};

function toText({ recipe, source }: CopyButtonProps): string {
  const list = (
    sections: RecipeSection[],
    format: (item: string, index: number) => string,
  ) =>
    sections
      .map(({ heading, items }) =>
        [heading, ...items.map(format)].filter(Boolean).join("\n"),
      )
      .join("\n\n");

  return [
    recipe.title,
    recipe.ingredients.length > 0 &&
      `Ingredients\n${list(recipe.ingredients, (item) => `- ${item}`)}`,
    recipe.steps.length > 0 &&
      `Steps\n${list(recipe.steps, (item, index) => `${index + 1}. ${item}`)}`,
    source?.url,
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function CopyButton(props: CopyButtonProps) {
  const [message, setMessage] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(toText(props));
      setMessage("Copied");
    } catch {
      setMessage("Your browser blocked copying");
    }
  }

  return (
    <>
      <button type="button" className="button" onClick={copy}>
        Copy recipe
      </button>
      <span role="status">{message}</span>
    </>
  );
}
