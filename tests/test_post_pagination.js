// Dependency-free regression test of the actual component.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const source = fs.readFileSync(path.join(__dirname, "../assets/js/post-pagination.js"), "utf8");
class Node {
  constructor(tag) { this.tag=tag; this.children=[]; this.attrs={}; this.events={}; this.className=""; this.hidden=false; }
  append(...nodes) { this.children.push(...nodes); }
  matches(selector) { const [tag, cls] = selector.split("."); return this.tag === tag && this.className.split(" ").includes(cls); }
  querySelector(selector) {
    if(["h2 a","h3 a",".changelog-card-title"].includes(selector)) return this.title || null;
    return this.children.find(n=>selector==="."+n.className) || null;
  }
  setAttribute(k,v) { this.attrs[k]=String(v); }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(k,fn) { this.events[k]=fn; }
  focus() { this.focused=true; }
  scrollIntoView() { this.scrolled=true; }
}
function feed(n, tag="article", cls="post-card") {
  const main=new Node("main");
  const cards=Array.from({length:n},()=>{const card=new Node(tag);card.className=cls;card.title=new Node("a");main.append(card);return card;});
  return {main,cards};
}
const blog=feed(11), music=feed(1), three=feed(3), empty=feed(0), four=feed(4);
const home=feed(12,"article","activity-card blog"), changelog=feed(15,"div","changelog-card"), smallLog=feed(5,"div","changelog-card");
const window={};
const document={querySelectorAll:selector=>selector==="main.h-feed"?[blog.main,music.main,three.main,empty.main,four.main]:selector==="main.changelog-main"?[changelog.main,smallLog.main]:[],createElement:tag=>new Node(tag)};
vm.runInNewContext(source,{document,window});
const visible=f=>f.cards.map((card,i)=>!card.hidden?i+1:0).filter(Boolean);
const nav=blog.main.querySelector(".post-pagination");
const [controls,status]=nav.children;
assert.deepEqual(nav.children.map(n=>n.className),["pagination-controls","pagination-status"]);
assert.equal(nav.attrs["aria-label"],"Post pagination");
assert.equal(status.attrs["aria-live"],"polite");
const [prev,p1,p2,p3,p4,next]=controls.children;
assert.deepEqual(visible(blog),[1,2,3]);
assert.equal(status.textContent,"Showing posts 1–3 of 11");
assert.deepEqual([p1,p2,p3,p4].map(n=>n.textContent),["01","02","03","04"]);
assert.equal(prev.disabled,true);
assert.equal(next.disabled,false);
assert.equal(p1.attrs["aria-current"],"page");
assert.equal(prev.children[0].src,"/assets/images/back.svg");
assert.equal(next.children[0].src,"/assets/images/forward.svg");
next.events.click();
assert.deepEqual(visible(blog),[4,5,6]);
assert.equal(p1.attrs["aria-current"],undefined);
assert.equal(p2.attrs["aria-current"],"page");
assert.equal(blog.cards[3].title.focused,true);
assert.equal(blog.cards[3].scrolled,true);
p4.events.click();
assert.deepEqual(visible(blog),[10,11]);
assert.equal(status.textContent,"Showing posts 10–11 of 11");
assert.equal(next.disabled,true);
next.events.click();
assert.deepEqual(visible(blog),[10,11]);
prev.events.click();
assert.deepEqual(visible(blog),[7,8,9]);
p1.events.click();
assert.deepEqual(visible(blog),[1,2,3]);
for(const f of [music,three,empty]) assert.equal(f.main.querySelector(".post-pagination"),null);
assert.deepEqual(visible(music),[1]);
assert.deepEqual(visible(three),[1,2,3]);
assert.deepEqual(visible(four),[1,2,3]);
four.main.querySelector(".post-pagination").children[0].children[2].events.click();
assert.deepEqual(visible(four),[4]);
assert.deepEqual(visible(blog),[1,2,3]);
vm.runInNewContext(source,{document,window});
assert.equal(blog.main.children.length,12);
const css = fs.readFileSync(path.join(__dirname, "../assets/css/post-pagination.css"), "utf8");
const containerRule = css.match(/\.post-pagination\s*\{([^}]+)\}/)[1];
assert.match(containerRule,/background:\s*transparent/);
assert.match(containerRule,/border:\s*0\s*;/);
assert.match(containerRule,/box-shadow:\s*none/);
assert.doesNotMatch(css,/\.pagination-header|\.pagination-counter/);
console.log("PASS: frameless pagination, three-card pages, end boundaries, numbered tabs, focus, small feeds, independent lists and idempotence");

// Home cards arrive after the initial script, whereas Changelog is static.
assert.equal(home.main.querySelector(".post-pagination"),null);
window.SCHMOOKEY_paginateUpdates(home.main);
const homeNav=home.main.querySelector(".post-pagination");
const [homeControls,homeStatus]=homeNav.children;
assert.equal(homeNav.attrs["aria-label"],"Latest updates pagination");
assert.deepEqual(visible(home),[1,2,3,4,5]);
assert.equal(homeStatus.textContent,"Showing updates 1–5 of 12");
homeControls.children.at(-1).events.click();
assert.deepEqual(visible(home),[6,7,8,9,10]);
homeControls.children.at(-1).events.click();
assert.deepEqual(visible(home),[11,12]);
assert.equal(homeStatus.textContent,"Showing updates 11–12 of 12");
assert.equal(homeControls.children.at(-1).disabled,true);
assert.equal(home.cards[10].title.focused,true);
window.SCHMOOKEY_paginateUpdates(home.main);
assert.equal(home.main.children.length,13);
const logNav=changelog.main.querySelector(".post-pagination");
assert.equal(logNav.attrs["aria-label"],"Changelog pagination");
assert.deepEqual(visible(changelog),[1,2,3,4,5]);
logNav.children[0].children.at(-1).events.click();
assert.deepEqual(visible(changelog),[6,7,8,9,10]);
assert.equal(changelog.cards[5].title.attrs.tabindex,"-1");
assert.equal(changelog.cards[5].title.focused,true);
logNav.children[0].children.at(-1).events.click();
assert.deepEqual(visible(changelog),[11,12,13,14,15]);
assert.equal(logNav.children[1].textContent,"Showing versions 11–15 of 15");
assert.equal(smallLog.main.querySelector(".post-pagination"),null);
assert.deepEqual(visible(blog),[1,2,3]);
assert.match(css,/#site-updates > \.activity-card\[hidden\]/);
assert.match(css,/main\.changelog-main > \.changelog-card\[hidden\]/);
console.log("PASS: five-card async homepage and static changelog pagination, focus, boundaries, and unchanged Blog pages");
