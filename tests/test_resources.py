"""Resources gallery, local assets and shared footer."""
from pathlib import Path
from urllib.parse import unquote
import unittest
from lxml import html
ROOT = Path(__file__).resolve().parents[1]

class ResourcesTests(unittest.TestCase):
    def test_gallery(self):
        doc = html.parse(str(ROOT / "resources.html"))
        self.assertEqual(doc.xpath('//nav[contains(@class,"resource-tabs")]/a/@href'), ["#icons", "#buttons", "#licences"])
        self.assertEqual(doc.xpath('//nav[contains(@class,"resource-tabs")]/a/img/@src'), ["/assets/images/game-controller.svg", "/assets/images/placket-button.svg", "/assets/images/archive.svg"])
        self.assertEqual(len(doc.xpath('//*[@id="icons"]//a[contains(@class,"resource-tile")]')), 29)
        self.assertEqual(len(doc.xpath('//*[@id="buttons"]//a[contains(@class,"resource-tile")]')), 36)
        self.assertEqual(len(doc.xpath('//*[@id="icons"]//a[@download]')), 25)
        for src in doc.xpath('//*[@id="resources"]//img/@src'):
            self.assertTrue((ROOT / unquote(src).lstrip("/")).is_file(), src)
        self.assertFalse(doc.xpath('//*[@id="resources"]/section[@hidden]'))
        self.assertEqual(doc.xpath('//footer//a[@href="/resources.html"]/@aria-current'), ["page"])

    def test_placket_button_collection_matches_website(self):
        original = ROOT / "assets/images/placket-button.svg"
        copy = ROOT / "16bit-icons/inventory/placket-button.svg"
        self.assertEqual(original.read_bytes(), copy.read_bytes())
        doc = html.parse(str(ROOT / "resources.html"))
        self.assertEqual(len(doc.xpath('//*[@id="icons"]//a[@href="/assets/images/placket-button.svg"][@download]')), 1)
        for filename in ("README.md", "icon-sheet.html", "sources.tsv"):
            self.assertIn("inventory/placket-button.svg", (ROOT / "16bit-icons" / filename).read_text(encoding="utf-8"))

    def test_optical_disc_collection_matches_website(self):
        doc = html.parse(str(ROOT / "resources.html"))
        for name in ("dvd-disc", "blu-ray-disc"):
            with self.subTest(icon=name):
                original = ROOT / "assets/images" / (name + ".svg")
                copy = ROOT / "16bit-icons/inventory" / (name + ".svg")
                self.assertEqual(original.read_bytes(), copy.read_bytes())
                self.assertEqual(len(doc.xpath('//*[@id="icons"]//a[@href=$href][@download]', href="/assets/images/" + name + ".svg")), 1)
                for filename in ("README.md", "icon-sheet.html", "sources.tsv"):
                    self.assertIn("inventory/" + name + ".svg", (ROOT / "16bit-icons" / filename).read_text(encoding="utf-8"))

    def test_footer_order(self):
        for path in [ROOT / "index.html", ROOT / "media-journal.html", ROOT / "notes/index.html", ROOT / "blog/posts/blog-template.html", ROOT / "page-template.html", ROOT / "resources.html"]:
            doc = html.parse(str(path))
            links = doc.xpath('//footer//a/@href')
            if "/media-journal.html" in links:
                self.assertEqual(links[links.index("/media-journal.html")+1], "/resources.html", str(path))
        self.assertIn("https://schmookey.xyz/resources.html", (ROOT / "sitemap.xml").read_text())
