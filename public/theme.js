// Loaded before the page is drawn, so the dark theme does not flash white.
try { if (localStorage.getItem('theme') === 'dark') document.documentElement.dataset.theme = 'dark'; } catch { /* storage is off */ }
