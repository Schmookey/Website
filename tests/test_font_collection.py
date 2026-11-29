"""The resource collection mirrors local font bytes and licences."""
from pathlib import Path
import csv
import hashlib
import unittest
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
COLLECTION = ROOT / "font-collection"

class FontCollectionTests(unittest.TestCase):
    def test_collection_matches_local_fonts_and_licences(self):
        with (COLLECTION / "sources.tsv").open(encoding="utf-8", newline="") as manifest:
            rows = list(csv.DictReader(manifest, delimiter="\t"))
        self.assertEqual(len(rows), 15)
        self.assertEqual(len({row["collection_file"] for row in rows}), 15)
        self.assertEqual({row["website_source"] for row in rows},
                         {p.relative_to(ROOT).as_posix() for p in (ROOT / "assets/fonts").glob("*.ttf")})
        self.assertEqual(sum(row["registered_in_site_css"] == "yes" for row in rows), 5)
        for row in rows:
            with self.subTest(font=row["collection_file"]):
                data = (COLLECTION / row["collection_file"]).read_bytes()
                self.assertEqual(data, (ROOT / row["website_source"]).read_bytes())
                self.assertEqual(len(data), int(row["bytes"]))
                self.assertEqual(hashlib.sha1(f"blob {len(data)}\0".encode() + data).hexdigest(), row["git_blob_sha"])
                self.assertEqual(row["spdx_license"], "OFL-1.1")
                licence = "OFL.txt" if row["family"] == "Press Start 2P" else "AtkinsonHyperlegibleNext-OFL.txt"
                self.assertEqual((COLLECTION / row["licence_file"]).read_bytes(),
                                 (ROOT / "assets/fonts" / licence).read_bytes())
                preview = COLLECTION / "previews" / (Path(row["collection_file"]).stem + ".svg")
                svg = ET.parse(preview).getroot()
                self.assertGreater(len(svg.findall(".//{http://www.w3.org/2000/svg}path")), 0)
                self.assertIn(row["collection_file"], (COLLECTION / "README.md").read_text(encoding="utf-8"))
                self.assertIn(row["collection_file"], (COLLECTION / "font-sheet.html").read_text(encoding="utf-8"))

if __name__ == "__main__":
    unittest.main()
