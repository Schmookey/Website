"""Keep first-party font loading local and preserve the upstream font/licence."""
from pathlib import Path
import hashlib
import unittest

ROOT = Path(__file__).resolve().parents[1]


class LocalFontTests(unittest.TestCase):
    def test_original_font_and_licence(self):
        for name, expected in (
            ("PressStart2P-Regular.ttf", "39adf42efa597906e53be689474ac82214112124"),
            ("OFL.txt", "22796dfe6e3784d69d255b0bf253e2b16f3281de"),
        ):
            data = (ROOT / "assets/fonts" / name).read_bytes()
            git_blob = f"blob {len(data)}\0".encode() + data
            self.assertEqual(hashlib.sha1(git_blob).hexdigest(), expected)

    def test_local_font_declaration(self):
        css = (ROOT / "assets/css/style.css").read_text(encoding="utf-8")
        self.assertIn('@font-face', css)
        self.assertIn('url("/assets/fonts/PressStart2P-Regular.ttf")', css)
        self.assertIn('font-display: swap', css)

    def test_atkinson_assets_and_typography(self):
        css = (ROOT / "assets/css/style.css").read_text(encoding="utf-8")
        for name, expected in (
            ("AtkinsonHyperlegibleNext-Regular.ttf", "3fa771fee8bb6500758f135500fccd45be100223"),
            ("AtkinsonHyperlegibleNext-Bold.ttf", "a23aed3e7757d60dd2c3bc610a807a396a0b13c3"),
            ("AtkinsonHyperlegibleNext-Italic.ttf", "720c6dd7eefc2eadfeae48ead925acd987dad974"),
            ("AtkinsonHyperlegibleNext-BoldItalic.ttf", "a7f6ca2770deedc3e48e14c5af68e0529eeeceb8"),
            ("AtkinsonHyperlegibleNext-OFL.txt", "88955733b80000358ef3e5521f3369b276e066a9"),
        ):
            data = (ROOT / "assets/fonts" / name).read_bytes()
            self.assertEqual(hashlib.sha1(f"blob {len(data)}\0".encode() + data).hexdigest(), expected)
            if name.endswith(".ttf"):
                self.assertEqual(data[:4], b"\x00\x01\x00\x00")
                self.assertIn(f'url("/assets/fonts/{name}")', css)
        self.assertIn('font-family:"Atkinson Hyperlegible Next", Arial, sans-serif;', css)
        self.assertRegex(css, r"\.post-container \.e-content\s*\{[^}]*font-size:\s*1\.125rem;")
        self.assertRegex(css, r"\.post-container \.e-content p\s*\{[^}]*font-size:\s*1\.125rem;")
        self.assertRegex(css, r"\.retro-post-hud \.post-title,[\s\S]*?font-family: \"Press Start 2P\", monospace;")

    def test_no_external_google_font_requests(self):
        paths = list(ROOT.glob("*.html"))
        for directory in ("blog", "music", "notes", "random", "Templates", "assets", "scripts"):
            paths.extend(p for p in (ROOT / directory).rglob("*")
                         if p.is_file() and p.suffix.lower() in (".html", ".css", ".js", ".py", ".xsl"))
        for path in paths:
            with self.subTest(path=path.relative_to(ROOT)):
                content = path.read_text(encoding="utf-8").lower()
                self.assertNotIn("fonts.googleapis.com", content)
                self.assertNotIn("fonts.gstatic.com", content)


if __name__ == "__main__":
    unittest.main()
