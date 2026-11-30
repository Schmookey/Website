"""Combined journal structure and retained independent widgets."""
from pathlib import Path
import json
import unittest
from lxml import html
ROOT = Path(__file__).resolve().parents[1]
class MediaJournalTests(unittest.TestCase):
    def test_media_journal_sections_and_limits(self):
        doc = html.parse(str(ROOT / "media-journal.html"))
        self.assertEqual(doc.xpath('//main[@id="media-journal"]/section/@id'), ["listening","watching","reading"])
        self.assertEqual(doc.xpath('//*[@id="listening-log"]/@data-journal-limit'), ["10"])
        self.assertEqual(doc.xpath('//*[@id="listening-log"]/@data-include-repeats'), ["true"])
        self.assertEqual(doc.xpath('//*[@id="trakt-history"]/@data-journal-limit'), ["10"])
        self.assertEqual(doc.xpath('//footer//a[@href="/media-journal.html"]/@aria-current'), ["page"])
        self.assertEqual(len(doc.xpath('//*[@id="media-current-reading"]')), 1)
        self.assertEqual(len(doc.xpath('//*[@id="media-reading-history"]')), 1)
        self.assertIn("https://schmookey.xyz/media-journal.html", doc.xpath('//link[@rel="canonical"]/@href'))
        self.assertIsInstance(json.loads((ROOT/"assets/data/reading-history.json").read_text()), list)
        for script in ("main.js","trakt-history.js","media-journal.js"):
            self.assertTrue(doc.xpath('//script[@src=$src]',src="/assets/js/"+script))
    def test_media_tab_markup(self):
        doc = html.parse(str(ROOT / "media-journal.html"))
        links = doc.xpath('//nav[contains(@class,"media-journal-jumps")]/a')
        self.assertEqual([a.get("href") for a in links], ["#listening","#watching","#reading"])
        for a, icon in zip(links, ("cassette","dvd-disc","book")):
            self.assertEqual(a.get("id"), "media-tab-" + a.get("href")[1:])
            self.assertEqual(a.xpath("img/@src"), ["/assets/images/" + icon + ".svg"])
            self.assertEqual(a.xpath("img/@width"), ["24"])
            self.assertEqual(a.xpath("img/@height"), ["24"])
            self.assertTrue((ROOT / "assets/images" / (icon + ".svg")).is_file())
        self.assertFalse(doc.xpath('//main[@id="media-journal"]/section[@hidden]'))
    def test_legacy_journals_and_about_remain(self):
        for filename, target in (("listening.html","listening-log"),("now-watching.html","trakt-history")):
            doc = html.parse(str(ROOT/filename))
            self.assertEqual(len(doc.xpath('//*[@id=$target]',target=target)),1)
            self.assertFalse(doc.xpath('//*[@id=$target]/@data-journal-limit',target=target))
        about = html.parse(str(ROOT/"about.html"))
        for target in ("latest-listen","trakt-latest-card","about-now-reading-heading"):
            self.assertEqual(len(about.xpath('//*[@id=$target]',target=target)),1)
    def test_existing_loaders_support_page_specific_limits(self):
        main=(ROOT/"assets/js/main.js").read_text()
        trakt=(ROOT/"assets/js/trakt-history.js").read_text()
        self.assertIn("container.dataset?.journalLimit",main)
        self.assertIn("listens.slice(0, limit)",main)
        self.assertIn("includeRepeats || !seen.has(key)",main)
        self.assertIn("journal.dataset?.journalLimit",trakt)
        self.assertIn("items.slice(0, limit)",trakt)
if __name__ == "__main__":
    unittest.main()
