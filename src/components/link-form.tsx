import Form from "next/form";

import { SubmitButton } from "./submit-button";

/** The link field, drawn as a stick of butter with its tablespoon marks. */
export function LinkForm({ defaultValue }: { defaultValue?: string }) {
  return (
    <Form action="/" className="link-form" role="search" scroll={false}>
      <label htmlFor="url">Link to the recipe</label>
      <div className="butter">
        <div className="butter-field">
          {/* Not type="url", which would reject a link without https:// */}
          <input
            id="url"
            name="url"
            type="text"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="https://"
            defaultValue={defaultValue}
            required
          />
          <SubmitButton pendingLabel="Unfucking…">Unfuck it</SubmitButton>
        </div>
        <div className="butter-marks" aria-hidden="true">
          {Array.from({ length: 8 }, (_, index) => (
            <span key={index}>{index + 1} tbsp</span>
          ))}
        </div>
      </div>
    </Form>
  );
}
