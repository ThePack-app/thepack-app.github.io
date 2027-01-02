/* Phone composer controls. The first row stays compact; optional tools expand below it. */
(function () {
  'use strict';
  const form = document.getElementById('messageForm');
  const toggle = document.getElementById('genesisComposerMore');
  if (!form || !toggle) return;

  const compact = window.matchMedia('(max-width: 900px)');
  function sync() {
    if (compact.matches) {
      toggle.hidden = false;
      toggle.setAttribute('aria-label', form.classList.contains('genesis-tools-open') ? 'Hide message tools' : 'More message tools');
      toggle.setAttribute('aria-expanded', String(form.classList.contains('genesis-tools-open')));
    } else {
      toggle.hidden = true;
      form.classList.remove('genesis-tools-open');
      toggle.setAttribute('aria-expanded', 'false');
    }
  }

  toggle.addEventListener('click', function () {
    if (!compact.matches) return;
    const open = form.classList.toggle('genesis-tools-open');
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Hide message tools' : 'More message tools');
  });

  if (typeof compact.addEventListener === 'function') compact.addEventListener('change', sync);
  else if (typeof compact.addListener === 'function') compact.addListener(sync);
  sync();
})();
