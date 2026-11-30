 // ======================================================
 // SCHMOOKEY ARCHIVE SCRIPT
 // Handles archive pages using posts.json
 // First-tag category filters; the archive includes all published articles.
 // ======================================================

function escapeHTML(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

// Only allow links to local blog or music articles.
// Supports standard .html filenames and extensionless
// filenames containing URL-encoded spaces (%20).
function safeArchivePostUrl(value) {
  if (typeof value !== "string") return "";

  const raw = value.trim();

  if (!raw.startsWith("/") || raw.startsWith("//")) {
    return "";
  }

  try {
    const url = new URL(raw, window.location.origin);

    if (
      url.origin !== window.location.origin ||
      url.search ||
      url.hash
    ) {
      return "";
    }

    const validPostPath =
      /^\/(blog|music)\/posts\/(?:[a-zA-Z0-9_-]|%20)+(?:\.html)?$/;

    if (!validPostPath.test(url.pathname)) {
      return "";
    }

    return url.pathname;
  } catch {
    return "";
  }
}

function formatArchiveDate(dateString) {
  const date = new Date(dateString);

  if (isNaN(date.getTime())) {
    return "Unknown date";
  }

  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric"
  });
}

function normaliseArchivePost(post) {
  if (!post || !post.url || !post.date) {
    return null;
  }

  const safeUrl = safeArchivePostUrl(post.url);

  if (!safeUrl) {
    return null;
  }

  const parsedDate = new Date(post.date);

  if (isNaN(parsedDate.getTime())) {
    return null;
  }

  return {
    title: post.title || "Untitled post",
    url: safeUrl,
    date: parsedDate.toISOString(),
    readingTime: Number(post.readingTime || 1),
    category: (Array.isArray(post.tags) && typeof post.tags[0] === "string" && post.tags[0].trim().toLowerCase()) || "blog",
    tags: Array.isArray(post.tags) ? post.tags : [],
    // posts.json publishes a cardBlurb; retain older summary metadata as fallback.
    summary: post.cardBlurb || post.summary || ""
  };
}

async function loadArchive() {
  const container = document.getElementById("archive-list");

  if (!container) return;

  const filters = document.getElementById("archive-category-filters");
  const status = document.getElementById("archive-category-status");
  const address = new URL(window.location.href || window.location.origin);
  const requested = (address.searchParams.get("category") || "").trim().toLowerCase();

  try {
    const res = await fetch("/assets/data/posts.json", {
      cache: "no-store"
    });

    if (!res.ok) {
      throw new Error("Posts failed to load");
    }

    const rawPosts = await res.json();

    const posts = Array.isArray(rawPosts)
      ? rawPosts.map(normaliseArchivePost).filter(Boolean)
      : [];

    posts.sort((a, b) => new Date(b.date) - new Date(a.date));
    const categories = [...new Set(posts.map(post => post.category))].sort((a, b) => a.localeCompare(b, "en-GB"));
    const options = ["", ...categories];
    let selected = categories.includes(requested) ? requested : "";
    const buttons = [];

    function render() {
      container.innerHTML = "";
      const filteredPosts = posts.filter(post => !selected || post.category === selected);
      for (const button of buttons) {
        button.setAttribute("aria-pressed", String(button.dataset.category === selected));
      }
      if (status) status.textContent = `${filteredPosts.length} ${filteredPosts.length === 1 ? "article" : "articles"}`;
      if (!filteredPosts.length) {
        container.innerHTML = "<p>No posts found.</p>";
        return;
      }
      filteredPosts.forEach(post => {
      const el = document.createElement("article");
      el.className = "archive-entry h-entry";

      const formattedDate = formatArchiveDate(post.date);

      el.innerHTML = `
        <h2 class="p-name">
          <a class="u-url" href="${escapeHTML(post.url)}">
            ${escapeHTML(post.title)}
          </a>
        </h2>

        <time
          class="dt-published"
          datetime="${escapeHTML(post.date)}">
          ${escapeHTML(formattedDate)}
        </time>

        <small class="archive-category">${escapeHTML(post.category.toUpperCase())}</small>

        <span class="reading-time">
          ⏱ ${escapeHTML(post.readingTime)} min read
        </span>

        ${post.summary ? `
          <p class="archive-summary">${escapeHTML(post.summary)}</p>
        ` : ""}

        ${post.tags.length ? `
          <p class="archive-tags">
            ${escapeHTML(post.tags.join(" • "))}
          </p>
        ` : ""}
      `;

      container.appendChild(el);
      });
    }

    if (filters) {
      filters.innerHTML = "";
      for (const category of options) {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.category = category;
        button.textContent = category ? category.toUpperCase() : "ALL";
        button.setAttribute("aria-controls", "archive-list");
        button.addEventListener("click", () => {
          selected = category;
          if (selected) address.searchParams.set("category", selected);
          else address.searchParams.delete("category");
          try { window.history.replaceState(null, "", address); } catch (_) { /* filtering still works */ }
          render();
        });
        filters.appendChild(button);
        buttons.push(button);
      }
      filters.hidden = false;
    }
    render();

  } catch (err) {
    console.warn("Archive failed:", err);

    container.innerHTML =
      "<p>Archive failed to load.</p>";
  }
}

document.addEventListener("DOMContentLoaded", loadArchive);
