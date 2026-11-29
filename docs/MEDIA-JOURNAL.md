# Media Journal

The combined page is `/media-journal.html`. The old journal URLs remain functional; the Media Journal shows the latest ten scrobbles (including repeats) and ten watch events, not a popularity ranking. ListenBrainz loads on page open and refreshes every five minutes while visible; Trakt uses the existing public GitHub snapshot and existing 30-minute browser refresh. GitHub's scheduled Trakt/TMDB updater, secrets and About widgets are unchanged.

## Reading
Update `assets/data/now-reading.json` with the current title, author, cover, link and updated date. The About reading panel is currently authored directly in about.html; continue updating that card as before. Add finished books to `assets/data/reading-history.json`, newest first (up to ten displayed). Each object can contain `title`, `author`, `cover` (local /assets/images/ path or HTTPS), `link` (HTTPS) and `finished` (human-readable date). No reading history is invented; the initial list is empty. No external API or new scheduled action is required.

The shared footer points to Media Journal; legacy listening and viewing pages are retained for old bookmarks.

## Navigation
The three inventory buttons switch panels without reloading or scrolling. Listening is selected by default; `#listening`, `#watching` and `#reading` preserve direct links and browser history. Arrow keys, Home and End move between tabs. Without JavaScript the three sections remain available as ordinary anchor links.
