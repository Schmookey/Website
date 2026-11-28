/* Progressive enhancement of Blog/Music listings: retain all cards in static HTML. */
(function () {
  "use strict";
  const SIZE = 3;
  const format = n => String(n).padStart(2, "0");
  function init(feed) {
    if (feed.querySelector(".post-pagination")) return;
    const cards = Array.from(feed.children).filter(node => node.matches("article.post-card"));
    if (cards.length <= SIZE) return;
    const total = Math.ceil(cards.length / SIZE);
    let page = 1;
    const el = (tag, cls, text) => {
      const node = document.createElement(tag);
      node.className = cls;
      if (text !== undefined) node.textContent = text;
      return node;
    };
    const nav = el("nav", "post-pagination");
    nav.setAttribute("aria-label", "Post pagination");
    const header = el("div", "pagination-header");
    const counter = el("span", "pagination-counter");
    header.append(el("span", "pagination-label", "POST SELECT"), counter);
    const controls = el("div", "pagination-controls");
    const status = el("p", "pagination-status");
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    const button = (label, action) => {
      const node = el("button", "pagination-button");
      node.type = "button";
      node.setAttribute("aria-label", label);
      node.addEventListener("click", action);
      return node;
    };
    const arrow = (label, src, action) => {
      const node = button(label, action);
      const img = document.createElement("img");
      img.src = src; img.alt = ""; img.width = 24; img.height = 24;
      node.append(img);
      return node;
    };
    const prev = arrow("Previous page", "/assets/images/back.svg", () => select(page - 1, true));
    const next = arrow("Next page", "/assets/images/forward.svg", () => select(page + 1, true));
    const numbers = Array.from({length:total}, (_, i) => {
      const node = button("Page " + (i + 1), () => select(i + 1, true));
      node.textContent = format(i + 1);
      return node;
    });
    function select(target, moveFocus) {
      const selected = Math.max(1, Math.min(total, target));
      const changed = page !== selected;
      page = selected;
      const first = (page - 1) * SIZE;
      const end = Math.min(first + SIZE, cards.length);
      cards.forEach((card, i) => { card.hidden = i < first || i >= end; });
      numbers.forEach((node, i) => {
        if (i === page - 1) node.setAttribute("aria-current", "page");
        else node.removeAttribute("aria-current");
      });
      prev.disabled = page === 1;
      next.disabled = page === total;
      counter.textContent = "PAGE " + format(page) + " / " + format(total);
      status.textContent = "Showing posts " + (first + 1) + "–" + end + " of " + cards.length;
      if (changed && moveFocus) {
        const title = cards[first].querySelector("h2 a");
        if (title) title.focus({preventScroll:true});
        cards[first].scrollIntoView({block:"start"});
      }
    }
    controls.append(prev, ...numbers, next);
    nav.append(header, controls, status);
    feed.append(nav);
    select(1, false);
  }
  document.querySelectorAll("main.h-feed").forEach(init);
})();
