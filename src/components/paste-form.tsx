"use client";

import { useActionState } from "react";

import { readPastedText } from "@/app/actions";
import { RecipeResultView } from "./recipe-result";
import { SubmitButton } from "./submit-button";

/** For pages that can't be read from a link: paste the words instead. */
export function PasteForm({ isOpen = false }: { isOpen?: boolean }) {
  const [state, formAction] = useActionState(readPastedText, null);

  return (
    <>
      <details className="paste" open={isOpen}>
        <summary>Paste the recipe text instead</summary>
        <form action={formAction}>
          <label htmlFor="text">Recipe text</label>
          <p id="text-hint">
            Copy from the recipe’s name to its last step, one ingredient per
            line.
          </p>
          <textarea
            id="text"
            name="text"
            rows={8}
            aria-describedby="text-hint"
            defaultValue={state?.text}
            required
          />
          <SubmitButton pendingLabel="Unfucking…">Unfuck it</SubmitButton>
        </form>
      </details>
      {/* The key moves focus to the result on every attempt. */}
      {state && <RecipeResultView key={state.attempt} result={state.result} />}
    </>
  );
}
