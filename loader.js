// Loading 3D di tengah skrin: window.tahlilLoader.show('Teks…') / .hide()
(() => {
  let box, text, count = 0;
  function ensure() {
    if (box || !document.body) return;
    box = document.createElement('div');
    box.className = 'tahlil-loader';
    box.hidden = true;
    box.setAttribute('role', 'status');
    box.setAttribute('aria-live', 'polite');
    const inner = document.createElement('div');
    inner.className = 'tahlil-loader__box';
    const spin = document.createElement('span');
    spin.className = 'loader-3d';
    spin.setAttribute('aria-hidden', 'true');
    text = document.createElement('p');
    text.className = 'tahlil-loader__text';
    inner.append(spin, text);
    box.append(inner);
    document.body.append(box);
  }
  window.tahlilLoader = {
    show(message) {
      ensure();
      if (!box) return;
      count++;
      text.textContent = message || 'Sila tunggu…';
      box.hidden = false;
    },
    hide() {
      if (!box) return;
      count = Math.max(0, count - 1);
      if (!count) box.hidden = true;
    }
  };
})();
