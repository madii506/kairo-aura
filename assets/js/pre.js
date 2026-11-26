// runs before the first paint: decides whether the intro plays, so the page never flashes underneath it
(function () {
  var p = new URLSearchParams(location.search), seen = null, rm = false;
  if (p.has('nointro')) return;
  try { seen = sessionStorage.getItem('aura:in'); } catch (e) { }
  try { rm = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { }
  if (p.has('intro') || p.has('introAt') || (!seen && !rm)) document.documentElement.classList.add('intro');
})();
