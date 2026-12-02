// ======================================================
// SCHMOOKEY SITE MAIN SCRIPT
// Static multi-page version
// Includes:
// - Reading counter
// - More Posts (temp related posts)
// - Latest updates
// - Combined activity feed
// - Smart dates
// - Webmentions
// - ListenBrainz widgets
// ======================================================

/* =====================================================
   SECTION 01: HELPERS
===================================================== */

function escapeHTML(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatFeedDate(dateString) {
  const date = new Date(dateString);
  if (isNaN(date)) return "Unknown date";

  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

function sortByNewest(items = []) {
  return [...items].sort((a, b) => new Date(b.date) - new Date(a.date));
}

function getFirstExistingElement(ids = []) {
  for (const id of ids) {
    const el = document.getElementById(id);
    if (el) return el;
  }
  return null;
}

function safeHttpUrl(value) {
  if (typeof value !== "string" || !value.trim()) return "";

  try {
    const url = new URL(value.trim(), window.location.href);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    if (url.username || url.password) return "";
    // Only the site's own origin may use HTTP (for local development).
    // External resources and links must use HTTPS.
    if (url.origin !== window.location.origin && url.protocol !== "https:") return "";
    return url.origin === window.location.origin
      ? `${url.pathname}${url.search}${url.hash}`
      : url.href;
  } catch {
    return "";
  }
}

async function fetchJSON(path) {
  const res = await fetch(path, { cache: "no-store" });

  if (!res.ok) {
    throw new Error(`Failed to load ${path} (${res.status})`);
  }

  return res.json();
}

function safeArray(data) {
  return Array.isArray(data) ? data : [];
}

/* =====================================================
   SECTION 02: DATA NORMALISERS
===================================================== */

function normaliseActivityItem(item) {
  if (!item || !item.url || !item.date) return null;

  const parsedDate = new Date(item.date);
  if (isNaN(parsedDate)) return null;

  const safeUrl = safeHttpUrl(item.url);
  if (!safeUrl) return null;

  return {
    type: item.type || "update",
    title: item.title || "Untitled update",
    url: safeUrl,
    date: parsedDate.toISOString(),
    summary: item.summary || "",
    readingTime: item.readingTime || null
  };
}

function normalisePostItem(item) {
  if (!item || !item.url || !item.date) return null;

  const parsedDate = new Date(item.date);
  if (isNaN(parsedDate)) return null;

  const safeUrl = safeHttpUrl(item.url);
  if (!safeUrl) return null;

  return {
    title: item.title || "Untitled post",
    url: safeUrl,
    date: parsedDate.toISOString(),
    summary: item.summary || "",
    readingTime: item.readingTime || null,
    section: item.section || "post",
    tags: safeArray(item.tags)
  };
}

/* =====================================================
   SECTION 03: SITE DATA LOADERS + CACHE
===================================================== */

let SITE_DATA_CACHE = null;
let POSTS_CACHE = null;
let UPDATES_CACHE = null;

async function loadPostsData() {
  if (POSTS_CACHE) return POSTS_CACHE;

  try {
    const posts = await fetchJSON("/assets/data/posts.json");
    POSTS_CACHE = safeArray(posts).map(normalisePostItem).filter(Boolean);
    return POSTS_CACHE;
  } catch (err) {
    console.warn("Posts data error:", err);
    POSTS_CACHE = [];
    return POSTS_CACHE;
  }
}

async function loadUpdatesData() {
  if (UPDATES_CACHE) return UPDATES_CACHE;

  try {
    const updates = await fetchJSON("/assets/data/site-updates.json");
    UPDATES_CACHE = safeArray(updates).map(normaliseActivityItem).filter(Boolean);
    return UPDATES_CACHE;
  } catch (err) {
    console.warn("Updates data error:", err);
    UPDATES_CACHE = [];
    return UPDATES_CACHE;
  }
}

async function loadSiteData() {
  if (SITE_DATA_CACHE) return SITE_DATA_CACHE;

  try {
    const [updates, posts] = await Promise.all([
      loadUpdatesData(),
      loadPostsData()
    ]);

    const postUpdates = posts.map(post => ({
      type: (Array.isArray(post.tags) && String(post.tags[0] || "").trim()) || "blog",
      title: post.title,
      url: post.url,
      date: post.date,
      summary: post.summary || `Reading time: ${post.readingTime || 1} min read.`,
      readingTime: post.readingTime || null
    }));

    SITE_DATA_CACHE = [...updates, ...postUpdates]
      .map(normaliseActivityItem)
      .filter(Boolean);

    return SITE_DATA_CACHE;
  } catch (err) {
    console.warn("Site data error:", err);
    SITE_DATA_CACHE = [];
    return SITE_DATA_CACHE;
  }
}

/* =====================================================
   SECTION 04: COMBINED ACTIVITY FEED
   Expected container IDs:
   - site-updates
   - activity-feed
===================================================== */

async function loadActivityFeed() {
  const container = getFirstExistingElement([
    "site-updates",
    "activity-feed"
  ]);

  if (!container) return;

  try {
    const updates = await loadSiteData();
    const isHomeFeed = container.id === "site-updates";
    const ordered = sortByNewest(updates);
    const sorted = isHomeFeed ? ordered : ordered.slice(0, 10);

    if (!sorted.length) {
      container.innerHTML = "<p>No updates yet.</p>";
      return;
    }

    container.innerHTML = sorted.map(item => `
      <article class="activity-card ${escapeHTML(item.type)}">
        <h3>
          <a href="${escapeHTML(item.url)}">
            ${escapeHTML(item.title)}
          </a>
        </h3>
        <small>
          ${formatFeedDate(item.date)}
          • ${escapeHTML((item.type || "update").toUpperCase())}
        </small>
        <p>${escapeHTML(item.summary || "")}</p>
      </article>
    `).join("");
    if (isHomeFeed) {
      try { window.SCHMOOKEY_paginateUpdates?.(container); }
      catch (error) { console.warn("Latest updates pagination failed:", error); }
    }
  } catch (err) {
    console.warn("Feed failed:", err);
    container.innerHTML = "<p>Updates failed to load.</p>";
  }
}

/* =====================================================
   SECTION 05: MORE POSTS / TEMP RELATED POSTS
   Expected container IDs:
   - related-posts
   - recent-posts
   - recent-posts-list
===================================================== */

async function loadRecentPosts() {
  const container = getFirstExistingElement([
    "related-posts",
    "recent-posts",
    "recent-posts-list"
  ]);

  if (!container) return;

  try {
    const posts = await loadPostsData();
    const currentPath = window.location.pathname.replace(/\/index\.html$/, "/");

    const filtered = posts.filter(post => {
      const postPath = String(post.url || "").replace(/\/index\.html$/, "/");
      return postPath !== currentPath;
    });

    const sorted = sortByNewest(filtered).slice(0, 5);

    if (!sorted.length) {
      container.innerHTML = `<li class="related-entry">No posts yet.</li>`;
      return;
    }

    container.innerHTML = sorted.map(post => `
      <li class="related-entry">
        <h3>
          <a href="${escapeHTML(post.url)}">${escapeHTML(post.title)}</a>
        </h3>
        <small>${formatFeedDate(post.date)}</small>
      </li>
    `).join("");
  } catch (err) {
    console.warn("More posts failed:", err);
    container.innerHTML = `<li class="related-entry">More posts failed to load.</li>`;
  }
}

/* =====================================================
   SECTION 06: LATEST UPDATES
   Expected container IDs:
   - latest-updates
   - latest-updates-list
===================================================== */

async function loadLatestUpdates() {
  const container = getFirstExistingElement([
    "latest-updates",
    "latest-updates-list"
  ]);

  if (!container) return;

  try {
    const updates = await loadSiteData();
    const sorted = sortByNewest(updates).slice(0, 5);

    if (!sorted.length) {
      container.innerHTML = "<li>No updates yet.</li>";
      return;
    }

    container.innerHTML = sorted.map(update => `
      <li class="latest-update-item">
        <a href="${escapeHTML(update.url)}">${escapeHTML(update.title)}</a>
        <small>
          ${formatFeedDate(update.date)}
          • ${escapeHTML((update.type || "update").toUpperCase())}
        </small>
      </li>
    `).join("");
  } catch (err) {
    console.warn("Latest updates failed:", err);
    container.innerHTML = "<li>Latest updates failed to load.</li>";
  }
}

/* =====================================================
   SECTION 07: WEBRING SCRIPTS
===================================================== */

// Do not turn a data-src attribute into permission to execute arbitrary JS.
// The page currently uses only these providers; review this list if a ring changes.
const APPROVED_WEBRING_SCRIPTS = new Set([
  "https://dotcomboom.neocities.org/linux/ring.js",
  "https://cdring.neocities.org/cdring/onionring-variables.js",
  "https://cdring.neocities.org/cdring/onionring-widget.js"
]);

function safeApprovedScriptUrl(value) {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const url = new URL(value.trim(), window.location.href);
    if (url.username || url.password || url.search || url.hash) return "";
    // Our own JS assets may be added in the future without editing this list.
    if (url.origin === window.location.origin && /^\/assets\/js\/[a-zA-Z0-9_-]+\.js$/.test(url.pathname)) {
      return url.pathname;
    }
    return APPROVED_WEBRING_SCRIPTS.has(url.href) ? url.href : "";
  } catch {
    return "";
  }
}

function initWebringScripts() {
  document.querySelectorAll(".webring-script").forEach(container => {
    const src = safeApprovedScriptUrl(container.dataset.src || "");
    if (!src) return;

    // DOM comparison avoids injecting untrusted text into a CSS selector.
    if (Array.from(container.querySelectorAll("script[src]"))
      .some(script => script.getAttribute("src") === src)) return;

    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onerror = () => console.warn("Webring failed:", src);

    container.appendChild(script);
  });
}

/* =====================================================
   SECTION 08: SMART DATES
===================================================== */

function initSmartDates() {
  const now = new Date();

  document.querySelectorAll(".auto-date").forEach(el => {
    // A missing date must never appear to be a newly published entry.
    // YYYY-MM is supported for historical entries with unknown exact days.
    const raw = el.dataset.date || "";
    if (!/^\d{4}-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?$/.test(raw)) {
      el.textContent = "Date not recorded";
      return;
    }

    const iso = raw.length === 7 ? raw + "-01" : raw;
    const date = new Date(iso + "T00:00:00Z");
    if (isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) {
      el.textContent = "Date not recorded";
      return;
    }

    const formatted = date.toLocaleDateString("en-GB", {
      year: "numeric",
      month: "long",
      timeZone: "UTC"
    });

    const diffMonths =
      (now.getFullYear() - date.getUTCFullYear()) * 12 +
      (now.getMonth() - date.getUTCMonth());

    const timeAgo =
      diffMonths <= 0 ? "this month" :
      diffMonths === 1 ? "1 month ago" :
      diffMonths < 12 ? `${diffMonths} months ago` :
      `${Math.floor(diffMonths / 12)} year(s) ago`;

    el.textContent = `${formatted} (${timeAgo})`;
  });
}

/* =====================================================
   SECTION 09: WEBRING UNLOCK EFFECT
===================================================== */

window.triggerWebringUnlock = function () {
  const box = document.getElementById("webring-unlock");
  if (!box) return;

  box.classList.remove("show");
  void box.offsetWidth;
  box.classList.add("show");

  for (let i = 0; i < 18; i++) {
    const s = document.createElement("div");
    s.className = "sparkle";

    const x = (Math.random() - 0.5) * 200 + "px";
    const y = (Math.random() - 0.5) * 200 + "px";

    s.style.left = "50%";
    s.style.top = "50%";
    s.style.setProperty("--x", x);
    s.style.setProperty("--y", y);

    document.body.appendChild(s);
    setTimeout(() => s.remove(), 900);
  }
};

/* =====================================================
   SECTION 10: POST HUD
===================================================== */

function initPostHUD() {
  // HUD date and time are now written directly in the HTML.
  // No JS needed here.
}

/* =====================================================
   SECTION 11: READING TIME
   Expected output IDs:
   - reading-time
===================================================== */

function initReadingTime() {
  const content = document.querySelector(".e-content");
  const output = document.getElementById("reading-time");

  if (!content || !output) return;

  // Generated gallery labels and counters are controls, not article words.
  // Retain every original caption, including those on hidden slides.
  const countContent = content.querySelector?.("[data-carousel-ui]") ? content.cloneNode(true) : content;
  if (countContent !== content) {
    countContent.querySelectorAll("[data-carousel-ui]").forEach(node => node.remove());
  }
  const text = (countContent.textContent || "").trim();
  const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
  const minutes = Math.max(1, Math.round(words / 210));

  const wordCount = document.getElementById("word-count");
  if (wordCount) {
    output.textContent = minutes === 1 ? "1 min" : `${minutes} mins`;
    wordCount.textContent = words.toLocaleString("en-GB");
    return;
  }

  // Retain the combined display for older offline article drafts.
  output.textContent = `${minutes} min read · ${words.toLocaleString("en-GB")} ${words === 1 ? "word" : "words"}`;

  // Use the same emoji style as the comments and likes indicators.
  const pill = output.closest(".meta-pill");
  if (pill) {
    pill.querySelector(".reading-time-clock")?.remove();
    for (const node of Array.from(pill.childNodes)) {
      if (node === output) break;
      if (node.nodeType === Node.TEXT_NODE && node.textContent.includes("⏱")) {
        node.textContent = node.textContent.replace("⏱", "🕒");
        break;
      }
    }
  }
}

/* =====================================================
   SECTION 12: READING COUNTER / VISIT COUNTER
   Static-site safe local counter using localStorage.
   Expected output IDs:
   - reading-counter
   - read-count
   - visit-count
===================================================== */

function initReadingCounter() {
  const output = getFirstExistingElement([
    "reading-counter",
    "read-count",
    "visit-count"
  ]);

  if (!output) return;

  const pageKey = `schmookey-page-views:${window.location.pathname}`;
  let count = 0;

  try {
    count = parseInt(localStorage.getItem(pageKey) || "0", 10);
    count += 1;
    localStorage.setItem(pageKey, String(count));
  } catch (err) {
    console.warn("Reading counter unavailable:", err);
    return;
  }

  output.textContent = `${count} visit${count === 1 ? "" : "s"}`;
}

/* =====================================================
   SECTION 12B: WEBMENTIONS / FEDIVERSE REPLIES
   Expected output IDs:
   - comments-list
   - mention-count
   - wm-likes
   - wm-reposts
   - wm-replies
   - load-comments-btn
===================================================== */

// Original social threads are derived only from an article's own syndication
// metadata. Never fetch social APIs or use sharing/Bridgy publish endpoints.
function originalSocialThread(value) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.username || url.password ||
        url.port || url.search || url.hash) return null;
    if (url.hostname === "mastodon.social" &&
        /^\/@[A-Za-z0-9_.-]+\/\d+\/?$/.test(url.pathname)) {
      return { platform: "Mastodon", href: url.href };
    }
    if (url.hostname === "bsky.app" &&
        /^\/profile\/[A-Za-z0-9.:%_-]+\/post\/[A-Za-z0-9_-]+\/?$/.test(url.pathname)) {
      return { platform: "Bluesky", href: url.href };
    }
  } catch (_) { /* invalid or placeholder URL */ }
  return null;
}

function initOriginalSocialThreads() {
  const articles = document.querySelectorAll("article.post-container.h-entry");
  for (const article of articles) {
    const details = article.querySelector(".comments-panel .fediverse-details");
    if (!details) continue;

    const existing = new Map();
    for (const anchor of details.querySelectorAll("a[href]")) {
      if (anchor.closest("[hidden]")) continue;
      const thread = originalSocialThread(anchor.getAttribute("href"));
      if (thread && !existing.has(thread.platform)) existing.set(thread.platform, anchor);
    }

    const threads = new Map();
    for (const anchor of article.querySelectorAll("a.u-syndication[href]")) {
      const thread = originalSocialThread(anchor.getAttribute("href"));
      if (thread && !threads.has(thread.platform)) threads.set(thread.platform, thread);
    }

    if (!existing.size && !threads.size) continue;
    let row = details.querySelector(".original-thread-options");
    if (!row) {
      row = document.createElement("div");
      row.className = "comment-options original-thread-options";
      details.appendChild(row);
    }

    for (const platform of ["Mastodon", "Bluesky"]) {
      let link = existing.get(platform);
      const thread = threads.get(platform);
      if (!link && !thread) continue;
      if (!link) {
        link = document.createElement("a");
        // A convenience link, not a second syndication declaration.
        link.href = thread.href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
      }
      // Move older manually authored links rather than copying them, preserving
      // their href, microformat and rel attributes.
      const previous = link.parentElement;
      link.classList.add("fediverse-thread-link", "comment-button");
      link.textContent = "Reply on " + platform;
      row.appendChild(link);
      if (previous && previous !== row && previous.tagName === "P" &&
          previous.parentElement === details && !previous.childElementCount &&
          !previous.textContent.trim()) previous.remove();
    }
  }
}

function getWebmentionTarget() {
  const canonical = document.querySelector('link[rel="canonical"]')?.href;
  if (canonical) return canonical;

  const url = new URL(window.location.href);
  url.hash = "";
  url.search = "";

  if (!url.pathname.endsWith(".html")) {
    url.pathname = `${url.pathname.replace(/\/$/, "")}.html`;
  }

  return url.toString();
}

function initWebmentions(panel = null) {
  const container = panel ? panel.querySelector("[data-wm-comments]") : document.getElementById("comments-list");
  const likesEl = panel ? panel.querySelector("[data-wm-likes]") : document.getElementById("wm-likes");
  const repostsEl = panel ? panel.querySelector("[data-wm-reposts]") : document.getElementById("wm-reposts");
  const repliesEl = panel ? panel.querySelector("[data-wm-replies]") : document.getElementById("wm-replies");
  const loadBtn = panel ? panel.querySelector("[data-wm-reload]") : document.getElementById("load-comments-btn");

  if (!container) return;

  let isLoading = false;

  function safeHTML(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatWebmentionDate(dateString) {
    if (!dateString) return "Unknown time";

    const date = new Date(dateString);
    if (isNaN(date.getTime())) return "Unknown time";

    const datePart = date.toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric"
    });

    const timePart = date.toLocaleTimeString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    });

    return `${datePart} • ${timePart}`;
  }

  function getTypeLabel(property) {
    if (property === "in-reply-to") return "REPLY";
    if (property === "like-of") return "LIKE";
    if (property === "repost-of") return "BOOST";
    return "SIGNAL";
  }

  function renderMentionItem(m) {
    const property = m["wm-property"] || "";
    const author = safeHTML(m.author?.name || "Unknown traveller");
    const authorUrl = safeHttpUrl(m.author?.url || "");
    const authorPhoto = safeHttpUrl(m.author?.photo || "");
    const url = safeHttpUrl(m.url || "");
    const published = m.published || m["wm-received"] || "";
    const timestamp = formatWebmentionDate(published);
    const typeLabel = getTypeLabel(property);

    const rawText =
      m.content?.text ||
      m.content?.html ||
      (property === "like-of"
        ? "Liked this post."
        : property === "repost-of"
        ? "Boosted this post."
        : "Replied to this post.");

    const content = safeHTML(rawText);

    const avatar = authorPhoto
      ? `
        <img
          class="reply-avatar"
          src="${safeHTML(authorPhoto)}"
          alt=""
          loading="lazy"
          decoding="async"
          referrerpolicy="no-referrer"
        >
      `
      : `
        <div class="reply-avatar reply-avatar-fallback" aria-hidden="true">
          ${safeHTML(author.charAt(0).toUpperCase())}
        </div>
      `;

    const authorNameHTML = authorUrl
      ? `<a href="${safeHTML(authorUrl)}" target="_blank" rel="noopener noreferrer">${author}</a>`
      : `<span>${author}</span>`;

    const mentionActionHTML = url
      ? `<a href="${safeHTML(url)}" target="_blank" rel="noopener noreferrer">Open transmission ↗</a>`
      : `<span>Original link unavailable</span>`;

    return `
      <article class="terminal-entry" data-type="${safeHTML(typeLabel.toLowerCase())}">
        <div class="terminal-entry-head">
          <div class="terminal-entry-avatar">
            ${avatar}
          </div>

          <div class="terminal-entry-meta">
            <p class="terminal-entry-author">${authorNameHTML}</p>
            <p class="terminal-entry-system">
              <span class="entry-type">${safeHTML(typeLabel)}</span>
              <span class="entry-separator">•</span>
              <time datetime="${safeHTML(String(published))}">${safeHTML(timestamp)}</time>
            </p>
          </div>
        </div>

        <div class="terminal-entry-body">
          <p>${content}</p>
        </div>

        <div class="terminal-entry-actions">
          ${mentionActionHTML}
        </div>
      </article>
    `;
  }

  async function loadWebmentions() {
    if (isLoading) return;
    isLoading = true;

    if (loadBtn) {
      loadBtn.disabled = true;
      loadBtn.setAttribute("aria-busy", "true");
    }

    container.innerHTML = `
      <div class="terminal-log-status">
        <p>Scanning Fediverse transmissions...</p>
      </div>
    `;

    try {
      const targetUrl = panel ? panel.dataset.noteTarget : getWebmentionTarget();
      const target = encodeURIComponent(targetUrl);

      console.log("Webmention target:", targetUrl);

      const res = await fetch(
        `https://webmention.io/api/mentions.jf2?target=${target}`
      );

      if (!res.ok) {
        throw new Error("Webmentions request failed");
      }

      const data = await res.json();
      const mentions = Array.isArray(data.children) ? data.children : [];

      const sortedMentions = [...mentions].sort((a, b) => {
        const aDate = new Date(a.published || a["wm-received"] || 0).getTime();
        const bDate = new Date(b.published || b["wm-received"] || 0).getTime();
        return bDate - aDate;
      });

      const visibleMentions = sortedMentions.filter(m => {
        const property = m["wm-property"];
        return (
          property === "in-reply-to" ||
          property === "repost-of" ||
          property === "like-of"
        );
      });

      let likes = 0;
      let reposts = 0;
      let replies = 0;

      visibleMentions.forEach(m => {
        const property = m["wm-property"];
        if (property === "like-of") likes++;
        if (property === "repost-of") reposts++;
        if (property === "in-reply-to") replies++;
      });

      if (likesEl) likesEl.textContent = String(likes);
      if (repostsEl) repostsEl.textContent = String(reposts);
      if (repliesEl) repliesEl.textContent = String(replies);

      if (!visibleMentions.length) {
        container.innerHTML = `
          <div class="terminal-log empty-terminal-log">
            <p>No transmissions received yet.</p>
          </div>
        `;
        return;
      }

      container.innerHTML = `
        <div class="terminal-log">
          ${visibleMentions.map(renderMentionItem).join("")}
        </div>
      `;
    } catch (error) {
      console.warn("Webmentions failed:", error);

      if (likesEl) likesEl.textContent = "0";
      if (repostsEl) repostsEl.textContent = "0";
      if (repliesEl) repliesEl.textContent = "0";

      container.innerHTML = `
        <div class="terminal-log error-terminal-log">
          <p>Transmission scan failed.</p>
        </div>
      `;
    } finally {
      isLoading = false;

      if (loadBtn) {
        loadBtn.disabled = false;
        loadBtn.removeAttribute("aria-busy");
      }
    }
  }

  if (loadBtn) {
    loadBtn.addEventListener("click", loadWebmentions);
  }

  loadWebmentions();
}

const startedNoteWebmentions = new WeakSet();

function initNoteWebmentions() {
  const panels = Array.from(document.querySelectorAll(".note-webmentions[data-note-target]"));
  function start(panel) {
    if (startedNoteWebmentions.has(panel)) return;
    startedNoteWebmentions.add(panel);
    initWebmentions(panel);
  }
  // Start the first visible cards immediately; do not depend entirely on the observer.
  panels.slice(0, 2).forEach(start);
  const remaining = panels.slice(2);
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        start(entry.target);
      }
    }, {rootMargin: "300px"});
    remaining.forEach(panel => {
      observer.observe(panel);
      const details = panel.querySelector("details");
      details?.addEventListener("toggle", () => {
        if (details.open) {
          observer.unobserve(panel);
          start(panel);
        }
      });
    });
  } else {
    remaining.forEach(start);
  }
}

/* =====================================================
   SECTION 13: LISTENBRAINZ WIDGET + ALBUM ART
   Prefer Cover Art Archive images linked to existing MusicBrainz
   identifiers; keep the ListenBrainz logo if art is unavailable.
   No personal API credentials are required.
===================================================== */

const LISTEN_COVER_FALLBACK = "/assets/images/listenbrainz_logo.png";
const LISTEN_MUSICBRAINZ_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function listenCoverCandidates(listen) {
  const meta = listen?.track_metadata || {};
  const mapping = meta.mbid_mapping || {};
  const submitted = meta.additional_info || {};
  const urls = [];

  // ListenBrainz supplies a specific image ID for some matched listens.
  const imageId = mapping.caa_id;
  const imageRelease = mapping.caa_release_mbid;
  if (LISTEN_MUSICBRAINZ_ID.test(String(imageRelease || "")) &&
      /^\d{1,16}$/.test(String(imageId ?? ""))) {
    urls.push(`https://coverartarchive.org/release/${imageRelease}/${imageId}-250.jpg`);
  }
  for (const id of [mapping.caa_release_mbid, mapping.release_mbid, submitted.release_mbid]) {
    if (LISTEN_MUSICBRAINZ_ID.test(String(id || ""))) {
      urls.push(`https://coverartarchive.org/release/${id}/front-250`);
    }
  }
  for (const id of [mapping.release_group_mbid, submitted.release_group_mbid]) {
    if (LISTEN_MUSICBRAINZ_ID.test(String(id || ""))) {
      urls.push(`https://coverartarchive.org/release-group/${id}/front-250`);
    }
  }
  return [...new Set(urls)];
}

function setListenCover(image, listen) {
  if (!image) return;
  const options = listenCoverCandidates(listen);
  const key = options.join("|");
  const release = listen?.track_metadata?.release_name || "the album";
  const artist = listen?.track_metadata?.artist_name || "the artist";
  // On a 30-second About refresh, do not reload the same artwork.
  if (image.dataset.listenCoverKey === key) return;
  image.dataset.listenCoverKey = key;
  image.referrerPolicy = "no-referrer";
  let nextIndex = 0;
  function tryNext() {
    if (nextIndex < options.length) {
      image.alt = `Album artwork for ${release} by ${artist}`;
      image.src = options[nextIndex++];
      return;
    }
    image.onerror = null;
    image.alt = "ListenBrainz logo (album artwork unavailable)";
    image.src = LISTEN_COVER_FALLBACK;
  }
  image.onerror = tryNext;
  tryNext();
}

function initListenBrainzWidget(username = "jon_cass") {
  const coverEl = document.getElementById("listen-cover");
  const trackEl = document.getElementById("listen-track");
  const artistEl = document.getElementById("listen-artist");
  const albumEl = document.getElementById("listen-album");
  const linkEl = document.getElementById("listen-link");

  if (!coverEl || !trackEl || !artistEl || !linkEl) return;

  const POLL_MS = 60000;
  const PROFILE_URL = `https://listenbrainz.org/user/${encodeURIComponent(username)}`;

  // Until the API responds, display the existing fallback artwork.
  coverEl.src = LISTEN_COVER_FALLBACK;
  coverEl.alt = "ListenBrainz logo";

  async function fetchListenJSON(url) {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error(`ListenBrainz request failed (${response.status})`);
    }

    return response.json();
  }

  async function getPlayingNow() {
    const url = `https://api.listenbrainz.org/1/user/${encodeURIComponent(username)}/playing-now`;
    const data = await fetchListenJSON(url);
    return data?.payload?.listens?.[0] || null;
  }

  async function getLatestListen() {
    const url = `https://api.listenbrainz.org/1/user/${encodeURIComponent(username)}/listens?count=1`;
    const data = await fetchListenJSON(url);
    return data?.payload?.listens?.[0] || null;
  }

  function renderText(listen, isNowPlaying) {
    const meta = listen?.track_metadata || {};
    const info = meta?.additional_info || {};

    const track = meta.track_name || "Unknown track";
    const artist = meta.artist_name || "Unknown artist";
    const album = meta.release_name || "Unknown release";

    trackEl.textContent = track;
    artistEl.textContent = artist;

    if (albumEl) {
      albumEl.textContent = album;
    }

    linkEl.href = PROFILE_URL;
    linkEl.textContent = isNowPlaying
      ? "ListenBrainz · Live"
      : "ListenBrainz";

    if (info.recording_mbid) {
      linkEl.href = `https://listenbrainz.org/player/?recording_mbids=${encodeURIComponent(info.recording_mbid)}`;
    }
  }

  let updateInProgress = false;
  let lastGoodListen = false;

  async function updateWidget() {
    if (document.hidden || updateInProgress) return;
    updateInProgress = true;

    try {
      const playingNow = await getPlayingNow().catch(() => null);
      const listen = playingNow || await getLatestListen();
      const isNowPlaying = Boolean(playingNow);

      if (!listen) {
        trackEl.textContent = "No listens found";
        artistEl.textContent = "";
        if (albumEl) albumEl.textContent = "";

        linkEl.href = PROFILE_URL;
        linkEl.textContent = "ListenBrainz";
        setListenCover(coverEl, null);
        return;
      }

      renderText(listen, isNowPlaying);
      setListenCover(coverEl, listen);
      lastGoodListen = true;

    } catch (error) {
      console.warn("ListenBrainz widget error:", error);
      // Keep the last successfully rendered track during transient API failures.
      if (!lastGoodListen) {
        trackEl.textContent = "ListenBrainz is temporarily unavailable";
        artistEl.textContent = "";
        if (albumEl) albumEl.textContent = "";
        setListenCover(coverEl, null);
        linkEl.href = PROFILE_URL;
        linkEl.textContent = "ListenBrainz";
      }
    } finally {
      updateInProgress = false;
    }
  }

  updateWidget();
  setInterval(updateWidget, POLL_MS);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) updateWidget();
  });
}
/* =====================================================
   SECTION 14: LISTENING JOURNAL
   Expected IDs:
   - listening-log
   - listening-count
===================================================== */

async function loadListeningJournal(username, limit = 100) {
  const container = document.getElementById("listening-log");
  const countEl = document.getElementById("listening-count");

  if (!container) return;

  const configuredLimit = Number(container.dataset?.journalLimit);
  if (Number.isInteger(configuredLimit) && configuredLimit > 0 && configuredLimit <= 100) limit = configuredLimit;
  const includeRepeats = container.dataset?.includeRepeats === "true";
  const url = `https://api.listenbrainz.org/1/user/${encodeURIComponent(username)}/listens?count=${limit}`;

  // A journal load must not hang indefinitely or require a full-page refresh.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: controller.signal
    });

    if (!response.ok) {
      throw new Error(`ListenBrainz request failed (${response.status})`);
    }

    const data = await response.json();
    const listens = Array.isArray(data?.payload?.listens) ? data.payload.listens : [];

    if (!listens.length) {
      container.innerHTML = `<p class="listening-status">No recent listens found.</p>`;
      if (countEl) countEl.textContent = "0 ENTRIES";
      return;
    }

    const seen = new Set();
    const uniqueListens = [];

    for (const listen of listens.slice(0, limit)) {
      const track = (listen.track_metadata?.track_name || "Unknown track").trim();
      const artist = (listen.track_metadata?.artist_name || "Unknown artist").trim();
      const release = (listen.track_metadata?.release_name || "").trim();

      const key = `${track}::${artist}::${release}`.toLowerCase();

      if (includeRepeats || !seen.has(key)) {
        seen.add(key);
        uniqueListens.push(listen);
      }
    }

    if (countEl) {
      countEl.textContent = `${uniqueListens.length} ${includeRepeats ? "RECENT LISTENS" : "UNIQUE ENTRIES"}`;
    }

    const grouped = {};
    const renderedCoverListens = [];

    for (const listen of uniqueListens) {
      const listenedAt = listen.listened_at
        ? new Date(listen.listened_at * 1000)
        : null;

      const groupLabel =
        listenedAt && !isNaN(listenedAt.getTime())
          ? listenedAt.toLocaleDateString("en-GB", {
              day: "numeric",
              month: "short",
              year: "numeric"
            })
          : "Unknown Date";

      if (!grouped[groupLabel]) {
        grouped[groupLabel] = [];
      }

      grouped[groupLabel].push(listen);
    }

    const sortedGroups = Object.entries(grouped).sort((a, b) => {
      const aDate = new Date(a[1][0]?.listened_at ? a[1][0].listened_at * 1000 : 0).getTime();
      const bDate = new Date(b[1][0]?.listened_at ? b[1][0].listened_at * 1000 : 0).getTime();
      return bDate - aDate;
    });

    const html = sortedGroups.map(([dateLabel, entries]) => {
      const sortedEntries = [...entries].sort((a, b) => {
        const aTime = a.listened_at || 0;
        const bTime = b.listened_at || 0;
        return bTime - aTime;
      });

      const entriesHtml = sortedEntries.map(listen => {
        const track = listen.track_metadata?.track_name || "Unknown track";
        const artist = listen.track_metadata?.artist_name || "Unknown artist";
        const release = listen.track_metadata?.release_name || "Unknown release";

        const listenedAt = listen.listened_at
          ? new Date(listen.listened_at * 1000)
          : null;

        const timeFormatted =
          listenedAt && !isNaN(listenedAt.getTime())
            ? listenedAt.toLocaleTimeString("en-GB", {
                hour: "2-digit",
                minute: "2-digit"
              })
            : "Unknown time";

        renderedCoverListens.push(listen);
        return `
          <article class="listen-entry">
            <div class="listen-entry-content">
              <img class="listen-entry-cover" src="/assets/images/listenbrainz_logo.png"
                   alt="ListenBrainz logo" loading="lazy" referrerpolicy="no-referrer">
              <div class="listen-entry-details">
                <div class="listen-entry-header">
                  <h3 class="listen-entry-title">${escapeHTML(track)}</h3>
                  <span class="listen-entry-time">${escapeHTML(timeFormatted)}</span>
                </div>
                <div class="listen-entry-meta">
                  <span><strong class="listen-label">Artist:</strong> ${escapeHTML(artist)}</span>
                  <span><strong class="listen-label">Release:</strong> ${escapeHTML(release)}</span>
                </div>
              </div>
            </div>
          </article>
        `;
      }).join("");

      return `
        <section class="listen-day-group">
          <h2 class="listen-day-heading">${escapeHTML(dateLabel)}</h2>
          <div class="listen-day-entries">
            ${entriesHtml}
          </div>
        </section>
      `;
    }).join("");

    container.innerHTML = html;
    // Lazy image loading keeps the journal usable when the archive is slow.
    container.querySelectorAll(".listen-entry-cover").forEach((image, index) => {
      setListenCover(image, renderedCoverListens[index]);
    });
  } catch (error) {
    console.warn("Listening journal error:", error);
    // Render a retry action rather than permanently leaving an error message.
    // Use a DOM-created button; never insert API text as executable markup.
    container.replaceChildren();
    const message = document.createElement("p");
    message.className = "listening-status";
    message.textContent = "ListenBrainz is temporarily unavailable.";
    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "listening-retry";
    retry.textContent = "Retry loading";
    retry.addEventListener("click", () => {
      container.textContent = "Loading listening journal…";
      if (countEl) countEl.textContent = "LOADING...";
      loadListeningJournal(username, limit);
    }, { once: true });
    message.append(" ", retry);
    container.appendChild(message);
    if (countEl) countEl.textContent = "UNAVAILABLE";
  } finally {
    clearTimeout(timeout);
  }
}

/* =====================================================
   SECTION 15: PAGE INITIALISER
===================================================== */

function initPage() {
  try { initOriginalSocialThreads(); }
  catch (error) { console.warn("Original social thread initialisation error:", error); }

  // Start independent music widgets before unrelated page features.
  // An exception in another widget must not prevent ListenBrainz from loading.
  try { initListenBrainzWidget("jon_cass"); }
  catch (error) { console.warn("ListenBrainz initialisation error:", error); }
  try { loadListeningJournal("jon_cass", 100); }
  catch (error) { console.warn("Listening journal initialisation error:", error); }

  try { initNoteWebmentions(); }
  catch (error) { console.warn("Note Webmention initialisation error:", error); }

  initWebringScripts();
  initSmartDates();
  initPostHUD();
  initReadingTime();
  initReadingCounter();
  initWebmentions();

  loadActivityFeed();
  loadRecentPosts();
  loadLatestUpdates();
}

document.addEventListener("DOMContentLoaded", () => {
  console.log("MAIN.JS LOADED");
  initPage();
});

window.SCHMOOKEY_initPage = initPage;

/* =====================================================
   BOOKWYRM / NOW READING (LOCAL JSON VERSION)
===================================================== */

(async function () {
  const isAboutPage =
    window.location.pathname === "/about" ||
    window.location.pathname === "/about/" ||
    window.location.pathname.endsWith("/about.html");

  if (!isAboutPage) return;

  const widget = document.getElementById("bookwyrm-now-reading");
  if (!widget) return;

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, m => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[m]));
  }

  try {
    const response = await fetch("/assets/data/now-reading.json", {
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error(`Could not load local reading data (${response.status})`);
    }

    const book = await response.json();

    if (!book || !book.title) {
      widget.innerHTML = `
        <p class="bookwyrm-status">No current read found.</p>
      `;
      return;
    }

    const bookLink = safeHttpUrl(book.link) || "https://bookwyrm.social/";
    const bookCover = safeHttpUrl(book.cover || "");

    widget.innerHTML = `
      ${bookCover ? `
        <img
          class="bookwyrm-cover"
          src="${escapeHtml(bookCover)}"
          alt="Cover of ${escapeHtml(book.title)}"
          loading="lazy"
        >
      ` : ""}
      <div class="bookwyrm-info">
        <p class="bookwyrm-label">CURRENTLY READING</p>
        <h3 class="bookwyrm-title">
          <a href="${escapeHtml(bookLink)}" rel="noopener noreferrer">
            ${escapeHtml(book.title)}
          </a>
        </h3>
        ${book.author ? `<p class="bookwyrm-author">by ${escapeHtml(book.author)}</p>` : ""}
        ${book.updated ? `<p class="bookwyrm-date">Updated: ${escapeHtml(book.updated)}</p>` : ""}
      </div>
    `;
  } catch (error) {
    console.error("BookWyrm widget error:", error);
    widget.innerHTML = `
      <p class="bookwyrm-status">Couldn’t load reading data right now.</p>
      <p class="bookwyrm-status">${escapeHtml(error.message || "Unknown error")}</p>
    `;
  }
})();

/* =====================================================
   TRAKT / CURRENTLY WATCHING
===================================================== */

(async function () {
  const isAboutPage =
    window.location.pathname === "/about" ||
    window.location.pathname === "/about/" ||
    window.location.pathname.endsWith("/about.html");

  if (!isAboutPage) return;

  const widget = document.getElementById("trakt-widget");
  if (!widget) return;

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, m => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[m]));
  }

  try {
    const response = await fetch("/assets/data/last-watched.json", {
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error(`Could not load Trakt data (${response.status})`);
    }

    const item = await response.json();

    if (!item || !item.title) {
      widget.innerHTML = `
        <p class="trakt-status">Nothing currently watching.</p>
      `;
      return;
    }

    const metaParts = [];

    if (item.season) metaParts.push(`Season ${item.season}`);
    if (item.type) metaParts.push(item.type);
    if (item.year) metaParts.push(String(item.year));

    const traktLink = safeHttpUrl(item.link) || "https://trakt.tv/";
    const traktCover = safeHttpUrl(item.cover || "");

    widget.innerHTML = `
      ${traktCover ? `
        <img
          class="trakt-cover"
          src="${escapeHtml(traktCover)}"
          alt="Poster for ${escapeHtml(item.title)}"
          loading="lazy"
        >
      ` : ""}
      <div class="trakt-info">
        <p class="trakt-label">CURRENTLY WATCHING</p>
        <h3 class="trakt-title">
          <a href="${escapeHtml(traktLink)}" rel="noopener noreferrer">
            ${escapeHtml(item.title)}
          </a>
        </h3>
        ${metaParts.length ? `<p class="trakt-meta">${escapeHtml(metaParts.join(" • "))}</p>` : ""}
        ${item.updated ? `<p class="trakt-date">Updated: ${escapeHtml(item.updated)}</p>` : ""}
      </div>
    `;
  } catch (error) {
    console.error("Trakt widget error:", error);
    widget.innerHTML = `
      <p class="trakt-status">Couldn’t load Trakt data right now.</p>
      <p class="trakt-status">${escapeHtml(error.message || "Unknown error")}</p>
    `;
  }
})();



/* =====================================================
   ABOUT: COPY 88x31 BADGE MARKUP
   Clipboard API on HTTPS, with a selection fallback.
===================================================== */
(function setupCopySiteButton() {
  const copyButton = document.getElementById("copy-site-button");
  const codeField = document.getElementById("site-button-code");
  const status = document.getElementById("copy-site-button-status");
  if (!copyButton || !codeField || !status) return;

  copyButton.addEventListener("click", async () => {
    const code = codeField.value.trim();
    let copied = false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try {
        await navigator.clipboard.writeText(code);
        copied = true;
      } catch (error) {
        // Permissions and non-secure contexts can prevent clipboard writes.
      }
    }
    if (!copied) {
      codeField.focus();
      codeField.select();
      try {
        copied = document.execCommand("copy");
      } catch (error) {
        copied = false;
      }
      codeField.setSelectionRange(0, 0);
    }
    status.textContent = copied
      ? "Copied! You can paste the HTML into your own site."
      : "Could not copy automatically. Select the code and copy it manually.";
  });
})();


// Site search is a separate, dependency-free module. It creates the left
// sidebar form without altering existing HTML layouts or IndieWeb metadata.
(function loadLocalSiteSearch() {
  if (document.querySelector('script[data-schmookey-search]')) return;
  const script = document.createElement("script");
  script.src = "/assets/js/site-search.js";
  script.dataset.schmookeySearch = "true";
  document.head.appendChild(script);
})();

// Optional site-wide SNES theme — separate from legacy body.light rules.
// All ordinary pages already load main.js; do not alter their existing HTML.
(function loadSchmookeyTheme() {
  if (document.querySelector('script[data-schmookey-theme-script]')) return;
  const script = document.createElement("script");
  script.src = "/assets/js/site-theme.js";
  script.dataset.schmookeyThemeScript = "true";
  document.head.appendChild(script);
})();

// Optional image galleries: load local component assets only when requested
// by article markup. Keep the figures visible if CSS or JS cannot load.
(function loadImageCarousel() {
  function load() {
    if (!document.querySelector(".image-carousel") ||
        document.querySelector("link[data-image-carousel]")) return;
    const style = document.createElement("link");
    style.rel = "stylesheet";
    style.href = "/assets/css/image-carousel.css";
    style.setAttribute("data-image-carousel", "");
    style.onload = () => {
      if (document.querySelector("script[data-image-carousel]")) return;
      const script = document.createElement("script");
      script.src = "/assets/js/image-carousel.js";
      script.setAttribute("data-image-carousel", "");
      document.head.appendChild(script);
    };
    document.head.appendChild(style);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", load, {once:true});
  else load();
})();
