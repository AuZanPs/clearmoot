/** The homepage's one motion: a subtle rise-in. Kept apart so other screens skip motion. */
import type { ReactNode } from 'react';
import { LazyMotion, m, useReducedMotion } from 'motion/react';

// Animation features load after first paint, in their own chunk.
const loadFeatures = () => import('./motion-features').then((mod) => mod.default);

const RISE = [0.22, 1, 0.36, 1] as const;

/** Rises 14px into place the first time it scrolls into view. Still under reduced motion. */
export function Reveal({
  children,
  className,
  delay = 0,
  as = 'div',
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  as?: 'div' | 'section' | 'li' | 'figure' | 'header';
}) {
  const reduce = useReducedMotion();
  const Tag = m[as];
  return (
    <LazyMotion features={loadFeatures} strict>
      <Tag
        className={className}
        initial={reduce ? false : { opacity: 0, y: 14 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.15 }}
        transition={reduce ? { duration: 0 } : { duration: 0.45, ease: RISE, delay }}
      >
        {children}
      </Tag>
    </LazyMotion>
  );
}
