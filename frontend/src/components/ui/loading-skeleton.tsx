export function LoadingSkeleton({ cardCount = 3 }: { cardCount?: number }) {
  return (
    <div className="loading-skeleton" aria-busy="true">
      <p className="sr-only" role="status" aria-live="polite">
        正在加载
      </p>
      <div className="loading-skeleton__visual home-layout" aria-hidden="true">
        <div className="loading-sidebar loading-block" />
        <div className="home-page">
        <div className="loading-heading loading-block" />
        <div className="loading-categories loading-block" />
        <div className="loading-feature loading-block" />
        <div className="loading-list">
          {Array.from({ length: cardCount }, (_, index) => (
            <div className="loading-card loading-block" key={index} />
          ))}
        </div>
        </div>
      </div>
    </div>
  );
}
