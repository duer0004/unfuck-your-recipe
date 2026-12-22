import "server-only";

import { parseHtml, readLines, readPageHeading, type Root } from "./html";
import { fetchPage, PageError } from "./safe-fetch";
import { findPlatform, findRecipeLinks } from "./social";
import { readStructuredRecipe } from "./structured-data";
import { parseTextRecipe } from "./text-recipe";
import type { Recipe, RecipeResult, RecipeSource } from "./types";

const MAX_LINKS_TO_FOLLOW = 3;
const MAX_TEXT_LENGTH = 200_000;

const isComplete = (recipe: Recipe | null): recipe is Recipe =>
  recipe !== null && recipe.ingredients.length > 0 && recipe.steps.length > 0;

function toSource(url: string): RecipeSource {
  return { url, name: new URL(url).hostname.replace(/^www\./, "") };
}

/** Accepts what people really paste: no https://, or text around the link. */
export function parseLink(input: string): URL | null {
  const text = input.trim();
  const link = /https?:\/\/\S+/i.exec(text)?.[0] ?? `https://${text}`;

  if (/\s/.test(link) || !URL.canParse(link)) return null;
  const url = new URL(link);
  return url.hostname.includes(".") ? url : null;
}

function describeMissing(recipe: Recipe, place: string): string | undefined {
  if (recipe.steps.length === 0) {
    return `${place} lists the ingredients but not the steps.`;
  }
  if (recipe.ingredients.length === 0) {
    return `${place} has the steps but no ingredients list.`;
  }
  return undefined;
}

/** Fills the gaps in a site's recipe data with what its visible text says. */
function mergeRecipes(data: Recipe | null, text: Recipe | null) {
  if (!data || !text) return data ?? text;
  return {
    ...data,
    ingredients: data.ingredients.length ? data.ingredients : text.ingredients,
    steps: data.steps.length ? data.steps : text.steps,
  };
}

function readVisibleRecipe(root: Root): Recipe | null {
  const recipe = parseTextRecipe(readLines(root));
  return recipe && { ...recipe, title: readPageHeading(root) ?? recipe.title };
}

async function readWebsite(url: URL): Promise<RecipeResult> {
  const page = await fetchPage(url.href);
  const source = toSource(page.url);
  const root = parseHtml(page.html);
  const structured = readStructuredRecipe(root);
  const recipe = isComplete(structured)
    ? structured
    : mergeRecipes(structured, readVisibleRecipe(root));

  if (!recipe) {
    return {
      ok: false,
      message: `There’s no written recipe on that ${source.name} page. Check that the link goes to one recipe, not a list of them.`,
      link: source,
    };
  }

  return {
    ok: true,
    recipe,
    source,
    notice: describeMissing(recipe, "This page"),
  };
}

async function followLinks(links: string[]) {
  const pages = await Promise.allSettled(links.map(fetchPage));

  for (const page of pages) {
    if (page.status !== "fulfilled") continue;
    const recipe = readStructuredRecipe(parseHtml(page.value.html));
    if (isComplete(recipe)) return { recipe, source: toSource(page.value.url) };
  }
  return null;
}

async function readPost(
  url: URL,
  platform: NonNullable<ReturnType<typeof findPlatform>>,
): Promise<RecipeResult> {
  const caption = await platform.readCaption(url);
  const source: RecipeSource = { url: url.href, name: platform.name };

  if (!caption) {
    return {
      ok: false,
      message: `That ${platform.name} post has no caption we can read. It may be private, deleted, or limited to people who are signed in.`,
      link: source,
    };
  }

  const recipe = parseTextRecipe(caption);
  if (isComplete(recipe)) return { ok: true, recipe, source };

  // Creators often post half the recipe and link to the rest.
  const links = findRecipeLinks(caption).slice(0, MAX_LINKS_TO_FOLLOW);
  const linked = await followLinks(links);
  if (linked) {
    return {
      ok: true,
      ...linked,
      notice: `The full recipe wasn’t in the ${platform.name} caption, so this comes from the page it links to.`,
    };
  }

  if (recipe) {
    return {
      ok: true,
      recipe,
      source,
      notice:
        "The caption lists the ingredients but not the steps. Those are probably only in the video.",
    };
  }

  if (links.length > 0) {
    return {
      ok: false,
      message:
        "The recipe isn’t written in the caption. The caption does link to another page that may have it.",
      link: toSource(links[0]),
    };
  }

  return {
    ok: false,
    message:
      "The recipe isn’t written in the caption. It’s probably only spoken or shown in the video, which this site can’t read.",
    link: source,
  };
}

function describeFailure(error: PageError): string {
  const { name } = toSource(error.url);

  switch (error.reason) {
    case "blocked":
      return `${name} doesn’t let other sites read its pages. Open the recipe there, copy its ingredients and steps, and paste them below.`;
    case "missing":
      return `${name} says that page doesn’t exist. Check the link and try again.`;
    case "invalid":
      return "That link doesn’t go to a web page we can read. Paste the address of a recipe page or post.";
    case "unreachable":
      return `${name} didn’t answer. Check the link, or try again in a minute.`;
  }
}

export async function extractFromLink(input: string): Promise<RecipeResult> {
  const url = parseLink(input);
  if (!url) {
    return {
      ok: false,
      message:
        "That isn’t a link. Copy the address of a recipe page or post and paste it here.",
    };
  }

  try {
    const platform = findPlatform(url);
    return platform ? await readPost(url, platform) : await readWebsite(url);
  } catch (error) {
    if (error instanceof PageError) {
      return {
        ok: false,
        message: describeFailure(error),
        link: error.reason === "blocked" ? toSource(url.href) : undefined,
      };
    }
    console.error("Could not read a recipe", error);
    return {
      ok: false,
      message:
        "Something about that page couldn’t be read. Copy the recipe text and paste it below instead.",
    };
  }
}

export function extractFromText(text: string): RecipeResult {
  const recipe = parseTextRecipe(text.slice(0, MAX_TEXT_LENGTH));
  if (!recipe) {
    return {
      ok: false,
      message:
        "No ingredients with amounts in that text. Include the ingredients list, with one ingredient on each line.",
    };
  }
  return {
    ok: true,
    recipe,
    notice: describeMissing(recipe, "The text you pasted"),
  };
}
