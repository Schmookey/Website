/* Combined journal: current book from existing JSON; completed books curated locally. */
(() => {
  "use strict";
  const root = document.getElementById("media-journal");
  if (!root) return;
  // Enhance ordinary fragment links into keyboard-accessible tabs. Without JS, all sections remain visible.
  const nav = root.querySelector(".media-journal-jumps");
  const ids = ["listening", "watching", "reading"];
  const tabs = ids.map(id => document.getElementById("media-tab-" + id));
  const panels = ids.map(id => document.getElementById(id));
  if (nav && tabs.every(Boolean) && panels.every(Boolean)) {
    nav.setAttribute("role", "tablist");
    function select(index, updateHistory = false, focus = false) {
      tabs.forEach((tab, i) => {
        const selected = i === index;
        tab.setAttribute("aria-selected", String(selected));
        tab.tabIndex = selected ? 0 : -1;
        panels[i].hidden = !selected;
      });
      if (updateHistory && location.hash !== "#" + ids[index]) {
        history.pushState(null, "", "#" + ids[index]);
      }
      if (focus) tabs[index].focus({preventScroll: true});
    }
    function syncHash() {
      const index = ids.indexOf(location.hash.slice(1));
      select(index < 0 ? 0 : index);
    }
    tabs.forEach((tab, i) => {
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-controls", ids[i]);
      panels[i].setAttribute("role", "tabpanel");
      panels[i].setAttribute("aria-labelledby", tab.id);
      panels[i].tabIndex = 0;
      tab.addEventListener("click", event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        event.preventDefault();
        select(i, true);
      });
      tab.addEventListener("keydown", event => {
        let next;
        switch (event.key) {
          case "ArrowRight": next = (i + 1) % tabs.length; break;
          case "ArrowLeft": next = (i + tabs.length - 1) % tabs.length; break;
          case "Home": next = 0; break;
          case "End": next = tabs.length - 1; break;
          case " ": case "Enter": next = i; break;
          default: return;
        }
        event.preventDefault();
        select(next, true, true);
      });
    });
    syncHash();
    window.addEventListener("popstate", syncHash);
    window.addEventListener("hashchange", syncHash);
  }
  const node = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = String(text);
    return el;
  };
  function safeUrl(value, image = false) {
    if (typeof value !== "string") return "";
    try {
      if (image && /^\/assets\/images\/[A-Za-z0-9._/-]+\.(?:png|jpe?g|webp|gif)$/i.test(value) && !value.split("/").includes("..")) return value;
      const u = new URL(value);
      return u.protocol === "https:" && !u.username && !u.password ? u.href : "";
    } catch { return ""; }
  }
  function card(book, current) {
    if (!book || typeof book.title !== "string" || !book.title.trim()) return null;
    const article = node("article", "media-book-card");
    const cover = safeUrl(book.cover, true);
    if (cover) {
      const img = node("img", "media-book-cover");
      img.src = cover; img.alt = "Cover of " + book.title; img.loading = "lazy"; img.referrerPolicy = "no-referrer";
      img.addEventListener("error", () => { img.replaceWith(node("span", "media-book-placeholder", "BOOK")); }, {once:true});
      article.append(img);
    } else article.append(node("span", "media-book-placeholder", "BOOK"));
    const copy = node("div", "media-book-copy");
    copy.append(node("p", "media-book-status", current ? "Currently reading" : "Finished"));
    const title = node("h4", "media-book-title");
    const link = safeUrl(book.link);
    if (link) { const a = node("a", "", book.title); a.href = link; title.append(a); }
    else title.textContent = book.title;
    copy.append(title);
    if (typeof book.author === "string") copy.append(node("p", "media-book-details", book.author));
    const date = current ? book.updated : book.finished;
    if (typeof date === "string" && date.trim()) copy.append(node("p", "media-book-date", (current ? "Updated " : "Finished ") + date));
    article.append(copy);
    return article;
  }
  async function load(id, url, current) {
    const target = document.getElementById(id);
    if (!target) return;
    try {
      const res = await fetch(url, {cache:"no-store", credentials:"omit", signal:typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(8000) : undefined});
      if (!res.ok) throw new Error("Reading data unavailable");
      const data = await res.json();
      const books = current ? [data] : (Array.isArray(data) ? data.slice(0,10) : []);
      const cards = books.map(book => card(book,current)).filter(Boolean);
      target.replaceChildren(...(cards.length ? cards : [node("p","media-journal-empty",current ? "No current book listed." : "No finished books listed yet.")]));
    } catch {
      target.replaceChildren(node("p","media-journal-empty","Reading data is temporarily unavailable."));
    }
  }
  load("media-current-reading", "/assets/data/now-reading.json", true);
  load("media-reading-history", "/assets/data/reading-history.json", false);
  // Refresh existing ListenBrainz loader while this page is open; original journal and About unaffected.
  let refreshing = false;
  setInterval(async () => {
    if (document.visibilityState === "hidden" || refreshing || typeof loadListeningJournal !== "function") return;
    refreshing = true;
    try { await loadListeningJournal("jon_cass",10); } finally { refreshing = false; }
  }, 5 * 60 * 1000);
})();
