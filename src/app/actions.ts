"use server";

import { extractFromText } from "@/lib/recipe/extract";
import type { RecipeResult } from "@/lib/recipe/types";

export type PasteState = {
  /** Sent back so the box keeps its text after the form resets. */
  text: string;
  result: RecipeResult;
  attempt: number;
};

export async function readPastedText(
  previous: PasteState | null,
  formData: FormData,
): Promise<PasteState> {
  const text = String(formData.get("text") ?? "");
  return {
    text,
    result: extractFromText(text),
    attempt: (previous?.attempt ?? 0) + 1,
  };
}
