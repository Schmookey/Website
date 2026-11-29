/* Combined journal: current book from existing JSON; completed books curated locally. */
(() => {
  "use strict";
  const root = document.getElementById("media-journal");
  if (!root) return;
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
