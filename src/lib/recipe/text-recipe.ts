import type { Recipe, RecipeSection } from "./types";

/**
 * Finds a recipe in plain text: a video caption, or text someone pasted.
 *
 * People write these by hand, so there is no format to rely on. The parser goes
 * line by line and uses headings when they exist, and the look of each line
 * (a quantity, a numbered step, a cooking verb) when they don't.
 */

const FRACTIONS = "¼½¾⅐⅑⅒⅓⅔⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞";
const BULLET = /^(?:[▢□☐◻▪▫•●◦‣∙·✅✔☑🔸🔹*]\uFE0F?|[-–—])\s*/u;
const QUANTITY = new RegExp(
  `^(?:about |approx\\.? |~)?(?:[\\d${FRACTIONS}]|(?:a|an|one|two|three|four|half|pinch|dash|handful|splash|drizzle)\\b)`,
  "i",
);
const NUMBERED =
  /^(?:step\s*\d{1,2}\s*[.:)-]?\s*|\d{1,2}\s*[.)]\s+|\d\uFE0F?\u20E3\s*)/iu;

const INGREDIENTS_HEADING =
  /^(?:the )?(?:ingredients?(?: list)?|what you(?:'ll|’ll| will)? need|you(?:'ll|’ll| will) need|(?:what )?i used|shopping list)\b[^.!?]{0,40}$/i;
const STEPS_HEADING =
  /^(?:the )?(?:instructions?|directions?|method|steps|preparation|how to(?: make| cook)?(?: it| this)?|how i made it|recipe steps)\b[^.!?]{0,30}$/i;
const END_HEADING =
  /^(?:(?:recipe |cook'?s |chef'?s )?(?:notes?|tips?)|nutrition(?:al)?|equipment|comments?|reviews?|storage|video|faqs?|leave a (?:comment|reply)|did you (?:make|try)|you may also|related|more recipes|macros|share (?:this|on)|posted in|filed under)\b.{0,50}$/i;

const STEP_OPENING =
  /^(?:(?:first|then|next|now|finally|carefully|gently|slowly|once|when|while|meanwhile|after|in an?|in the|on an?|to (?:make|assemble|serve))\b|(?:add|allow|arrange|assemble|bake|beat|blend|boil|bring|brown|brush|chill|chop|combine|cook|cool|cover|crack|cream|cut|dice|dip|divide|drain|drizzle|fill|flip|fold|form|fry|garnish|grate|grease|grill|heat|knead|layer|let|lift|line|make|marinate|mash|melt|mince|mix|place|pour|preheat|press|put|reduce|remove|rest|rinse|roast|roll|saut[eé]|scoop|season|sear|serve|set|shape|simmer|slice|spoon|spread|sprinkle|stir|strain|take|toss|transfer|turn|use|wash|whisk)\b)/i;

const NOISE =
  /^(?:[.\-_–—•\s]*|[\d\s]*x(?:\s*\d+x)*|cook mode.*|prevent your screen.*|jump to.*|print(?: recipe)?|pin(?: recipe)?|save|share|rate|us customary|metric|deselect all|select all|advertisement|ad|follow (?:me|for|us)\b.*|(?:save|like|share) (?:this|and)\b.*|enjoy\W*)$/iu;
const CALL_TO_ACTION =
  /\s*[-–—,.!]*\s*(?:\(?\b(?:comment|type|dm me|link in (?:my )?bio|full recipe|recipe (?:below|in)|follow (?:me|for)|save (?:this|it)|trust me)\b).*$/iu;
const EMOJI = /[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\uFE0F\u200D]+/gu;

const LONGEST_INGREDIENT = 220;
const LONGEST_SUBHEADING = 60;
const LONGEST_TITLE = 90;

type Draft = {
  ingredients: RecipeSection[];
  steps: RecipeSection[];
  /** How many ingredient lines have an amount. More is more convincing. */
  measured: number;
  /** The line where the ingredients begin. The title is often just above. */
  start: number;
};

/**
 * Some captions arrive as one long line. Put the breaks back in front of
 * headings, bullets and step numbers.
 */
function restoreLineBreaks(line: string): string {
  if (line.length < 280) return line;

  return line
    .replace(/\s+(?=[▢□☐•●▪✅])/gu, "\n")
    .replace(new RegExp(`\\s+(?=[-–](?:[\\d${FRACTIONS}]|[A-Z]))`, "g"), "\n")
    .replace(
      /(?<=[.!?:)\p{Extended_Pictographic}]\s*)(?=\b\d{1,2}[.)]\s+[A-Z])/gu,
      "\n",
    )
    .replace(/\s+\.\s+/g, "\n.\n")
    .replace(
      /\s*\b(ingredients|instructions|directions|method)\s*:\s*/gi,
      "\n$1:\n",
    );
}

function toLines(text: string): string[] {
  return text
    .split(/\r\n?|\n/)
    .flatMap((line) => restoreLineBreaks(line).split("\n"))
    .map((line) =>
      line
        .replace(/(?:^|\s)#[\p{L}\p{N}_]+/gu, " ")
        .replace(/\s+/g, " ")
        .trim(),
    );
}

/** Drops decoration around a heading: "✨ INGREDIENTS: ✨" to "INGREDIENTS". */
function headingText(line: string) {
  return line
    .replace(EMOJI, "")
    .replace(/^[\s*_~–—-]+|[\s*_~:–—-]+$/g, "")
    .trim();
}

function addItem(sections: RecipeSection[], item: string) {
  if (sections.length === 0) sections.push({ items: [] });
  sections[sections.length - 1].items.push(item);
}

const isSentence = (line: string) => /[.!?)][\s"”’*]*$/.test(line);

/**
 * On a pasted page, menus and links follow the last step. When the steps are
 * written as sentences, two short lines in a row that aren't mean it's over.
 */
function isAfterLastStep(
  steps: RecipeSection[],
  lines: string[],
  index: number,
) {
  const written = steps.flatMap(({ items }) => items);
  const sentences = written.filter(isSentence).length;
  if (sentences < 2 || sentences < written.length * 0.7) return false;

  const nextLine = lines.slice(index + 1).find((line) => !NOISE.test(line));
  return [lines[index], nextLine ?? ""].every(
    (line) => line.length < 60 && !isSentence(line) && !NUMBERED.test(line),
  );
}

function parseFrom(lines: string[], from: number): Draft {
  const draft: Draft = { ingredients: [], steps: [], measured: 0, start: -1 };
  let mode: "searching" | "ingredients" | "steps" = "searching";
  let usesBullets = false;
  let lastIngredient = -1;

  for (let index = from; index < lines.length; index++) {
    const line = lines[index];
    if (NOISE.test(line) || /^https?:\/\/\S+$/i.test(line)) continue;

    const heading = headingText(line);

    if (INGREDIENTS_HEADING.test(heading)) {
      const isBare = /^ingredients?$/i.test(heading);
      const foundSome = draft.ingredients.length > 0;
      // The same heading again means the page repeats itself. The later list
      // gets its own turn, because parsing also starts from there.
      if (draft.steps.length > 0 || (foundSome && isBare)) break;
      if (foundSome) draft.ingredients.push({ heading, items: [] });
      mode = "ingredients";
      if (draft.start < 0) draft.start = index;
      continue;
    }
    if (STEPS_HEADING.test(heading)) {
      if (draft.ingredients.length > 0 || mode === "searching") mode = "steps";
      continue;
    }
    if (END_HEADING.test(heading) && !QUANTITY.test(heading)) {
      if (draft.steps.length > 0) break;
      mode = "searching";
      continue;
    }

    const hasBullet = BULLET.test(line);
    const unbulleted = line.replace(BULLET, "").trim();
    const isNumbered = NUMBERED.test(unbulleted);
    const item = unbulleted.replace(NUMBERED, "").trim();
    if (!item) continue;

    const isMeasured = QUANTITY.test(item) && item.length < LONGEST_INGREDIENT;
    const isInstruction =
      STEP_OPENING.test(item) && (item.length > 28 || /[.!]$/.test(item));
    const foundIngredients = draft.ingredients.length > 0;

    if (mode === "steps") {
      if (!isNumbered && isAfterLastStep(draft.steps, lines, index)) break;
      if (/:$/.test(line) && !isNumbered && item.length < LONGEST_SUBHEADING) {
        draft.steps.push({ heading, items: [] });
      } else {
        addItem(draft.steps, item);
      }
      continue;
    }

    const startsSteps =
      foundIngredients && (isInstruction || (isNumbered && !isMeasured));
    if (startsSteps) {
      mode = "steps";
      addItem(draft.steps, item);
      continue;
    }

    const nextHasBullet = BULLET.test(lines[index + 1] ?? "");
    const isSubheading =
      !hasBullet &&
      !isMeasured &&
      item.length < LONGEST_SUBHEADING &&
      (/:$/.test(line) || (usesBullets && nextHasBullet));

    if (isSubheading && (mode === "ingredients" || /:$/.test(line))) {
      const nextItem = (lines[index + 1] ?? "").replace(BULLET, "");
      if (mode === "ingredients" || QUANTITY.test(nextItem)) {
        mode = "ingredients";
        if (draft.start < 0) draft.start = index;
        draft.ingredients.push({ heading, items: [] });
      }
      continue;
    }

    const belongsToList =
      mode === "ingredients" &&
      item.length < LONGEST_INGREDIENT &&
      !/https?:\/\//i.test(item);
    // Prose can start with "a" or "one", so without a heading ask for a digit.
    const looksMeasured =
      isMeasured &&
      item.length < 120 &&
      new RegExp(`^[~\\d${FRACTIONS}]`).test(item);

    // "Oil for frying" has no amount. Its place in the list gives it away.
    const continuesList =
      foundIngredients &&
      item.length < 80 &&
      !isSentence(item) &&
      !/https?:\/\//i.test(item) &&
      (usesBullets ? hasBullet : lastIngredient === index - 1);

    if (belongsToList || looksMeasured || continuesList) {
      lastIngredient = index;
      if (draft.start < 0) draft.start = index;
      addItem(draft.ingredients, item);
      usesBullets ||= hasBullet;
      if (isMeasured) draft.measured++;
    }
  }

  const hasItems = (section: RecipeSection) => section.items.length > 0;
  draft.ingredients = draft.ingredients.filter(hasItems);
  draft.steps = draft.steps.filter(hasItems);
  return draft;
}

function score(draft: Draft) {
  const steps = draft.steps.reduce((sum, { items }) => sum + items.length, 0);
  // Comments under a recipe can pass for a lot of steps, so few of them count.
  return draft.measured < 2 ? 0 : draft.measured + Math.min(steps, 3);
}

function cleanTitle(line: string): string {
  const text = line
    .replace(/@[\w.]+/g, "")
    .replace(BULLET, "")
    .replace(CALL_TO_ACTION, "")
    .replace(EMOJI, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s:–—-]+|[\s:,.–—-]+$/g, "")
    .trim();

  const isShouting = text.length > 3 && text === text.toUpperCase();
  return isShouting ? text[0] + text.slice(1).toLowerCase() : text;
}

function findTitle(lines: string[], start: number): string | undefined {
  const isTitle = (title: string) =>
    title.length > 2 &&
    title.length <= LONGEST_TITLE &&
    !INGREDIENTS_HEADING.test(title) &&
    !/https?:/i.test(title);

  // Directly above the ingredients, if that line reads like a name.
  const above = lines
    .slice(0, Math.max(start, 0))
    .findLast((line) => !NOISE.test(line));
  if (above && !/[.!?]$/.test(above.replace(EMOJI, "").trim())) {
    const title = cleanTitle(above);
    if (isTitle(title) && title.length < 70) return title;
  }

  for (const line of lines.slice(0, Math.min(start, 4))) {
    const [sentence] = cleanTitle(line).split(/(?<=[.!?])\s/);
    const title = cleanTitle(sentence);
    if (isTitle(title)) return title;
  }
  return undefined;
}

export function parseTextRecipe(text: string): Recipe | null {
  const lines = toLines(text);

  // A whole page can mention ingredients several times: in a table of contents,
  // in the story, then in the recipe. Read from each one and keep the best.
  const starts = lines.flatMap((line, index) =>
    INGREDIENTS_HEADING.test(headingText(line)) ? [index] : [],
  );
  const best = [0, ...starts.slice(0, 12)]
    .map((start) => parseFrom(lines, start))
    .reduce((a, b) => (score(b) > score(a) ? b : a));

  if (best.measured < 2) return null;

  return {
    title: findTitle(lines, best.start) ?? "Recipe",
    ingredients: best.ingredients,
    steps: best.steps,
  };
}
