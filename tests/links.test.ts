import { describe, expect, test } from "vitest";

import { parseLink } from "@/lib/recipe/extract";
import { fetchPage, isPublicAddress, PageError } from "@/lib/recipe/safe-fetch";
import {
  findPlatform,
  findRecipeLinks,
  parseInstagramCaption,
  parseTikTokCaption,
  parseYouTubeDescription,
} from "@/lib/recipe/social";

test("parseLink accepts what people paste", () => {
  expect(parseLink("example.com/pie")?.href).toBe("https://example.com/pie");
  expect(parseLink("Look! https://example.com/pie")?.href).toBe(
    "https://example.com/pie",
  );
  expect(parseLink("chicken soup")).toBeNull();
  expect(parseLink("")).toBeNull();
});

describe("private addresses stay out of reach", () => {
  test.each([
    "127.0.0.1",
    "10.1.2.3",
    "169.254.169.254",
    "192.168.1.1",
    "172.20.0.1",
    "0.0.0.0",
    "::1",
    "::ffff:127.0.0.1",
    "fd00::1",
    "fe80::1",
    "2002:7f00:1::",
  ])("%s", (address) => expect(isPublicAddress(address)).toBe(false));

  test.each(["93.184.216.34", "2606:4700::1111"])("%s is public", (address) =>
    expect(isPublicAddress(address)).toBe(true),
  );

  test.each([
    "http://127.0.0.1/",
    "http://2130706433/",
    "http://[::1]/",
    "http://localhost/",
    "https://example.com:8080/",
    "ftp://example.com/",
  ])("fetchPage refuses %s", async (address) => {
    await expect(fetchPage(address)).rejects.toBeInstanceOf(PageError);
  });
});

test("findPlatform only matches the real hosts", () => {
  const name = (link: string) => findPlatform(new URL(link))?.name;
  expect(name("https://vm.tiktok.com/abc")).toBe("TikTok");
  expect(name("https://www.instagram.com/reel/abc")).toBe("Instagram");
  expect(name("https://youtu.be/abc")).toBe("YouTube");
  expect(name("https://nottiktok.com/abc")).toBeUndefined();
});

test("findRecipeLinks skips home pages and other platforms", () => {
  expect(
    findRecipeLinks(
      "https://cook.example/ https://cook.example/pie. https://youtu.be/abc",
    ),
  ).toEqual(["https://cook.example/pie"]);
});

describe("captions", () => {
  test("TikTok keeps line breaks", () => {
    const data = {
      __DEFAULT_SCOPE__: {
        "webapp.video-detail": {
          itemInfo: {
            itemStruct: {
              desc: "One Two",
              contents: [{ desc: "One" }, { desc: "Two" }],
            },
          },
        },
      },
    };
    expect(
      parseTikTokCaption(
        `<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">${JSON.stringify(data)}</script>`,
      ),
    ).toBe("One\nTwo");
    expect(parseTikTokCaption("<p>Log in</p>")).toBeNull();
  });

  test("Instagram leaves out the username and comments", () => {
    expect(
      parseInstagramCaption(
        '<div class="Caption"><a class="CaptionUsername">cook</a><br>One<br>Two<div class="CaptionComments">View all</div></div>',
      ),
    ).toBe("One\nTwo");
    expect(parseInstagramCaption("<p>Log in</p>")).toBeNull();
  });

  test("YouTube joins the title and description", () => {
    expect(
      parseYouTubeDescription(
        '<meta property="og:title" content="Pie"><script>{"shortDescription":"1 crust\\n2 \\"apples\\""}</script>',
      ),
    ).toBe('Pie\n1 crust\n2 "apples"');
  });
});
