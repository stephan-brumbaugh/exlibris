# Ex Libris

A self-hosted personal library that looks like real bookshelves. It has no connection to ShelfHaven or any other upstream project.

- **Public side, with no sign-in:** bookcases with spines or covers, shelves that keep going down the page, a details card for each book, downloads for e-books and PDFs, and **Listen** buttons that open Audiobookshelf, Plex or Audible.
- **Admin side at `/admin`, protected by a password:** upload books or scan folders, edit details, fetch covers, drag books around a shelf, add pictures and animated GIFs, and change how each bookcase looks.
- **Your physical shelves:** import the *Bookcase Database* spreadsheet to get one bookcase per case letter (A, B, C…), a labelled shelf for every shelf code (A3, B1…), and every book in its left-to-right order.

One container. SQLite database. Your book files stay where they are.

---

## Install on TrueNAS SCALE

GitHub builds the app automatically (see `.github/workflows/docker.yml`) and publishes it as `ghcr.io/stephan-brumbaugh/exlibris:latest`. Nothing needs to be copied onto the NAS.

1. **Create a dataset** for the app's data, for example `/mnt/HomeLab/exlibris/data`. Give the TrueNAS `apps` user (568) write access to it, and read access to your e-book folder.
2. **Install the app.** Go to **Apps → Discover Apps → ⋮ → Install via YAML** and paste `compose.yml`. Before saving:
   - point the `/library` volume at your e-book folder
   - change `ADMIN_PASSWORD`
3. **Sign in.** Open `http://<truenas-ip>:13100/admin` and use that password. Then change it in **Settings**.

### Updating

Push changes to `main` and wait for the **Build image** action to finish (about 2–3 minutes). Then in TrueNAS go to **Apps → exlibris → Update**, or stop and start the app; it always pulls the latest image. Database changes are applied automatically when the app starts.

### Settings (environment variables)

| Variable | Default | Meaning |
|---|---|---|
| `ADMIN_PASSWORD` | – | Sets the admin password at startup. Leave it out to choose one on first visit. |
| `LIBRARY_DIRS` | `/library` | Folders to scan, separated by commas. Scanning only reads them. |
| `SCAN_ON_START` | `true` | Scan the library folders when the app starts. |
| `SCAN_INTERVAL_MINUTES` | `0` | Rescan on a timer (`0` = off). |
| `GOOGLE_BOOKS_API_KEY` | – | Optional. Google Books limits lookups without a key; a free key from Google Cloud Console raises the limit. |
| `MAX_UPLOAD_MB` | `1024` | Size limit for each uploaded file. |
| `SECURE_COOKIES` | `false` | Set to `true` when the app is behind HTTPS. |
| `PORT` / `DATA_DIR` | `3000` / `/data` | Usually left alone. |

---

## Moving over from the ShelfHaven setup

The old stack kept e-books inside MinIO. Recent MinIO versions don't store objects on disk as plain files, so copy them out once:

```sh
mkdir -p /mnt/HomeLab/Media/Books/from-shelfhaven
docker run --rm --network host -v /mnt/HomeLab/Media/Books/from-shelfhaven:/out minio/mc \
  sh -c 'mc alias set old http://127.0.0.1:9000 minioadmin "<MINIO_SECRET_KEY>" && mc mirror old/ebooks /out'
```

Next, point `LIBRARY_DIRS` (the `/library` volume) at that folder and press **Scan now**. Once you're happy with Ex Libris, stop and remove the old app, its MySQL, MinIO and Calibre containers, and the `/mnt/HomeLab/shelfhaven` datasets.

> The old compose file contained live passwords and secrets. If any of them were reused anywhere else, change them there too.

## Recreating your home shelves

1. In Google Sheets, open *Bookcase Database* and choose **File → Download → Microsoft Excel (.xlsx)**.
2. In the admin, go to **Import** and drop the file in.
3. Pick the **Master Database** sheet, which is where the books are now. Or pick **Sort** and tick *Use the planned layout* to get the reorganised arrangement; *Donate* and *Discard* rows are skipped.
4. Click **Import**. You'll get:
   - *Bookcase A* through *Bookcase I* and *Loose Books*, with each case's room taken from the **Case Identifier** sheet
   - a smart shelf called *The Whole House*
5. On the Dashboard, run **Fetch missing covers & details**. It looks up each book on Open Library and Google Books, one at a time, and only fills in empty fields. Spines are coloured from each cover's left edge. Until a book has a cover, every book in the same series shares a cloth colour.

You can re-import whenever the spreadsheet changes. Books are matched to their earlier rows, so positions update instead of duplicating. If a physical book has the same title and author as an e-book, the two become one entry: it shows where the book sits at home **and** offers the download.

## The main page: one big bookcase

The home page is a single bookcase holding every book you own in print, scrolling down indefinitely.

- **Order:** *As I arranged them* (your own arrangement), *As shelved at home*, *Library order*, *By author*, *By title* or *By series*.
- **As placed / Spines / Covers** works with every order.
- **Shelf tags** such as "A3 · Bookcase A" are clipped to the front edge of the shelf, so they never push books along.
- **✋ Arrange** (when signed in) edits your arrangement right on the page:
  - Drag books, or select several and drag them together.
  - Each shelf has handles to select the whole shelf or move it up or down.
  - The **+** beside any item adds a gap, a decoration (upload pictures or GIFs right there), a shelf end, a tag or an empty shelf.
  - Click an item to change it: spine, cover or lying flat for books; width for a gap; size and height for a decoration; text for a tag.
  - **Start over from…** rebuilds the arrangement from any of the orders.
  - **Save** keeps your changes; **Cancel** throws them away.

  New books join the end of your arrangement until you drag them into place. Other bookcases (digital library, Google Drive folders, your own) are linked under the main one.

## Home layout and Library order

- **Admin → Home layout** lists every shelf code in the order you walk round the house. Each shelf has a *bookcase* (a piece of furniture), a room and a note.
  - Shelves sharing a bookcase name become one digital bookcase. Give a shelf its own name, such as "Media Center", to split it off. A shelf in a different room from the rest of its case is split off automatically.
  - Drag rows to reorder them. The home page, *The Whole House* and the reorganise planner all follow this order.
  - Saving rebuilds the home bookcases and keeps their looks.
- **Library order** (`/library`, or the switch on the home page) shows every book at home as a library would shelve it:
  - fiction by author, with long series on shelves of their own;
  - children's books in their own case;
  - non-fiction by subject;
  - cookbooks.

  Copies of the same edition are shown once, with a ×2 badge; different editions stay apart. It is worked out on the fly and never moves anything.
  - Each book's section is guessed from its tags. Set it by hand on the edit page, or for many books at once on the Books page (*Library section…*).
  - The reorganise planner can use the same order to plan the real shelves.
- **Book heights.** Every book is drawn at the same height by default. Choose *Varied* in Settings or a bookcase's Look tab.

## Home bookcases vs. the digital library

Every bookcase holds one kind of book:
- **Books at home**: print copies only.
- **Digital library**: e-books, PDFs and audiobooks only.
- **Anything**: no restriction.

The bookcases built from your spreadsheet are home bookcases. The first time a digital book arrives, a smart "Digital Library" bookcase is created for it. The home page shows the two groups separately, and the book picker in the builder only offers books that fit the bookcase you're arranging.

A title you own both in print and digitally is stored as **one book**, so it can appear on both kinds of bookcase:
- Its card on a home bookcase offers the download and the Listen links.
- Its card on a digital bookcase says which shelf it sits on at home.

Copies whose title and author match exactly are joined automatically. For near-matches, **Match copies** suggests pairs for you to confirm, and a book's edit page has **Join into this book** for joining two entries by hand.

## Moving over from ShelfHaven

On the **Import** page, under *Bring books over from ShelfHaven*, there are two ways to bring your books over:

1. **From the running ShelfHaven app.** Enter its address, plus the email and password you sign in to ShelfHaven with.
2. **From a backup.** If your ShelfHaven has a backup feature, upload its backup `.zip`.

Either way, Ex Libris copies over every book file along with its cover, series, page count and Audiobookshelf link. To rebuild the audiobook links, also enter your Audiobookshelf address. Books you also own in print are joined to their print copy rather than appearing twice. Running the import again only picks up what's new.

## Covers, page counts and spine sizes

- **Automatic lookup.** New books (from an import, upload or scan) are looked up automatically on Open Library and Google Books, one at a time. The lookup fills in the cover, description and page count. Each book is tried once, and anything still missing is retried every few hours. You can turn this off in **Settings**.
- **Page counts.** These come from the most commonly published **hardcover** edition. If there isn't one, the paperback is used, then Open Library's median across all editions. A page count you type yourself is never overwritten.
- **Spine thickness** follows the page count: about 0.0028″ per page, plus the boards for a hardback.
- **Series look like a set.** Every book in a series gets the same height, spine style and colour. You can choose each series' colour on the **Series** page, or take it from the first book's cover.

## Spines, the Cozy Nook look and holiday decorations

- **Designed spines.** Books without a spine photo get a spine that looks like a real one:
  - a strip of the cover's own art, or bands in a colour taken from the cover;
  - lettering that suits the genre (fantasy, romance, mystery, sci-fi, children's…), with the title sized to fit;
  - the author's surname and a publisher mark at the foot.

  Every book in a series shares one design, colour and height. To go back to the plain cloth look, use **Look → Spines → Simple** on a bookcase.
- **Spine photos.** On a book's edit page, **📷 Photo of the real spine** lets you pick a photo, turn it upright and drag a box round the spine. The spine then appears on every bookcase at its real proportions.
- **Cozy Nook** is a bookcase style with warm, lit shelves and fairy lights. Its *lived-in look* turns the odd book cover-out and lays a few in stacks. In the builder, select any book and press **F** to lay it flat; flat books next to each other pile into a stack.
- **Holidays & seasons** (Settings) decorate every bookcase for the time of year:
  - a garland or string of lights along each shelf;
  - ornaments in the free space at the ends of shelves;
  - optionally, falling snow or leaves.

  Holidays include Christmas, Halloween, Thanksgiving, Valentine's, St Patrick's, Easter, the Fourth of July and New Year. The school calendar covers back to school, Teacher Appreciation Week and the end of the year, using your own school dates. The seasons fill the gaps between them.

  Turn any of them off, or one bookcase (**Look → Holiday & seasonal decorations**). Preview any time of year with `?season=halloween` or `?date=2027-10-31` in the address.

## Series

The **Series** page shows, for every series:

- its spine colour
- any numbers you don't have
- every shelf at home it is currently spread across

From there you can rename or merge series. You can also create series shelves: either one "Series" bookcase with each series on its own shelf, or a separate bookcase per series. These are smart shelves, so they stay up to date as books are added.

## Reorganising the real shelves

**Reorganise at home** plans a new physical layout:

1. **Check your shelves.** Each shelf code from the import is listed. Widths start out sized to fit today's contents; measure the real ones for a better plan. Untick shelves that hold no books.
2. **Choose how to order books.** The options are:
   - by author
   - all series first
   - by title
   - hardbacks first

   You can also keep series from being split across shelves, give long series their own shelf, and set how full each shelf should be.
3. **Preview, then Apply.** Applying rearranges the digital Bookcases to match the plan. You can still fine-tune it by dragging books in the builder, then use **Save as home locations** in its Settings tab.
4. **Follow the printable lists.** The *take-off* list is grouped by where each book is now; the *put-away* list is grouped by where it's going. Tick books off as you move them, then press **Finish**. **Undo everything** restores the original layout.

## Google Drive folders

The **Admin → Google Drive** page adds Drive folders to the library. Every file becomes an item that opens in, or downloads from, Google Drive. Only the cover pictures are copied to the server.

- **Connect** with one of:
  - a **service account** key — works for private folders: share each folder with the service account's email as a Viewer;
  - an **API key** — works only for folders shared "Anyone with the link".
- **Add a folder** by pasting its link. Every hour Ex Libris re-reads it:
  - new files appear;
  - renamed files are re-titled (unless you edited the title yourself);
  - files removed from Drive are flagged, never deleted.
- **Catalogue Sheet (optional).** A Google Sheet with **Files** and **Topics** tabs, like the Woodworking Catalogue, adds two things:
  - page counts;
  - a searchable contents list for each file, with printed and PDF page numbers and skill levels. Skill levels are guessed from the title unless the Sheet has a *Skill level* column.
  - Rows are matched to files by the Drive ID in *File link*, never by file name.
- **Bookcases…** turns any sub-folder into a bookcase you can arrange by hand:
  - new files in that folder are added to its end automatically;
  - for long magazine runs, "plaque every N issues" adds labelled shelves (e.g. *Fine Woodworking 1–50*).
  - Smart shelves can also use a *Google Drive folder* rule.
- **Home page sections.** Give shelves a section name (for example "Woodworking"). Each section then gets its own heading on the home page.

**Search** covers titles and catalogued contents:
- every word must match, and "quoted phrases" work;
- filter by skill level and kind of publication;
- regular columns (Letters, Q&A…) are hidden unless you ask for them.

**🎲 Surprise me** picks a random project.

### Keeping two libraries apart

Each Ex Libris app has its own database in its own `/data` folder. Folders added to one app never appear in another, and adding a folder never changes your Drive or your Sheets. To run a separate library — for example one for students — install the same image a second time:

- use a different app name and port;
- give it its own data dataset;
- use its own `ADMIN_PASSWORD`;
- add only the folders that library should show.

## Audiobooks

- **Audiobookshelf:** go to **Audio links**, enter the server address, an API token and (optionally) the library id, then click **Save & read catalogue**.
  - Exact title-and-author matches are pre-selected. Similar titles are suggested but never applied unless you choose them.
  - Unmatched titles can be added as audiobook-only books.
  - Nothing is ever deleted.
- **Plex:** same flow. Use the server address and your `X-Plex-Token`. Each album in a Music library counts as one title.
- **Audible:** Audible has no API for reading your library. Add links on a book's edit page (it has a *Search Audible* helper), or add an `Audible URL` column to a spreadsheet import.

## Shelf builder tips

- **Selecting:** click a book to select it. Shift-click selects a range; Ctrl/⌘-click adds to the selection. Dragging a selected book moves the whole selection with it.
- **Keyboard:** **S** = spine out, **C** = cover out, **Enter** = start a new shelf after the selection, **Delete** = remove from the shelf.
- **Decorations:** upload them on the **Decorations** page (transparent PNGs and animated GIFs look best), then click one in the builder to place it.
- **Look:** the **Look** tab has ten bookcase styles. You can also change colours, shelf height, lighting and labels, put a picture behind the books, and set wallpaper around the case.
- **Tidy up** (on the Add tab) sorts the books within each shelf (by author, series, title, colour, height or home location) without moving labels or pictures. It can also rebuild the whole bookcase with one labelled shelf per series or author.
- **Move to another shelf / Copy to…** is on the Selected tab.
- **Smart shelves** keep themselves up to date. Examples: every EPUB, everything with an audiobook link, or one author grouped by series. Use **Convert to hand-arranged** to freeze one and arrange it yourself.

## Development

```sh
npm install
ADMIN_PASSWORD=devpass DATA_DIR=./data LIBRARY_DIRS=./books npm run dev
npm test
```

**Stack:**

- Node 22, Express 5, better-sqlite3 and sharp
- `poppler-utils` for PDF covers
- SortableJS for dragging
- No front-end build step: plain ES modules in `public/js` (the public site) and `admin/` (the admin pages)
