# Unfuck your recipe

Paste a link to a recipe and get only the ingredients and the steps.

## Run it

You need Node.js 22.19 or newer. There are no API keys or accounts to set up.

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

| Command             | What it does              |
| ------------------- | ------------------------- |
| `npm run dev`       | Start with live reloading |
| `npm run build`     | Build for production      |
| `npm start`         | Serve the build           |
| `npm test`          | Run the tests             |
| `npm run lint`      | Run ESLint                |
| `npm run typecheck` | Check the types           |

## What it can read

| Source       | How it gets the recipe                                            |
| ------------ | ----------------------------------------------------------------- |
| Recipe sites | The schema.org recipe data in the page, then the visible text     |
| TikTok       | The caption, or a page the caption links to                       |
| Instagram    | The caption from the public embed, or a page the caption links to |
| YouTube      | The description, or a page the description links to               |
| Anything     | Text you paste into "Paste the recipe text instead"               |

What it can't do:

- **Recipes that are only spoken or shown in a video.** That needs a paid
  service to transcribe the video and pick the recipe out of the speech.
- **Sites that refuse automated visitors**, such as Allrecipes, Serious Eats and
  NYT Cooking. The app says so and offers the paste box. It identifies itself
  honestly and doesn't try to get around these blocks.
- **Private posts**, or posts that need a sign-in.

TikTok, Instagram and YouTube can change their pages at any time. If one stops
working, start in `src/lib/recipe/social.ts`.

## How it's organised

- `src/app` has the page, its styles and the action for pasted text.
- `src/components` has the forms, the loader and the recipe view.
- `src/lib/recipe` does the reading:
  - `extract.ts` picks a strategy for a link and writes the messages.
  - `safe-fetch.ts` downloads pages, and refuses private network addresses.
  - `structured-data.ts` reads schema.org recipes.
  - `social.ts` reads captions.
  - `text-recipe.ts` finds a recipe in plain text.

If you put this on the public internet, add rate limiting first. Anyone who can
open the page can make the server download other pages.
