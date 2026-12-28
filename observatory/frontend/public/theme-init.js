// Applies the saved theme before the page is painted. Anything unexpected in
// localStorage is ignored: only the two known theme names are accepted.
(function () {
  try {
    var saved = JSON.parse(localStorage.getItem('observatory:settings')).state.theme;
    if (saved === 'night' || saved === 'space') {
      document.documentElement.dataset.theme = saved;
    }
  } catch (e) {
    /* nothing saved yet, or storage blocked: keep the default theme */
  }
})();