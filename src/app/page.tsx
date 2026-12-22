import { Suspense } from "react";

import { ButterLoader } from "@/components/butter-loader";
import { LinkForm } from "@/components/link-form";
import { PasteForm } from "@/components/paste-form";
import { RecipeResultView } from "@/components/recipe-result";
import { extractFromLink } from "@/lib/recipe/extract";

type SearchParams = PageProps<"/">["searchParams"];

async function readLink(searchParams: SearchParams) {
  const { url } = await searchParams;
  return (Array.isArray(url) ? url[0] : url)?.trim() ?? "";
}

async function Search({ searchParams }: { searchParams: SearchParams }) {
  const link = await readLink(searchParams);

  // The key starts a new loading state for each link.
  return (
    <>
      <LinkForm key={`form ${link}`} defaultValue={link} />
      {link ? (
        <Suspense key={link} fallback={<ButterLoader />}>
          <LinkResult link={link} />
        </Suspense>
      ) : (
        <Introduction />
      )}
    </>
  );
}

async function LinkResult({ link }: { link: string }) {
  const result = await extractFromLink(link);

  return (
    <>
      <RecipeResultView result={result} />
      {!result.ok && <PasteForm isOpen />}
    </>
  );
}

function Introduction() {
  return (
    <>
      <p className="introduction">
        Works with recipe sites, TikTok, Instagram and YouTube, as long as the
        recipe is written on the page, in the caption, or on a page the caption
        links to.
      </p>
      <PasteForm />
    </>
  );
}

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <main>
      <header className="masthead">
        <h1>Unfuck your recipe</h1>
        <p>Paste a link. Get the ingredients and the steps, nothing else.</p>
      </header>
      <Suspense fallback={<LinkForm />}>
        <Search searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
