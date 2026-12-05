/* 格物 SolidLab — public animation API `window.SolidAnim` (Claude). Contract: docs/ARCHITECTURE.md §4. */
(function (root) {
  const L = root.SolidLabs;
  root.SolidAnim = {
    has: (id) => Object.prototype.hasOwnProperty.call(L.LABS, id),
    ids: () => Object.keys(L.LABS),
    setLang: (l) => L.setLang(l),
    createLab: (container, id, opts) => (root.SolidPhys ? L.createLab(container, id, opts) : null),
    thumbnail: (canvas, id) => (root.SolidPhys ? L.thumbnail(canvas, id) : false),
  };
})(typeof window !== 'undefined' ? window : globalThis);
