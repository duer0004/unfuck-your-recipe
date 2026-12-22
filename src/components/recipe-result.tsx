import type { RecipeResult, RecipeSection } from "@/lib/recipe/types";
import { CopyButton } from "./copy-button";
import { ResultHeading } from "./result-heading";

function Ingredients({ sections }: { sections: RecipeSection[] }) {
  return sections.map((section, sectionIndex) => (
    <div key={sectionIndex} className="section">
      {section.heading && <h4>{section.heading}</h4>}
      {/* Safari stops announcing unstyled lists without an explicit role. */}
      <ul className="ingredients" role="list">
        {section.items.map((item, index) => (
          <li key={index}>
            <label>
              <input type="checkbox" />
              <span>{item}</span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  ));
}

function Steps({ sections }: { sections: RecipeSection[] }) {
  return sections.map((section, sectionIndex) => (
    <div key={sectionIndex} className="section">
      {section.heading && <h4>{section.heading}</h4>}
      <ol className="steps" role="list">
        {section.items.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </ol>
    </div>
  ));
}

export function RecipeResultView({ result }: { result: RecipeResult }) {
  if (!result.ok) {
    return (
      <section className="failure">
        <ResultHeading>Couldn’t get that one</ResultHeading>
        <p>{result.message}</p>
        {result.link && (
          <p>
            <a href={result.link.url} rel="noreferrer">
              Open it on {result.link.name}
            </a>
          </p>
        )}
      </section>
    );
  }

  const { recipe, source, notice } = result;
  const facts = [recipe.servings, recipe.time].filter(Boolean).join(", ");

  return (
    <article className="recipe">
      <header className="recipe-header">
        <ResultHeading>{recipe.title}</ResultHeading>
        {facts && <p>{facts}</p>}
        {notice && <p className="notice">{notice}</p>}
        <div className="recipe-actions">
          <CopyButton recipe={recipe} source={source} />
          {source && (
            <a href={source.url} rel="noreferrer">
              Original on {source.name}
            </a>
          )}
        </div>
      </header>
      {recipe.ingredients.length > 0 && (
        <section className="recipe-ingredients">
          <h3>Ingredients</h3>
          <Ingredients sections={recipe.ingredients} />
        </section>
      )}
      {recipe.steps.length > 0 && (
        <section className="recipe-steps">
          <h3>Steps</h3>
          <Steps sections={recipe.steps} />
        </section>
      )}
    </article>
  );
}
