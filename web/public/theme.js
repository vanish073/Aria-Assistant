// Runs before the page paints, so a dark page never flashes white.
// 'theme' is 'light', 'dark' or missing (follow the device).
(() => {
  const root = document.documentElement;
  let saved = null;
  try { saved = localStorage.getItem('theme'); } catch { /* storage blocked: follow the device */ }
  const dark = saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  root.dataset.theme = dark ? 'dark' : 'light';
})();
