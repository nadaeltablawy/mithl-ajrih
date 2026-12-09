export function Crescent({ className = "", strokeless = false }: { className?: string; strokeless?: boolean }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path d="M30.5 6.5A18 18 0 1 0 41.5 36 15 15 0 1 1 30.5 6.5Z" fill="#C9A227" />
      {!strokeless && <path d="M38 9l1.1 2.6 2.7.3-2 1.9.6 2.7-2.4-1.4-2.4 1.4.6-2.7-2-1.9 2.7-.3z" fill="#C9A227" opacity=".85" />}
    </svg>
  );
}

export function Star({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M12 2l2 7.5L21.5 12 14 14.5 12 22l-2-7.5L2.5 12 10 9.5z" fill="currentColor" />
    </svg>
  );
}
