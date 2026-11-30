"use strict";
const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const path = require("node:path");
const root = path.join(__dirname, "..");
const origin = "https://schmookey.xyz";
const location = {origin, href: origin + "/blog-archive.html", pathname: "/blog-archive.html"};

function testArchiveLinks() {
  const src = fs.readFileSync(path.join(root, "assets/js/archive.js"), "utf8");
  const ctx = vm.createContext({window: {location}, document: {addEventListener() {}}, URL, Date});
  vm.runInContext(src, ctx);
  const safe = ctx.safeArchivePostUrl;
  for (const url of ["/blog/posts/post1.html", "/blog/posts/august_updates.html", "/music/posts/listenbrainz.html"]) {
    assert.equal(safe(url), url);
  }
  for (const url of ["javascript:alert(1)", "data:text/html,bad", "//evil.example/blog/posts/post1.html", "https://evil.example/blog/posts/post1.html", "/blog/posts/../../evil.html", "/blog/posts/post1.html?x=1", "/blog/posts/post1.html#bad", "/not-our-article.html", " /blog/posts/post1.html%0a"]) {
    assert.equal(safe(url), "", `rejected: ${url}`);
  }
  assert.equal(ctx.normaliseArchivePost({url: "javascript:alert(1)",date: "2026-01-01"}), null);
  assert.equal(ctx.normaliseArchivePost({url: "/blog/posts/post1.html",date: "2026-01-01",title:"Safe"}).url, "/blog/posts/post1.html");
}

function testMainHelpers() {
  const src = fs.readFileSync(path.join(root, "assets/js/main.js"), "utf8");
  // Only run the helper definitions and script-allowlist functions, not browser initialisation.
  const first = src.slice(0, src.indexOf("/* =====================================================\n   SECTION 02"));
  const scripts = src.slice(src.indexOf("// Do not turn a data-src"), src.indexOf("/* =====================================================\n   SECTION 08"));
  const ctx = vm.createContext({window: {location}, document: {}, URL, Set, Array, String});
  vm.runInContext(first + "\n" + scripts, ctx);
  assert.equal(ctx.safeHttpUrl("https://trakt.tv/something"), "https://trakt.tv/something");
  assert.equal(ctx.safeHttpUrl("/about.html"), "/about.html");
  assert.equal(ctx.safeHttpUrl("javascript:alert(1)"), "");
  assert.equal(ctx.safeHttpUrl("http://evil.example/"), "");
  assert.equal(ctx.safeHttpUrl("https://u:p@evil.example/"), "");
  assert.equal(ctx.safeApprovedScriptUrl("https://cdring.neocities.org/cdring/onionring-widget.js"), "https://cdring.neocities.org/cdring/onionring-widget.js");
  assert.equal(ctx.safeApprovedScriptUrl("/assets/js/main.js"), "/assets/js/main.js");
  assert.equal(ctx.safeApprovedScriptUrl("https://evil.example/script.js"), "");
  assert.equal(ctx.safeApprovedScriptUrl("https://cdring.neocities.org/malicious.js"), "");
  assert.equal(ctx.safeApprovedScriptUrl("https://cdring.neocities.org/cdring/onionring-widget.js?surprise=1"), "");
}

function testOriginalSocialThreads() {
  const source = fs.readFileSync(path.join(root, "assets/js/main.js"), "utf8");
  const code = source.slice(source.indexOf("function originalSocialThread("),
    source.indexOf("function getWebmentionTarget("));
  const mastodon = "https://mastodon.social/@schmookey/117695627152107862";
  const bluesky = "https://bsky.app/profile/did:plc:3dzh2wizpbqloeul6yluktfa/post/3n3ffj2il3c2v";
  function element(tag) {
    const node = { tagName: tag.toUpperCase(), children: [], className: "", textContent: "",
      parentElement: null, href: "", getAttribute() { return this.href; },
      closest() { return this.hidden ? {} : null; },
      get childElementCount() { return this.children.length; },
      appendChild(child) {
        child.remove();
        this.children.push(child);
        child.parentElement = this;
      },
      remove() {
        if (this.parentElement) {
          const siblings = this.parentElement.children;
          siblings.splice(siblings.indexOf(this), 1);
          this.parentElement = null;
        }
      }
    };
    node.classList = { add(...names) {
      node.className = [...new Set([...node.className.split(/\s+/).filter(Boolean), ...names])].join(" ");
    }};
    return node;
  }
  function anchor(href, hidden = false) {
    return Object.assign(element("a"), {href, hidden});
  }
  function article(metadata, existing = [], hasDetails = true) {
    const details = element("details");
    const findLinks = node => node.children.flatMap(child =>
      child.tagName === "A" ? [child] : findLinks(child));
    details.querySelectorAll = () => findLinks(details);
    details.querySelector = () => details.children.find(node => node.className.includes("original-thread-options"));
    const legacy = existing.map(url => Object.assign(anchor(url), {className: "u-syndication fediverse-thread-link", rel: "syndication"}));
    for (const link of legacy) {
      const p = element("p");
      p.appendChild(link);
      details.appendChild(p);
    }
    return {
      details, legacy,
      get links() { return findLinks(details); },
      querySelector: () => hasDetails ? details : null,
      querySelectorAll: () => metadata.map(url => anchor(url, true))
    };
  }
  const newer = article([mastodon, bluesky, mastodon]);
  const older = article([mastodon, bluesky], [mastodon]);
  const unsyndicated = article(["MASTODON-STATUS-URL", "https://brid.gy/publish/mastodon"]);
  const mastodonOnly = article([mastodon]);
  const blueskyOnly = article([bluesky]);
  const manualOnly = article([mastodon], [mastodon]);
  const missingDetails = article([mastodon, bluesky], [], false);
  const ctx = vm.createContext({
    URL,
    document: {
      querySelectorAll: () => [newer, older, unsyndicated, mastodonOnly, blueskyOnly, manualOnly, missingDetails],
      createElement: element
    }
  });
  vm.runInContext(code, ctx);
  for (const value of [
    "javascript:alert(1)", "http://mastodon.social/@schmookey/123",
    "https://mastodon.social.evil.example/@schmookey/123",
    "https://user:pass@mastodon.social/@schmookey/123",
    "https://mastodon.social/@schmookey", "https://mastodon.social/@schmookey/123?x=1",
    "https://bsky.app/profile/schmookey.xyz", "https://brid.gy/publish/bluesky",
    "BLUESKY-POST-URL", "/blog/posts/post1.html"
  ]) assert.equal(ctx.originalSocialThread(value), null, value);
  assert.equal(ctx.originalSocialThread("https://bsky.app/profile/schmookey.xyz/post/3msvvtjve7k2m").platform, "Bluesky");
  ctx.initOriginalSocialThreads();
  assert.deepEqual(newer.links.map(a => a.href), [mastodon, bluesky]);
  assert.deepEqual(newer.links.map(a => a.textContent), ["Reply on Mastodon", "Reply on Bluesky"]);
  assert.deepEqual(older.links.map(a => a.href), [mastodon, bluesky]);
  assert.equal(older.links[0], older.legacy[0], "existing node preserved");
  assert.deepEqual(older.links.map(a => a.textContent), ["Reply on Mastodon", "Reply on Bluesky"]);
  assert.equal(older.links[0].rel, "syndication");
  assert.equal(older.details.children.length, 1, "empty old paragraph removed");
  assert.equal(newer.details.children.length, 1);
  assert.equal(newer.details.children[0].className, "comment-options original-thread-options");
  assert.equal(newer.details.children[0].children.length, 2);
  assert.equal(unsyndicated.details.children.length, 0, "no empty button row");
  assert.equal(unsyndicated.links.length, 0);
  assert.equal(missingDetails.links.length, 0);
  assert.deepEqual(mastodonOnly.links.map(a => a.href), [mastodon]);
  assert.equal(mastodonOnly.links[0].textContent, "Reply on Mastodon");
  assert.deepEqual(blueskyOnly.links.map(a => a.href), [bluesky]);
  assert.equal(blueskyOnly.links[0].textContent, "Reply on Bluesky");
  assert.equal(manualOnly.links.length, 1);
  for (const a of newer.links) {
    assert.equal(a.className, "fediverse-thread-link comment-button");
    assert.equal(a.target, "_blank");
    assert.equal(a.rel, "noopener noreferrer");
  }
  ctx.initOriginalSocialThreads();
  assert.equal(newer.links.length, 2, "initialisation is idempotent");
  assert.equal(older.links.length, 2);
  assert.equal(older.details.children.length, 1);
  assert.equal(newer.details.children.length, 1);
  assert.ok(source.includes("try { initOriginalSocialThreads(); }"));
}

testArchiveLinks();
testMainHelpers();
testOriginalSocialThreads();
console.log("PASS: JavaScript URL and dynamic-script security tests");
