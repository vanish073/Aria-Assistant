import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { toggleTheme } from '@/lib/theme';
import { Landing } from './landing';
import '../styles.css';

// Scroll effects, only where the device allows motion. Set before hydrating so the first frame matches.
const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window;
if (motion) document.documentElement.classList.add('motion');

const root = document.getElementById('root')!;
const page = <StrictMode><Landing onToggleTheme={toggleTheme} /></StrictMode>;
// The production build already contains the page as HTML (scripts/prerender.mjs)
if (root.hasChildNodes()) hydrateRoot(root, page);
else createRoot(root).render(page);

// Sections fade up as they come into view, once
if (motion) {
  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); }
  }, { rootMargin: '0px 0px -6% 0px' });
  requestAnimationFrame(() => document.querySelectorAll('[data-reveal]').forEach((el) => seen.observe(el)));
}
