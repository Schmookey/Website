"""Regression tests for the offline publishing generator and accessible cards."""
from __future__ import annotations

import importlib.util
import json
from pathlib import Path
import unittest
from lxml import html, etree as LET

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("build_content", ROOT / "scripts/build_content.py")
builder = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(builder)


class ContentPublishingTests(unittest.TestCase):
    def test_first_sentence_is_the_default_blurb(self):
        doc = html.fromstring(
            '<html><div class="e-content"><figure><img src="/assets/images/home.png" '
            'alt="Screenshot"></figure><p>First complete sentence. Another sentence.</p></div></html>'
        )
        self.assertEqual(builder.first_sentence(doc), "First complete sentence.")
        card = builder.make_card(ROOT, {
            "url": "/blog/posts/coding_vibes.html",
            "title": "Example article",
            "date": "2026-11-17T09:00:00+00:00",
        }, doc)
        self.assertIn('class="p-summary">First complete sentence.</p>', card)
        self.assertIn('src="/assets/images/home.png"', card)
        self.assertIn('class="post-card-area-link"', card)
        self.assertIn('aria-hidden="true" tabindex="-1"', card)
        self.assertEqual(card.count('href="/blog/posts/coding_vibes.html"'), 4)

    def test_current_editorial_card_metadata_is_preserved(self):
        posts = json.loads((ROOT / "assets/data/posts.json").read_text(encoding="utf-8"))
        by_name = {post["title"]: post for post in posts}
        november = by_name["November Update"]
        self.assertEqual(november["cardImage"], "/assets/images/Schmookey_Riverfront.png")
        self.assertTrue(november["cardBlurb"].startswith("I reckon November"))
        music = by_name["ListenBrainz"]
        self.assertEqual(music["cardTitle"], "My exploration of music")
        doc = builder.get_post(ROOT, music)
        rendered = builder.make_card(ROOT, music, doc)
        self.assertIn("My exploration of music", rendered)
        self.assertIn('src="/assets/images/listenbrainz_logo.png"', rendered)

    def test_reclassified_articles_have_matching_primary_tags(self):
        posts = builder.load(ROOT, "assets/data/posts.json")
        expected = {"/blog/posts/30_well_spent.html":"technology","/blog/posts/coding_vibes.html":"technology","/blog/posts/physical-media.html":"tv/film","/blog/posts/snluk.html":"tv/film","/blog/posts/podcast-blah-blah.html":"podcasts"}
        for url, category in expected.items():
            post = next(p for p in posts if p["url"] == url)
            self.assertEqual(post["tags"][0].lower(), category)
            self.assertEqual(builder.primary_category(post), category.upper())
            self.assertEqual(post["section"], "blog")
            doc = builder.get_post(ROOT, post)
            tags = doc.xpath('//ul[contains(concat(" ",normalize-space(@class)," ")," post-tags ")]//span[contains(concat(" ",normalize-space(@class)," ")," p-category ")]/text()')
            self.assertEqual(tags[0].strip().lower(), category)
            self.assertEqual(sum(tag.strip().lower() == category for tag in tags), 1)

    def test_generated_indexes_remain_semantic_and_complete(self):
        records, updates = builder.content_items(ROOT)
        self.assertGreaterEqual(len(records), 10)
        result = builder.build_cards(ROOT, records)
        for section, page in builder.INDEXES.items():
            parsed = html.fromstring(result[page])
            cards = parsed.xpath('//main[contains(@class,"h-feed")]/article[contains(@class,"post-card")]')
            expected = [p for p, _ in records]
            self.assertEqual(len(cards), len(expected))
            self.assertEqual([card.xpath(".//small[@class='post-category']/text()")[0] for card in cards],
                             [builder.primary_category(p) for p in sorted(expected, key=lambda p: builder.timestamp(p["date"]), reverse=True)])
            for card in cards:
                self.assertEqual(len(card.xpath('./a[@class="post-card-area-link"]')), 1)
                links = card.xpath('.//a[contains(@class,"u-url")]/@href')
                self.assertEqual(len(links), 1)
                read_more = card.xpath('.//a[@class="read-more"]')
                self.assertEqual(len(read_more), 1)
                self.assertEqual(read_more[0].text_content().strip(), "Read More")
                self.assertFalse(read_more[0].xpath('.//img'))
                self.assertEqual(read_more[0].get('href'), links[0])
            self.assertEqual(parsed.xpath('//link[@href="/assets/css/post-pagination.css"]/@href'), ["/assets/css/post-pagination.css"])
            self.assertEqual(parsed.xpath('//script[@src="/assets/js/post-pagination.js"]/@src'), ["/assets/js/post-pagination.js"])
            self.assertFalse(parsed.xpath('//main[contains(@class,"h-feed")]/article[@hidden]'))

    def test_all_feeds_match_metadata(self):
        records, updates = builder.content_items(ROOT)
        outputs = builder.build_feeds(ROOT, records, updates)
        jsonfeed = json.loads(outputs["feed.json"])
        self.assertGreaterEqual(len(jsonfeed["items"]), len(records) + len(updates))
        # The newest post or site update owns the first feed entry.
        # Do not pin this to one historical article: changelog edits are expected.
        latest_source = max(
            [post for post, _ in records] + updates,
            key=lambda item: builder.timestamp(item["date"]),
        )
        self.assertEqual(jsonfeed["items"][0]["title"], latest_source["title"])
        self.assertIn("November Update", [item["title"] for item in jsonfeed["items"]])
        self.assertIn("<item>", outputs["feed.xml"])
        self.assertIn("November Update", outputs["atom.xml"])


    def test_sitemap_contains_all_published_posts_and_public_pages(self):
        import xml.etree.ElementTree as ET
        records, updates = builder.content_items(ROOT)
        xml_text = builder.build_sitemap(ROOT, records, updates)
        root = ET.fromstring(xml_text)
        ns = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
        locs = [entry.text for entry in root.findall(f"{ns}url/{ns}loc")]
        self.assertIn("https://schmookey.xyz/blog/posts/november_update.html", locs)
        self.assertIn("https://schmookey.xyz/blog/", locs)
        self.assertNotIn("https://schmookey.xyz/music/", locs)
        self.assertNotIn("https://schmookey.xyz/music-archive.html", locs)
        self.assertIn("https://schmookey.xyz/music/posts/listenbrainz.html", locs)
        self.assertIn("https://schmookey.xyz/now.html", locs)
        self.assertIn("https://schmookey.xyz/privacy.html", locs)
        self.assertIn("https://schmookey.xyz/changelog.html", locs)
        self.assertEqual(len(locs), len(set(locs)))
        notes = json.loads((ROOT / "assets/data/notes.json").read_text(encoding="utf-8"))
        self.assertEqual(len(locs), len(builder.SITEMAP_PAGES) + len(records) + len(notes))
        self.assertNotIn("https://schmookey.xyz/blog/posts/blog-template.html", locs)
        self.assertNotIn("https://schmookey.xyz/404.html", locs)
        by_loc = {
            entry.findtext(f"{ns}loc"): entry.findtext(f"{ns}lastmod")
            for entry in root.findall(f"{ns}url")
        }
        november = next(post for post, _ in records if post["title"] == "November Update")
        self.assertEqual(
            by_loc["https://schmookey.xyz/blog/posts/november_update.html"],
            builder.timestamp(november.get("updated") or november["date"]).date().isoformat(),
        )
        # Changelog and Now lastmod dates must follow the newest metadata record.
        for url in ("/now.html", "/changelog.html"):
            expected_lastmod = max(
                builder.timestamp(update["date"]).date().isoformat()
                for update in updates if update["url"] == url
            )
            self.assertEqual(by_loc[f"https://schmookey.xyz{url}"], expected_lastmod)
        self.assertEqual(xml_text, builder.build_sitemap(ROOT, records, updates))

    def test_sitemap_has_readable_xslt_view_with_all_existing_links(self):
        sitemap_text = (ROOT / "sitemap.xml").read_text(encoding="utf-8")
        processing_instruction = '<?xml-stylesheet type="text/xsl" href="/assets/xsl/sitemap.xsl"?>'
        self.assertIn(processing_instruction, sitemap_text)
        stylesheet = LET.XSLT(LET.parse(str(ROOT / "assets/xsl/sitemap.xsl")))
        rendered = html.fromstring(str(stylesheet(LET.parse(str(ROOT / "sitemap.xml")))))
        self.assertEqual(rendered.xpath('string(//span[@class="brand"])'), "Schmookey.xyz")
        self.assertEqual(rendered.xpath('string(//title)'), "SITEMAP | SCHMOOKEY")
        self.assertEqual(rendered.xpath('string(//h1)'), "Sitemap")
        self.assertEqual(rendered.xpath('//section[@class="group"]/@id'),
                         ["site-pages", "blog", "notes"])
        original = LET.parse(str(ROOT / "sitemap.xml"))
        ns = {"sm": "http://www.sitemaps.org/schemas/sitemap/0.9"}
        urls = original.xpath('//sm:url/sm:loc/text()', namespaces=ns)
        displayed = rendered.xpath('//a[@class="page-link"]/@href')
        self.assertCountEqual(displayed, urls)
        self.assertEqual(len(displayed), len(set(displayed)))
        self.assertIn("https://schmookey.xyz/notes/", displayed)
        self.assertIn("https://schmookey.xyz/blog/posts/november_update.html", displayed)
        self.assertIn("https://schmookey.xyz/music/posts/listenbrainz.html", displayed)
        self.assertIn("Last updated: 2026-11-15", rendered.text_content())
        self.assertIn("https://schmookey.xyz/feed.xml", rendered.xpath('//footer//a/@href'))

    def test_adding_new_post_updates_sitemap_without_hard_coding(self):
        records, updates = builder.content_items(ROOT)
        # Derive from a fresh metadata record; no edits to the sitemap are needed.
        test_post = dict(records[0][0], url="/blog/posts/new-example.html",
                         date="2026-11-17T12:00:00+00:00")
        output = builder.build_sitemap(ROOT, [*records, (test_post, records[0][1])], updates)
        self.assertIn("https://schmookey.xyz/blog/posts/new-example.html", output)
        self.assertIn("<lastmod>2026-11-17</lastmod>", output)



if __name__ == "__main__":
    unittest.main()
