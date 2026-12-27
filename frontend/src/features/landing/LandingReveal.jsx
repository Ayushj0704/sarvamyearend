import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from '../../lib/useReducedMotion.js'

export function Reveal({ children, className = '', delay = 0 }) {
  const ref = useRef(null)
  const reduced = useReducedMotion()
  const canObserve =
    typeof window !== 'undefined' && 'IntersectionObserver' in window
  const [visible, setVisible] = useState(() => !canObserve)

  useEffect(() => {
    if (reduced || !canObserve || !ref.current) return undefined
    const node = ref.current
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -8% 0px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [canObserve, reduced])

  return (
    <div
      ref={ref}
      className={`landing-reveal ${visible || reduced ? 'is-visible' : ''} ${className}`}
      style={{ '--reveal-delay': `${delay}ms` }}
    >
      {children}
    </div>
  )
}
