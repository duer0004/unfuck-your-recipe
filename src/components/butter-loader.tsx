export function ButterLoader() {
  return (
    <div className="loader" role="status">
      <div className="loader-stick" aria-hidden="true">
        {Array.from({ length: 8 }, (_, index) => (
          <span key={index} />
        ))}
      </div>
      <p>Cutting the recipe out of the page</p>
    </div>
  );
}
