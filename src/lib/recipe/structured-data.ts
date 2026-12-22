import {
  cleanText,
  findAll,
  findFirst,
  parseHtml,
  readAttribute,
  readLines,
  readRawText,
  type Root,
} from "./html";
import type { Recipe, RecipeSection } from "./types";

/**
 * Reads the schema.org recipe that most recipe sites publish for search
 * engines. It holds the recipe without the ads and stories around it.
 */

type JsonObject = Record<string, unknown>;

const JETPACK_STEPS = ".jetpack-recipe-directions, .e-instructions";

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toArray(value: unknown): unknown[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function hasType(node: JsonObject, type: string) {
  return toArray(node["@type"]).some(
    (name) => String(name).split("/").pop() === type,
  );
}

function findRecipes(node: unknown): JsonObject[] {
  if (Array.isArray(node)) return node.flatMap(findRecipes);
  if (!isObject(node)) return [];
  if (hasType(node, "Recipe")) return [node];
  return Object.values(node).flatMap(findRecipes);
}

function parseJson(source: string): unknown {
  try {
    return JSON.parse(source);
  } catch {
    // Raw line breaks inside strings are the most common mistake.
    try {
      return JSON.parse(source.replace(/[\u0000-\u001f]+/g, " "));
    } catch {
      return null;
    }
  }
}

/** "PT1H30M" becomes "1 hr 30 min". Other text is kept as it is. */
export function formatDuration(value: unknown): string | undefined {
  const text = cleanText(value);
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:[\d.]+S)?)?$/i.exec(
    text,
  );
  if (!match) return text || undefined;

  const [days, hours, minutes] = match
    .slice(1)
    .map((part) => Number(part ?? 0));
  const total = (days * 24 + hours) * 60 + minutes;
  const parts = [
    total >= 60 && `${Math.floor(total / 60)} hr`,
    total % 60 > 0 && `${total % 60} min`,
  ].filter(Boolean);

  return parts.join(" ") || undefined;
}

function formatServings(value: unknown): string | undefined {
  // Sites often list both "6" and "6 servings". The longer one says more.
  const text = toArray(value)
    .map((entry) => cleanText(entry).replace(/^(?:servings?|yields?):\s*/i, ""))
    .sort((a, b) => b.length - a.length)[0];

  if (!text) return undefined;
  const amount = text.replace(/(\d)\s*-\s*(\d)/g, "$1–$2");
  if (!/^\d+(?:–\d+)?$/.test(amount)) return amount;
  return amount === "1" ? "1 serving" : `${amount} servings`;
}

function textToSteps(value: string): string[] {
  return readLines(parseHtml(value.replace(/\n/g, "<br>")))
    .split("\n")
    .map((line) => cleanText(line).replace(/^(?:step\s*)?\d{1,2}[.):]\s+/i, ""))
    .filter(Boolean);
}

function readSteps(value: unknown): RecipeSection[] {
  const sections: RecipeSection[] = [];
  let loose: RecipeSection | undefined;

  const addLoose = (steps: string[]) => {
    if (steps.length === 0) return;
    if (!loose) {
      loose = { items: [] };
      sections.push(loose);
    }
    loose.items.push(...steps);
  };

  for (const entry of toArray(value)) {
    if (typeof entry === "string") {
      addLoose(textToSteps(entry));
      continue;
    }
    if (!isObject(entry)) continue;

    const children = entry.itemListElement;
    const ownText = cleanText(entry.text) || cleanText(entry.description);

    if (children && (hasType(entry, "HowToSection") || !ownText)) {
      const items = readSteps(children).flatMap((section) => section.items);
      const heading = cleanText(entry.name) || undefined;

      if (hasType(entry, "HowToSection") && items.length > 0) {
        sections.push({ heading, items });
        loose = undefined;
      } else {
        addLoose(items);
      }
    } else {
      addLoose([ownText || cleanText(entry.name)].filter(Boolean));
    }
  }

  return sections;
}

function toRecipe(node: JsonObject): Recipe | null {
  const ingredients = toArray(node.recipeIngredient ?? node.ingredients)
    .map(cleanText)
    .filter(Boolean);
  const steps = readSteps(node.recipeInstructions);

  if (ingredients.length === 0 && steps.length === 0) return null;

  return {
    title: cleanText(node.name) || cleanText(node.headline) || "Recipe",
    servings: formatServings(node.recipeYield ?? node.yield),
    time: formatDuration(node.totalTime),
    ingredients: ingredients.length > 0 ? [{ items: ingredients }] : [],
    steps,
  };
}

function readJsonLd(root: Root): JsonObject[] {
  return findAll(root, 'script[type="application/ld+json"]').flatMap((script) =>
    findRecipes(parseJson(readRawText(script))),
  );
}

function readMicrodata(root: Root): JsonObject[] {
  return findAll(root, '[itemtype*="schema.org/Recipe"]').map((recipe) => {
    const values = (property: string) =>
      findAll(recipe, `[itemprop="${property}"]`).map(
        (element) => readAttribute(element, "content") ?? readLines(element),
      );
    const duration = findFirst(recipe, '[itemprop="totalTime"]');
    const ingredients = values("recipeIngredient");
    const steps = values("recipeInstructions");
    // Jetpack, which many WordPress blogs use, only marks steps by class.
    const jetpackSteps = findFirst(recipe, JETPACK_STEPS);

    return {
      "@type": "Recipe",
      name: values("name")[0],
      recipeYield: values("recipeYield"),
      totalTime:
        readAttribute(duration, "content") ??
        readAttribute(duration, "datetime"),
      recipeIngredient:
        ingredients.length > 0 ? ingredients : values("ingredients"),
      recipeInstructions:
        steps.length === 0 && jetpackSteps ? readLines(jetpackSteps) : steps,
    };
  });
}

function countItems(recipe: Recipe) {
  return [...recipe.ingredients, ...recipe.steps].reduce(
    (total, section) => total + section.items.length,
    0,
  );
}

export function readStructuredRecipe(root: Root): Recipe | null {
  const recipes = [...readJsonLd(root), ...readMicrodata(root)]
    .map(toRecipe)
    .filter((recipe) => recipe !== null)
    .sort((a, b) => countItems(b) - countItems(a));

  return (
    recipes.find(
      (recipe) => recipe.ingredients.length && recipe.steps.length,
    ) ??
    recipes[0] ??
    null
  );
}
