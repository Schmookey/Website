"use strict";
// A DOM-free regression test. No browser, network, existing page edits or deps.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "..");
const js = fs.readFileSync(path.join(root, "assets/js/site-theme.js"), "utf8");
const main = fs.readFileSync(path.join(root, "assets/js/main.js"), "utf8");
const css = fs.readFileSync(path.join(root, "assets/css/snes-light-theme.css"), "utf8");

function simulate(savedTheme, blockedStorage = false) {
  const store = {};
  if (savedTheme) store["schmookey-theme-v1"] = savedTheme;
  const links = [
    {getAttribute: () => "/index.html", name: "Home"},
    {getAttribute: () => "/about.html", name: "About"}
  ];
  const events = {};
  const attrs = {};
  const scripts = [];
  const nav = {
    querySelector(sel) {return sel === ".site-theme-toggle" ? this.button : null;},
    querySelectorAll() { return links; },
    insertBefore(button, anchor) {
      assert.equal(anchor.name, "Home");
      this.button = button;
      this.insertedBeforeHome = true;
    }
  };
  const doc = {
    readyState: "complete",
    baseURI: "https://schmookey.xyz/",
    documentElement: {setAttribute(key, value) {attrs[key] = value;}},
    head: {appendChild(node) {scripts.push(node);}},
    querySelector(sel) {
      if (sel === "nav.menu") return nav;
      if (sel === "link[data-schmookey-theme-css]") return scripts.find(s => s.dataset?.schmookeyThemeCss) || null;
      return null;
    },
    createElement(tag) {
      const node = {tag, dataset:{}, attributes:{},
        setAttribute(k,v) {this.attributes[k] = v;},
        addEventListener(k, fn) {events[k] = fn;}
      };
      return node;
    }
  };
  const context = vm.createContext({
    document: doc,
    URL,
    localStorage: {
      getItem(k) {if(blockedStorage) throw new Error("Denied");return store[k] || null;},
      setItem(k,v) {if(blockedStorage) throw new Error("Denied");store[k]=v;}
    }
  });
  vm.runInContext(js, context);
  return {attrs, scripts, nav, events, store};
}

const initial = simulate();
assert.equal(initial.attrs["data-schmookey-theme"], "dark");
assert.equal(initial.nav.insertedBeforeHome, true);
assert.equal(initial.nav.button.attributes["aria-pressed"], "false");
assert.equal(initial.nav.button.attributes["aria-label"], "Switch to light mode");
assert.match(initial.nav.button.innerHTML, /<svg/);
assert.equal(initial.scripts.length, 1);
assert.equal(initial.scripts[0].href, "/assets/css/snes-light-theme.css");
initial.events.click();
assert.equal(initial.attrs["data-schmookey-theme"], "light");
assert.equal(initial.store["schmookey-theme-v1"], "light");
assert.equal(initial.nav.button.attributes["aria-pressed"], "true");
assert.equal(initial.nav.button.attributes["aria-label"], "Switch to dark mode");
initial.events.click();
assert.equal(initial.attrs["data-schmookey-theme"], "dark");
assert.equal(initial.store["schmookey-theme-v1"], "dark");
const restored = simulate("light");
assert.equal(restored.attrs["data-schmookey-theme"], "light");
const blocked = simulate(null, true);
assert.equal(blocked.attrs["data-schmookey-theme"], "dark");
blocked.events.click();
assert.equal(blocked.attrs["data-schmookey-theme"], "light",
  "The toggle works even without localStorage");

assert.match(main, /script\.src = "\/assets\/js\/site-theme\.js"/);
assert.match(css, /data-schmookey-theme="light"/);
assert.match(css, /--snes-red: #d83c3c/);
assert.match(css, /--snes-ink: #000000/);
assert.match(css, /--snes-shell: #c9c7c3/);
assert.match(css, /\.site-theme-toggle\s*\{/);
assert.match(css, /border-radius: 50%/);
assert.match(css, /--megadrive-blue: #3061e3/, "Dark mode uses Sonic-inspired blue");
assert.match(css, /--megadrive-red: #d82e35/, "Dark mode stays Mega Drive II red");
assert.match(css, /\.post-card a\.read-more:visited/);
assert.match(css, /\.footer-nav a\.footer-btn:visited/);
assert.match(css, /figure\.book-quotation a\.u-url\.p-name:visited/);
assert.match(css, /figure\.post-image figcaption/);
assert.match(css, /\.post-image img/);
assert.match(css, /border-color: var\(--snes-red\) !important/);
assert.match(css, /color: #ff9199 !important/, "Keep quotation hyperlink pink");
assert.doesNotMatch(css, /body\.light\s*\{/);
assert.doesNotMatch(css, /\.profile-card\s*\{/,
  "The bespoke trading card must not be restyled directly");
assert.doesNotMatch(css, /\.site-banner img\s*\{/,
  "The existing banner artwork is preserved");
assert.doesNotMatch(js, /body\.classList\.|document\.body\.className/,
  "Never rewrite existing body theme classes");

// Guard against blue-tinted shell, panel and card surfaces returning.
for (const name of ["black", "graphite", "card"]) {
  const match = css.match(new RegExp("--megadrive-" + name + ": #([0-9a-f]{6})", "i"));
  assert.ok(match, "Missing Mega Drive " + name + " token");
  const [r,g,b] = match[1].match(/../g).map(x => parseInt(x,16));
  assert.equal(r,g); assert.equal(g,b);
  assert.ok(r <= 32, "Mega Drive surface must be black or dark neutral graphite");
}
assert.match(css, /html\[data-schmookey-theme="dark"\] \.image-carousel\s*\{/);
assert.match(css, /--gallery-panel:#080808; --gallery-header:#171717/);
assert.match(css, /--gallery-border:#1e40ff/);
assert.match(css, /background: linear-gradient\(#527dfa, #284ab4\)/, "Preserve blue navigation buttons");
assert.match(css, /html\[data-schmookey-theme="dark"\] body \.media-card\s*\{\s*background: var\(--megadrive-card\);\s*color: var\(--megadrive-white\);/);
console.log("PASS: standalone site-wide toggle, persistence, button placement, SNES palette, black-dominant Mega Drive surfaces and original artwork");

/* Article HUD counters must reveal the parent red background, and the
   About sharing action must stay centred and red in Mega Drive mode. */
assert.match(css, /html\[data-schmookey-theme="dark"\] body \.retro-post-hud \.hud-icon-meta \.hud-stat\s*\{\s*background: transparent;\s*color: #fff;/);
assert.match(css, /html\[data-schmookey-theme="dark"\] body \.button-share \.copy-button\s*\{\s*background: var\(--megadrive-red\);\s*border-color: #fff;\s*color: #fff;/);
const sharedStyle = fs.readFileSync(path.join(root, "assets/css/style.css"), "utf8");
assert.match(sharedStyle, /\.layout\.site-panel-layout \.site-button-share \.button-share button\s*\{\s*justify-self:\s*center;/);
console.log("PASS: transparent red article HUD counters and centred red Copy HTML action");

/* A grouped :is() selector inherits the specificity of its strongest
   member, even when matching a simpler HUD member. Keep metric fills
   out of that group so the more specific article exception wins. */
const darkRules = css.slice(css.indexOf('html[data-schmookey-theme="dark"] {'));
assert.doesNotMatch(darkRules, /:is\([^)]*\.hud-stat[^)]*\)/);
const baseMetric = 'html[data-schmookey-theme="dark"] body .hud-icon-meta .hud-stat';
const articleMetric = 'html[data-schmookey-theme="dark"] body .retro-post-hud .hud-icon-meta .hud-stat';
assert.ok(darkRules.includes(baseMetric + " {\n  background: var(--megadrive-card);"));
assert.ok(darkRules.includes(articleMetric + " {\n  background: transparent;"));
assert.ok(darkRules.indexOf(baseMetric) < darkRules.indexOf(articleMetric));
console.log("PASS: HUD background exception is not overridden by grouped selector specificity");

/* Check the approved NES secondary surfaces without changing the base
   console tokens, dark palette, or existing article HUD/quotation rules. */
const lightRules = css.slice(0, css.indexOf("EUROPEAN SEGA MEGA DRIVE II — DARK PALETTE"));
for (const [selector, background] of [
  [".site-search-suggestions", "var(--snes-panel)"],
  [".site-search-result", "var(--snes-card)"],
  [".post-tags .p-category", "var(--snes-card)"],
  [".video-embed .video-load", "var(--snes-card)"]
]) {
  assert.ok(lightRules.includes('html[data-schmookey-theme="light"] body ' + selector + " {\n  background: " + background + ";"), selector);
}
assert.match(lightRules, /\.site-search-suggestions a\.site-search-active\s*\{\s*background: var\(--snes-card\);\s*color: var\(--snes-ink\) !important;/);
assert.match(lightRules, /\.button-share \.copy-button:active\s*\{\s*background: var\(--snes-red-dark\);\s*color: #fff;/);
assert.match(lightRules, /\.trakt-pending-label\s*\{\s*color: var\(--snes-muted\);/);
assert.match(lightRules, /\.site-theme-toggle:focus-visible\s*\{\s*outline-color: var\(--snes-red-dark\);/);
function luminance(hex) {
  return hex.match(/../g).map(x => parseInt(x,16)/255)
    .map(v => v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4)
    .reduce((sum,v,i) => sum+v*[.2126,.7152,.0722][i],0);
}
function contrast(a,b) {
  const values = [luminance(a),luminance(b)].sort((x,y)=>y-x);
  return (values[0]+.05)/(values[1]+.05);
}
for (const [foreground,background] of [
  ["ffffff","d83c3c"], ["000000","d83c3c"], ["ffffff","912020"],
  ["303030","dad7d2"], ["303030","c9c7c3"], ["912020","eeece7"],
  ["912020","dad7d2"]
]) assert.ok(contrast(foreground,background)>=4.5, foreground+" on "+background);
console.log("PASS: NES secondary surfaces, red hover/focus accents and representative text contrast");


/* Keep the Tails Easter egg confined to the article reload button in dark mode. */
const reloadSelector = 'html[data-schmookey-theme="dark"] .comments-panel #load-comments-btn.comment-button';
assert.ok(sharedStyle.includes(reloadSelector + " {\n  background: #f1af00;\n  border-color: #ffda66;\n  color: #080808;"));
assert.ok(sharedStyle.includes(reloadSelector + ":hover,\n" + reloadSelector + ":focus-visible {\n  background: #ffca38;\n  color: #080808;"));
assert.ok(sharedStyle.includes(reloadSelector + ":focus-visible {\n  outline: 3px solid #ffda66;"));
assert.doesNotMatch(sharedStyle, /html\[data-schmookey-theme="light"\][^{]*#load-comments-btn/);
assert.ok(contrast("080808", "f1af00") >= 4.5);
assert.ok(contrast("080808", "ffca38") >= 4.5);
console.log("PASS: dark-mode Tails reload button, focus indication and text contrast");


/* Luigi green is a light-mode-only exception to the red terminal buttons. */
const luigiReload = 'html[data-schmookey-theme="light"] body .comments-panel #load-comments-btn.comment-button';
assert.ok(lightRules.includes(luigiReload + " {\n  background: #029502 !important;\n  border-color: #005b00 !important;\n  color: #000000 !important;"));
assert.ok(lightRules.includes(luigiReload + ":hover,\n" + luigiReload + ":focus-visible {\n  background: #16ad16 !important;\n  color: #000000 !important;"));
assert.ok(lightRules.includes(luigiReload + ":focus-visible {\n  outline: 3px solid #005b00;"));
assert.doesNotMatch(darkRules, /#029502/i);
assert.ok(contrast("000000", "029502") >= 4.5);
assert.ok(contrast("000000", "16ad16") >= 4.5);
console.log("PASS: light-mode Luigi reload button, focus indication and text contrast");

/* Mascot share/reply colours are scoped to their respective theme and action. */
assert.ok(lightRules.includes("html[data-schmookey-theme=\"light\"] body .comments-panel .comment-options > a.comment-button[href^=\"https://share.joinmastodon.org/\"] {\n  background: #f0ff15 !important;\n  border-color: #767d00 !important;\n  color: #000000 !important;\n}\nhtml[data-schmookey-theme=\"light\"] body .comments-panel .comment-options > a.comment-button[href^=\"https://share.joinmastodon.org/\"]:hover,\nhtml[data-schmookey-theme=\"light\"] body .comments-panel .comment-options > a.comment-button[href^=\"https://share.joinmastodon.org/\"]:focus-visible {\n  background: #dbe900 !important;\n  color: #000000 !important;\n}\nhtml[data-schmookey-theme=\"light\"] body .comments-panel .comment-options > a.comment-button[href^=\"https://share.joinmastodon.org/\"]:focus-visible {\n  outline: 3px solid #555b00;\n  outline-offset: 3px;\n}\n"));
assert.ok(contrast("000000", "f0ff15") >= 4.5);
assert.ok(contrast("000000", "dbe900") >= 4.5);
assert.ok(lightRules.includes("html[data-schmookey-theme=\"light\"] body .comments-panel .original-thread-options .fediverse-thread-link.comment-button {\n  background: #ee1c25 !important;\n  border-color: #921017 !important;\n  color: #000000 !important;\n}\nhtml[data-schmookey-theme=\"light\"] body .comments-panel .original-thread-options .fediverse-thread-link.comment-button:hover,\nhtml[data-schmookey-theme=\"light\"] body .comments-panel .original-thread-options .fediverse-thread-link.comment-button:focus-visible {\n  background: #ff454d !important;\n  color: #000000 !important;\n}\nhtml[data-schmookey-theme=\"light\"] body .comments-panel .original-thread-options .fediverse-thread-link.comment-button:focus-visible {\n  outline: 3px solid #921017;\n  outline-offset: 3px;\n}\n"));
assert.ok(contrast("000000", "ee1c25") >= 4.5);
assert.ok(contrast("000000", "ff454d") >= 4.5);
assert.ok(sharedStyle.includes("html[data-schmookey-theme=\"dark\"] .comments-panel .comment-options > a.comment-button[href^=\"https://share.joinmastodon.org/\"] {\n  background: #ff1400;\n  border-color: #ff8c80;\n  color: #000000;\n}\nhtml[data-schmookey-theme=\"dark\"] .comments-panel .comment-options > a.comment-button[href^=\"https://share.joinmastodon.org/\"]:hover,\nhtml[data-schmookey-theme=\"dark\"] .comments-panel .comment-options > a.comment-button[href^=\"https://share.joinmastodon.org/\"]:focus-visible {\n  background: #ff4837;\n  color: #000000;\n}\nhtml[data-schmookey-theme=\"dark\"] .comments-panel .comment-options > a.comment-button[href^=\"https://share.joinmastodon.org/\"]:focus-visible {\n  outline: 3px solid #ff8c80;\n  outline-offset: 3px;\n}\n"));
assert.ok(contrast("000000", "ff1400") >= 4.5);
assert.ok(contrast("000000", "ff4837") >= 4.5);
console.log('PASS: Wario, Mario and Knuckles terminal colours and text contrast');
