(() => {
  "use strict";
  const root = document.getElementById("resources");
  if (!root) return;
  const nav = root.querySelector(".resource-tabs");
  const ids = ["icons","buttons","licences"];
  const tabs = ids.map(id => document.getElementById("resource-tab-" + id));
  const panels = ids.map(id => document.getElementById(id));
  if (!nav || !tabs.every(Boolean) || !panels.every(Boolean)) return;
  nav.setAttribute("role","tablist");
  function select(i, push = false, focus = false) {
    tabs.forEach((tab,j) => {
      tab.setAttribute("aria-selected", String(i === j));
      tab.tabIndex = i === j ? 0 : -1;
      panels[j].hidden = i !== j;
    });
    if (push && location.hash !== "#" + ids[i]) history.pushState(null,"","#" + ids[i]);
    if (focus) tabs[i].focus({preventScroll:true});
  }
  function sync() { const i = ids.indexOf(location.hash.slice(1)); select(i < 0 ? 0 : i); }
  tabs.forEach((tab,i) => {
    tab.setAttribute("role","tab");
    tab.setAttribute("aria-controls",ids[i]);
    panels[i].setAttribute("role","tabpanel");
    panels[i].setAttribute("aria-labelledby",tab.id);
    panels[i].tabIndex = 0;
    tab.addEventListener("keydown", e => {
      let j;
      if (e.key === "ArrowRight") j = (i + 1) % tabs.length;
      else if (e.key === "ArrowLeft") j = (i + tabs.length - 1) % tabs.length;
      else if (e.key === "Home") j = 0;
      else if (e.key === "End") j = tabs.length - 1;
      else if (e.key === " " || e.key === "Enter") j = i;
      else return;
      e.preventDefault(); select(j,true,true);
    });
  });
  root.addEventListener("click", e => {
    const a = e.target.closest("a");
    if (!a || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const i = ids.indexOf((a.getAttribute("href") || "").replace(/^#/,""));
    if (i < 0 || !a.getAttribute("href").startsWith("#")) return;
    e.preventDefault(); select(i,true,true);
  });
  sync();
  window.addEventListener("hashchange",sync);
  window.addEventListener("popstate",sync);
})();
