export function BrandMark({ className = 'h-14 w-14' }) {
  return (
    <img
      src="/autoad/logo.png"
      alt=""
      aria-hidden="true"
      className={`shrink-0 object-contain ${className}`}
    />
  )
}

export function BrandWordmark({ className = '' }) {
  return <span className={`brand-wordmark ${className}`}>AutoAd</span>
}
