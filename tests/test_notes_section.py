"""Notes is an independent section with a site-wide navigation entry."""
from pathlib import Path
import json
import unittest
import xml.etree.ElementTree as ET
from lxml import html

ROOT = Path(__file__).resolve().parents[1]


class NotesSectionTests(unittest.TestCase):
    def test_notes_between_blog_and_now_on_every_page(self):
        pages = sorted(ROOT.rglob("*.html"))
        menu_pages = 0
        for page in pages:
            with self.subTest(page=page.relative_to(ROOT).as_posix()):
                doc = html.parse(str(page))
                menus = doc.xpath('//nav[contains(concat(" ",normalize-space(@class)," ")," menu ")]')
                if not menus:
                    # Verification pages, error pages and HTML fragments do not have the site navigation.
                    continue
                menu_pages += 1
                self.assertEqual(len(menus), 1)
                links = menus[0].xpath("./a/@href")
                self.assertNotIn("/random/", links)
                self.assertIn("/blog/", links)
                self.assertIn("/notes/", links)
                self.assertIn("/now.html", links)
                i = links.index("/blog/")
                self.assertEqual(links[i + 1:i + 3], ["/notes/", "/now.html"])
        self.assertGreaterEqual(menu_pages, 28)

    def test_independent_notes_feed_and_metadata(self):
        notes = html.parse(str(ROOT / "notes/index.html"))
        self.assertEqual(notes.xpath('//link[@rel="canonical"]/@href'), ["https://schmookey.xyz/notes/"])
        self.assertEqual(notes.xpath('//nav[contains(@class,"menu")]/a[@aria-current="page"]/@href'), ["/notes/"])
        self.assertEqual(len(notes.xpath('//main[contains(@class,"h-feed")]')), 1)
        source = json.loads((ROOT / "assets/data/notes.json").read_text())
        self.assertEqual(len(notes.xpath('//main//article[contains(@class,"h-entry")]')), len(source))
        if not source:
            self.assertTrue(notes.xpath('//main//p[contains(@class,"notes-empty")]'))
        self.assertEqual(notes.xpath('//link[@rel="webmention"]/@href'),
                         ["https://webmention.io/schmookey.xyz/webmention"])
        self.assertEqual(notes.xpath('//link[@href="/notes/feed.xml"]/@type'), ["application/rss+xml"])
        self.assertEqual(notes.xpath('//link[@href="/notes/atom.xml"]/@type'), ["application/atom+xml"])
        self.assertIsInstance(source, list)
        rss = ET.parse(ROOT / "notes/feed.xml").getroot()
        self.assertEqual(rss.findtext("./channel/title"), "Schmookey Notes")
        atom = ET.parse(ROOT / "notes/atom.xml").getroot()
        self.assertEqual(atom.findtext("{http://www.w3.org/2005/Atom}title"), "Schmookey Notes")

    def test_sitemap_includes_notes(self):
        data = (ROOT / "sitemap.xml").read_text()
        self.assertIn("<loc>https://schmookey.xyz/notes/</loc>", data)
        self.assertNotIn("<loc>https://schmookey.xyz/random/</loc>", data)

    def test_legacy_random_url_forwards_to_blog(self):
        doc = html.parse(str(ROOT / "random/index.html"))
        self.assertEqual(doc.xpath("//meta[@http-equiv='refresh']/@content"), ["0; url=/blog/"])
        self.assertEqual(doc.xpath("//link[@rel='canonical']/@href"), ["https://schmookey.xyz/blog/"])
        self.assertEqual(doc.xpath("//main//a/@href"), ["/blog/"])
        self.assertFalse(doc.xpath("//nav[contains(@class, 'menu')]"))


if __name__ == "__main__":
    unittest.main()
