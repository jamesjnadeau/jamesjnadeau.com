// Starts the live demo on /projects/contenttools/ when one of its
// [data-ct-demo] buttons is clicked.
//
// Loaded on every page by layouts/main.pug, because Barba swaps page bodies
// without running their scripts. That's why this file is only a listener;
// the demo itself (contenttools-demo-app.js) and the editor behind it load on
// the first click.
document.addEventListener('click', (event) => {
  const button = event.target.closest?.('[data-ct-demo]');
  if (!button) return;
  import('/js/contenttools-demo-app.js')
    .then((demo) => demo.handle(button.dataset.ctDemo))
    .catch((error) => {
      console.error('ContentTools demo:', error);
      const out = document.getElementById('ct-demo-status');
      if (out) out.textContent = "Couldn't load the editor. Check your connection and try again.";
    });
});
