import {
  findFirst,
  parseHtml,
  readAttribute,
  readLines,
  readRawText,
} from "./html";
import { fetchPage } from "./safe-fetch";

/**
 * Gets the caption of a public TikTok, Instagram or YouTube post. None of these
 * need an API key: the caption is part of the page that anyone can open.
 */

type Platform = {
  name: string;
  hosts: string[];
  readCaption: (url: URL) => Promise<string | null>;
};

type JsonObject = Record<string, unknown>;

function get(value: unknown, ...path: string[]): unknown {
  return path.reduce<unknown>(
    (current, key) => (current as JsonObject | undefined)?.[key],
    value,
  );
}

async function readTikTok(url: URL) {
  const { html } = await fetchPage(url.href);
  return parseTikTokCaption(html);
}

export function parseTikTokCaption(html: string): string | null {
  const source = readRawText(
    findFirst(parseHtml(html), "#__UNIVERSAL_DATA_FOR_REHYDRATION__"),
  );
  if (!source) return null;

  const post = get(
    JSON.parse(source),
    "__DEFAULT_SCOPE__",
    "webapp.video-detail",
    "itemInfo",
    "itemStruct",
  );

  // `contents` keeps the line breaks. `desc` is the same text on one line.
  const contents = get(post, "contents");
  const lines = Array.isArray(contents)
    ? contents.map((line) => String(get(line, "desc") ?? ""))
    : [];
  const caption = lines.join("\n").trim() || String(get(post, "desc") ?? "");

  return caption || null;
}

async function readInstagram(url: URL) {
  const code = /\/(?:reels?|p|tv)\/([\w-]+)/.exec(url.pathname)?.[1];

  if (!code) {
    // Share links (/share/...) redirect to the post they stand for.
    const { url: target } = await fetchPage(url.href);
    if (!/\/(?:reels?|p|tv)\/[\w-]+/.test(new URL(target).pathname))
      return null;
    return readInstagram(new URL(target));
  }

  const { html } = await fetchPage(
    `https://www.instagram.com/p/${code}/embed/captioned/`,
  );
  return parseInstagramCaption(html);
}

export function parseInstagramCaption(html: string): string | null {
  const caption = findFirst(parseHtml(html), ".Caption");
  if (!caption) return null;

  return (
    readLines(caption, {
      skip: ({ attribs }) =>
        /\bCaption(?:Username|Comments)\b/.test(attribs.class ?? ""),
    }) || null
  );
}

async function readYouTube(url: URL) {
  const { html } = await fetchPage(url.href);
  return parseYouTubeDescription(html);
}

export function parseYouTubeDescription(html: string): string | null {
  const match = /"shortDescription":("(?:[^"\\]|\\.)*")/.exec(html);
  if (!match) return null;

  const title = readAttribute(
    findFirst(parseHtml(html), 'meta[property="og:title"]'),
    "content",
  );
  const description: string = JSON.parse(match[1]);
  return [title, description].filter(Boolean).join("\n") || null;
}

const PLATFORMS: Platform[] = [
  { name: "TikTok", hosts: ["tiktok.com"], readCaption: readTikTok },
  {
    name: "Instagram",
    hosts: ["instagram.com", "instagr.am"],
    readCaption: readInstagram,
  },
  {
    name: "YouTube",
    hosts: ["youtube.com", "youtu.be"],
    readCaption: readYouTube,
  },
];

// Links to these in a caption lead to more posts or to a shop, not to a recipe.
const NOT_RECIPE_HOSTS = [
  "facebook.com",
  "threads.net",
  "threads.com",
  "twitter.com",
  "x.com",
  "pinterest.com",
  "amazon.com",
  "amzn.to",
  "patreon.com",
];

function isHost(url: URL, hosts: string[]) {
  return hosts.some(
    (host) => url.hostname === host || url.hostname.endsWith(`.${host}`),
  );
}

export function findPlatform(url: URL): Platform | undefined {
  return PLATFORMS.find(({ hosts }) => isHost(url, hosts));
}

/** Links in a caption that might lead to the written recipe. */
export function findRecipeLinks(caption: string): string[] {
  const links = (caption.match(/https?:\/\/[^\s<>"]+/g) ?? [])
    .map((link) => link.replace(/[).,!?\]]+$/, ""))
    .filter((link) => {
      if (!URL.canParse(link)) return false;
      const url = new URL(link);
      return (
        url.pathname !== "/" &&
        !findPlatform(url) &&
        !isHost(url, NOT_RECIPE_HOSTS)
      );
    });

  return [...new Set(links)];
}
