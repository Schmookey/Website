// Archive rendering continues to filter, escape metadata, and link the whole card.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.resolve(__dirname, "../assets/js/archive.js"), "utf8");
const posts = [
  {title:"A & B <script>",url:"/blog/posts/post1.html",date:"2026-11-16T12:00:00Z",
   readingTime:5,section:"blog",tags:["blog","retro"],cardBlurb:"An example <b> summary."},
  {title:"Music entry",url:"/music/posts/listenbrainz.html",date:"2026-11-15T12:00:00Z",
   readingTime:3,section:"blog",tags:["music","blog"],cardBlurb:"Favourite track."},
  {title:"Future category",url:"/blog/posts/future.html",date:"2026-11-14T12:00:00Z",section:"blog",tags:["technology","music"]},
  {title:"Reject external",url:"https://evil.example/blog/posts/x.html",date:"2026-11-17T12:00:00Z",
   section:"blog",cardBlurb:"Should never render."}
];

async function render(category) {
  const container = {
    cards:[],
    set innerHTML(value) { this.cards = []; this.html = value; },
    appendChild(child) { this.cards.push(child); }
  };
  const filters = {buttons:[], hidden:true, innerHTML:"", appendChild(b){this.buttons.push(b);}};
  const status = {textContent:""};
  const context = vm.createContext({
    window:{location:{origin:"https://schmookey.xyz",href:"https://schmookey.xyz/blog-archive.html?category="+category},history:{replaceState(){}}},
    URL, Date, console,
    document:{
      getElementById(id){ return ({"archive-list":container,"archive-category-filters":filters,"archive-category-status":status})[id] || null; },
      createElement(tag){
        if(tag==="article")return {className:"",innerHTML:""};
        assert.equal(tag,"button");
        return {dataset:{}, attrs:{}, setAttribute(k,v){this.attrs[k]=v;}, addEventListener(_,cb){this.click=cb;}};
      },
      addEventListener(){}
    },
    fetch:async()=>({ok:true,json:async()=>posts})
  });
  vm.runInContext(source,context);
  await context.loadArchive();
  return {container,filters,status,cards:container.cards};
}

(async()=>{
  const {cards:blog} = await render("blog");
  const {cards:music} = await render("music");
  const all = await render("");
  assert.equal(all.cards.length,3);
  assert.deepEqual(all.filters.buttons.map(b=>b.textContent),["ALL","BLOG","MUSIC","TECHNOLOGY"]);
  assert.equal(all.filters.buttons[0].attrs["aria-pressed"],"true");
  all.filters.buttons[2].click();
  assert.equal(all.container.cards.length,1);
  assert.equal(all.filters.buttons[2].attrs["aria-pressed"],"true");
  assert.equal(all.status.textContent,"1 article");
  all.filters.buttons[3].click();
  assert.match(all.container.cards[0].innerHTML,/Future category/);
  assert.equal((await render("unknown")).cards.length,3);
  assert.match(music[0].innerHTML,/class="archive-category">MUSIC/);
  assert.equal(blog.length,1,"Only valid blog posts render");
  assert.equal(music.length,1,"Only music posts render");
  assert.equal(blog[0].className,"archive-entry h-entry");
  assert.match(blog[0].innerHTML,/class="p-name"/);
  assert.match(blog[0].innerHTML,/class="u-url" href="\/blog\/posts\/post1.html"/);
  assert.match(blog[0].innerHTML,/class="dt-published"/);
  assert.match(blog[0].innerHTML,/class="reading-time"/);
  assert.match(blog[0].innerHTML,/class="archive-summary"/);
  assert.match(blog[0].innerHTML,/class="archive-tags"/);
  assert.match(blog[0].innerHTML,/A &amp; B &lt;script&gt;/);
  assert.match(blog[0].innerHTML,/An example &lt;b&gt; summary\./);
  assert.doesNotMatch(blog[0].innerHTML,/<script>/);
  assert.match(music[0].innerHTML,/class="u-url" href="\/music\/posts\/listenbrainz.html"/);
  assert.match(music[0].innerHTML,/Favourite track\./);
  assert.doesNotMatch(blog[0].innerHTML,/Should never render/);
  console.log("PASS: archive filtering, safe links, blurbs, metadata and escaping");
})().catch(e=>{console.error(e);process.exitCode=1;});
