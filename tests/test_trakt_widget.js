"use strict";
const assert = require("node:assert/strict");
const widget = require("../assets/js/trakt-history.js");

assert.equal(widget.allowedLink("javascript:alert(1)"), "https://app.trakt.tv/profile/Pati3nt_Z3ro");
assert.equal(widget.allowedLink("https://evil.example/test"), "https://app.trakt.tv/profile/Pati3nt_Z3ro");
assert.equal(widget.allowedLink("https://trakt.tv/shows/the-sopranos"), "https://trakt.tv/shows/the-sopranos");
assert.equal(widget.allowedLink("https://trakt.tv.evil.example"), "https://app.trakt.tv/profile/Pati3nt_Z3ro");
assert.equal(widget.allowedPoster("javascript:alert(1)"), "");
assert.equal(widget.allowedPoster("https://evil.example/poster.jpg"), "");
assert.equal(widget.allowedPoster("/assets/images/trakt/the-sopranos.jpg"), "/assets/images/trakt/the-sopranos.jpg");
assert.equal(widget.allowedPoster("https://image.tmdb.org/t/p/w200/abc.jpg"), "https://image.tmdb.org/t/p/w200/abc.jpg");
assert.equal(widget.normalise({}), null);
assert.equal(widget.normalise({title:"<script>alert(1)</script>",type:"TV Show",season:1,episode_number:2}).title, "<script>alert(1)</script>");
assert.equal(widget.normalise({title:"Test",type:"Movie",watched_at:"2026-11-11T12:00:00Z"}).date.toISOString(), "2026-11-11T12:00:00.000Z");
assert.deepEqual(widget.snapshotEntries({generated_at:null,items:[{title:"Old sample",type:"TV Show"}]}), []);
assert.deepEqual(widget.snapshotEntries({generated_at:"",items:[{title:"Old sample",type:"TV Show"}]}), []);
const anchorTime = Date.parse("2026-11-19T18:35:00Z");
assert.equal(widget.localSnapshotIsFresh({generated_at:"2026-11-19T12:10:52+00:00"}, anchorTime), true);
assert.equal(widget.localSnapshotIsFresh({generated_at:"2026-11-12T22:19:00Z"}, anchorTime), false,
  "Old LOL-era local backup must never be presented as current");
assert.equal(widget.localSnapshotIsFresh({generated_at:""}, anchorTime), false);
assert.equal(widget.localSnapshotIsFresh({generated_at:null}, anchorTime), false);
assert.equal(widget.localSnapshotIsFresh({generated_at:"2026-11-20T12:10:52Z"}, anchorTime), false,
  "A future-dated backup cannot pass the freshness gate");

const recent = widget.snapshotEntries({generated_at:"2026-11-11T14:00:00Z",items:[{title:"New watch",type:"Movie"}]});
assert.equal(recent.length, 1);
assert.equal(recent[0].title, "New watch");
// Keep the About card aligned with the shared ListenBrainz/BookWyrm styles.
const fs = require("node:fs");
const path = require("node:path");
const about = fs.readFileSync(path.join(__dirname, "..", "about.html"), "utf8");
const css = fs.readFileSync(path.join(__dirname, "..", "assets/css/style.css"), "utf8");
assert.match(about, /id="trakt-latest-card"[\s\S]*class="media-card trakt-about-card trakt-pending"/);
assert.match(about, /class="media-label">Last Watched/);
assert.match(about, /class="media-title">Coming Soon/);
assert.match(css, /\.trakt-live-widget \.trakt-about-card \.media-title\s*\{\s*font-size: 12px/);
assert.match(css, /\.trakt-live-widget \.trakt-about-card \.media-label\s*\{\s*font-size: 11px/);

// Exercise live and unavailable compact cards; the journal gets no extra link.
global.document = {
  createElement(tag) {
    return {tag, className: "", children: [], append(...children) { this.children.push(...children); },
      setAttribute(name, value) { this[name] = value; }};
  }
};
try {
  const item = widget.normalise({title:"Example",type:"Movie",watched_at:"2026-11-11T12:00:00Z"});
  for (const card of [widget.renderCard(item,true),widget.pendingNotice(true)]) {
    const meta = card.children.find(node => node.className === "media-meta");
    const status = meta.children.at(-1);
    assert.equal(status.className,"media-status");
    assert.equal(status.children.length,1);
    assert.equal(status.children[0].textContent,"Trakt History");
    assert.equal(status.children[0].href,"/now-watching.html");
  }
  const journal = widget.renderCard(item,false);
  assert.ok(!journal.children.find(node => node.className === "trakt-live-copy").children.some(node => node.className === "media-status"));
} finally { delete global.document; }
assert.match(css, /\.about-media-panel-content \.media-widget \.media-card \.media-title\s*\{\s*font-size: 14px/);
assert.match(css, /\.about-media-panel-content \.media-widget \.media-card \.media-status\s*\{\s*font-size: 13px/);
console.log("PASS: Trakt widget URL allowlists, metadata, source placement and About font scale");
