const packSpookyEffects = [
  { id: 'night-stalker', name: 'Night Stalker', jumpScare: true },
  { id: 'signal-lost', name: 'Signal Lost', jumpScare: true },
  { id: 'moonrise', name: 'Moonrise' }
];
const packSpookyTimers = new WeakMap();

function packSpookyEffect(id) {
  return packSpookyEffects.find(effect => effect.id === id);
}

function packSpookyClear(host) {
  clearTimeout(packSpookyTimers.get(host));
  packSpookyTimers.delete(host);
  host.hidden = true;
  host.replaceChildren();
}

function packSpookyShow(host, id) {
  const effect = packSpookyEffect(id);
  if (!effect) return;

  packSpookyClear(host);
  const scene = document.createElement('div');
  scene.className = 'pack-spooky-scene';
  scene.dataset.effect = effect.id;
  if (effect.id === 'signal-lost') {
    const text = document.createElement('strong');
    text.textContent = effect.name;
    scene.append(text);
  }
  host.append(scene);
  host.hidden = false;
  packSpookyTimers.set(host, setTimeout(() => packSpookyClear(host), 2200));
}

function packSpookyWirePreview(lab) {
  const dialog = lab.querySelector('dialog');
  const host = dialog.querySelector('.pack-spooky-overlay');
  const title = dialog.querySelector('h3');
  const replay = dialog.querySelector('[data-spooky-replay]');
  for (const button of lab.querySelectorAll('[data-spooky-preview]')) {
    button.addEventListener('click', () => {
      const effect = packSpookyEffect(button.dataset.spookyPreview);
      title.textContent = effect.name;
      replay.onclick = () => packSpookyShow(host, effect.id);
      dialog.showModal();
      packSpookyShow(host, effect.id);
    });
  }
  dialog.addEventListener('close', () => packSpookyClear(host));
}
