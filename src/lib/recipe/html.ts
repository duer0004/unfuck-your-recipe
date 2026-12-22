import { selectAll, selectOne } from "css-select";
import { type AnyNode, type Element, isTag, isText } from "domhandler";
import { getAttributeValue, textContent } from "domutils";
import { parseDocument } from "htmlparser2";

export type Root = AnyNode;

export function parseHtml(html: string): Root {
  return parseDocument(html);
}

export function findAll(root: Root, selector: string): Element[] {
  return selectAll<AnyNode, Element>(selector, root);
}

export function findFirst(root: Root, selector: string): Element | null {
  return selectOne<AnyNode, Element>(selector, root);
}

export function readAttribute(element: Element | null, name: string) {
  return element ? getAttributeValue(element, name) : undefined;
}

/** The exact text inside an element, including inside a `<script>`. */
export function readRawText(element: Element | null): string {
  return element ? textContent(element) : "";
}

const BLOCK_ELEMENTS = new Set(
  (
    "address article aside body br dd div dl dt figcaption figure h1 h2 h3 h4 " +
    "h5 h6 header hr li main ol p section table tr ul"
  ).split(" "),
);

const HIDDEN_ELEMENTS = new Set(
  "form footer nav noscript script style svg template".split(" "),
);

type LineOptions = {
  /** Leaves out the elements this returns true for. */
  skip?: (element: Element) => boolean;
};

/**
 * Turns markup into plain text, with one line for each block or `<br>`.
 *
 * It keeps its own stack because a page can be nested deeper than a recursive
 * function can go.
 */
export function readLines(root: Root, { skip }: LineOptions = {}): string {
  const stack: (AnyNode | "line break")[] = [root];
  let text = "";

  while (stack.length > 0) {
    const node = stack.pop()!;

    if (node === "line break") {
      text += "\n";
    } else if (isText(node)) {
      // Line breaks in the source are only spaces on the page.
      text += node.data.replace(/\s+/g, " ");
    } else if ("children" in node) {
      const isElement = isTag(node);
      if (isElement && (HIDDEN_ELEMENTS.has(node.name) || skip?.(node))) {
        continue;
      }

      const isBlock = isElement && BLOCK_ELEMENTS.has(node.name);
      if (isBlock) {
        text += "\n";
        stack.push("line break");
      }
      for (let index = node.children.length - 1; index >= 0; index--) {
        stack.push(node.children[index]);
      }
    }
  }

  return text
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

function stripMarkup(text: string) {
  return readLines(parseHtml(text)).replace(/\n/g, " ");
}

/** Removes the tags and HTML entities that sites leave in recipe data. */
export function cleanText(value: unknown): string {
  if (typeof value !== "string" && typeof value !== "number") return "";

  // Some sites escape their text twice, so "&amp;frac12;" needs two passes.
  const once = stripMarkup(String(value));
  const text = /&[#\w]+;/.test(once) ? stripMarkup(once) : once;

  return text.replace(/\s*\bStart Timer\b/g, "").trim();
}

/** The page's main heading, which on a recipe page is the recipe's name. */
export function readPageHeading(root: Root): string | undefined {
  const heading = findFirst(root, "h1");
  return heading
    ? readLines(heading).replace(/\n/g, " ") || undefined
    : undefined;
}
