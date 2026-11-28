# Alumni Search Exporter

A small Chrome extension that turns LinkedIn **people search results for one college** into a CSV file you can
open in Excel or Google Sheets.

You can collect:

- **people matching keywords** at your college (for example `founder`, `entrepreneur`, `CEO`), or
- **everyone LinkedIn shows for your college**, with no keyword.

It runs inside your own logged-in Chrome, reads only the search result pages, waits between pages like a person
reading, and stops by itself if LinkedIn shows any warning. Nothing is sent anywhere: the data stays in your
browser until you export it.

It was built for a B.Tech project at LNMIIT, where it was used to build a list of 354 alumni entrepreneurs from
73 search pages without a single warning from LinkedIn.

> **Read this first.** LinkedIn's User Agreement does not allow automated collection of its data. This tool keeps
> the volume low and the pace slow, but using it is still **at your own risk**, and LinkedIn can restrict an account
> it thinks is automated. Use it for genuine purposes (alumni outreach, college research), keep the data private,
> and never use it for spam or to sell data. See [Safety and responsible use](#safety-and-responsible-use).

---

## Install (5 minutes, no coding)

Works in **Google Chrome**, **Microsoft Edge** and **Brave** on Windows, macOS and Linux.

1. **Download the code.** On this GitHub page click the green **Code** button, then **Download ZIP**.
   Unzip it anywhere (for example your Desktop).
2. **Open the extensions page.** In the address bar type `chrome://extensions` and press Enter
   (Edge: `edge://extensions`, Brave: `brave://extensions`).
3. **Turn on Developer mode** with the switch in the top-right corner (Edge: on the left).
4. Click **Load unpacked** and select the **`extension`** folder inside the unzipped folder
   (the folder that contains `manifest.json`).
5. **Pin it.** Click the puzzle-piece icon in the toolbar and pin **Alumni Search Exporter**.

That's it. Chrome may show a "Developer mode extensions" notice on start-up; you can close it.

## Use it

### Step 1 - pick your college

1. Log in to LinkedIn in the same Chrome.
2. Search for anything in the top search bar, then click **People**.
3. Click **All filters**, find **School**, tick your college, and click **Show results**.
4. Click the extension icon and press **Use this tab**. The college's numeric **school ID** appears
   (for LNMIIT it is `15132857`). You only need to do this once per college.

You can also type a school ID you already know, or one a friend gives you.

### Step 2 - choose who to collect

- **People matching keywords:** type one keyword per line, for example

  ```
  founder
  entrepreneur
  CEO
  co-founder
  ```

  Each keyword is searched in turn with your college filter, and people found by several keywords are saved once,
  with all their keywords in the `found_by` column.

- **Everyone from this college:** collects whatever LinkedIn shows for the college with no keyword.

### Step 3 - start and wait

Press **Start**. The LinkedIn tab moves through the result pages on its own, and a small box in the bottom-right
corner shows progress and a countdown to the next page.

- Keep that LinkedIn tab **open**; it works best if the tab stays visible. You can use other windows meanwhile.
- Press **Stop** in the box or in the popup at any time. Progress is saved after every page.
- Press **Resume** in the popup to carry on later (for example the next day after the daily limit).

### Step 4 - export

Open the popup and press **Export CSV**. The file is named like `alumni_LNMIIT_2026-11-28.csv` and has these columns:

| Column | What it is |
|---|---|
| `name` | Name shown on the result card |
| `headline` | The person's LinkedIn headline |
| `location` | City / country shown on the card |
| `current_or_past` | The line LinkedIn shows when your keyword matches a role, e.g. `Current: Founder at XYZ` |
| `profile_url` | Link to the profile (clean, without tracking parameters) |
| `found_by` | Which keywords found this person (`(everyone)` for the no-keyword mode) |
| `school_id` | The college filter used |
| `first_seen` | Date the person was first saved |

Data from different runs and colleges is kept together until you press **Clear saved data**; use the `school_id`
column to tell colleges apart.

## Settings

Open **Safety settings** in the popup.

| Setting | Default | Notes |
|---|---|---|
| Seconds between pages | 8 to 16 | Random wait in this range before each page. It cannot go below 6 seconds. |
| Max pages per search | 100 | LinkedIn itself shows at most 100 pages (about 1,000 people) per search. |
| Max pages per day | 100 | The run pauses when this is reached; press **Resume** the next day. |

Between two keywords the extension also takes a 30 to 60 second break.

## Limits you should know

- **About 1,000 people per search.** LinkedIn stops at 100 pages of 10 results. For a big college, run several
  keywords (roles such as `engineer`, `manager`, `founder`; cities; companies). Duplicates are merged automatically.
- **Monthly search limit on free accounts.** LinkedIn limits how many people searches a free account can do in a
  month (the exact number is not published; estimates are a few hundred). If the limit message appears, the
  extension stops on its own. Spread big jobs over several days.
- **Only what the search shows.** People who have not added the college to their LinkedIn education, or whose
  profiles are hidden from search, will not appear.
- **Layout changes.** LinkedIn changes its pages from time to time. If results stop being read, see
  [Troubleshooting](#troubleshooting).

## Safety and responsible use

The extension was designed to behave like a careful person:

- it runs in **your own** logged-in browser, with no DevTools and no separate bot browser;
- it reads **only search result pages** and never opens individual profiles;
- it waits **8-16 seconds** between pages, takes longer breaks between keywords and has a **daily page cap**;
- it **stops at once** if LinkedIn shows a commercial use limit, a security check, an "unusual activity" notice or a
  login page;
- it does **not** fake mouse movements or try to hide what it is doing.

Even so, automated collection is against LinkedIn's User Agreement, so:

- use your own account, keep runs small, and stop for a few days if you ever see a warning;
- use the data only for the purpose you collected it for (for example your college's alumni or entrepreneurship
  cell), keep it private, and delete it when you no longer need it;
- do not publish the CSV, do not message people in bulk, and do not sell or share the data;
- respect privacy laws that apply to you (in India, the Digital Personal Data Protection Act, 2023).

This project is not affiliated with or endorsed by LinkedIn. LinkedIn is a trademark of LinkedIn Corporation.

## Troubleshooting

**"No School filter found in this tab."** Make sure you are on a **People** search page and the **School** filter is
applied (the URL contains `schoolFilter`). Then press **Use this tab** again.

**The run stops with "Could not read any results on this page".** LinkedIn probably changed its layout. Make the
window wide (LinkedIn uses a different layout in narrow windows), reload the tab and press **Resume**. If it keeps
happening, open an issue with a screenshot of the page (blur the names).

**The run stops with "LinkedIn showed a limit or a security check".** Do not retry straight away. Complete any
check LinkedIn asks for, wait a day or more, then press **Resume**.

**Nothing happens after Start.** Reload the LinkedIn tab once (the extension only attaches to pages loaded after it
was installed) and press **Resume** or **Start** again.

**The countdown is slower than the settings say.** Chrome slows down timers in background tabs. That only makes the
run slower (and gentler); keep the tab visible if you want the normal pace.

**Excel shows strange characters.** Open the CSV with Excel's *Data > From Text/CSV* and choose UTF-8, or open it in
Google Sheets. (The file already includes the marker Excel needs, so this is rare.)

## Update or remove

- **Update:** download the new ZIP, replace the old folder, then press the reload icon on the extension's card in
  `chrome://extensions`. Your saved data is kept.
- **Remove:** press **Remove** on the extension's card. This also deletes the data saved inside the extension, so
  export first.

## How it works (for developers)

```
extension/
├── manifest.json   Manifest V3; only "storage" plus access to linkedin.com
├── shared.js       settings, safety floors, search URL builder, CSV export
├── content.js      runs on linkedin.com: reads the result cards, saves them, waits, opens the next page
├── popup.html/.js  the popup UI (school, keywords, settings, start/stop/resume, export)
└── icons/
```

- The popup saves a job (school ID + list of keywords) in `chrome.storage.local` and opens the first search page
  with a `#ase-job=<id>` marker, so only that tab runs the job.
- On every search page the content script waits for the results, scrolls gently so lazy-loaded cards appear, and
  reads each card without relying on LinkedIn's class names: it starts from each `/in/<profile>` link, ignores links
  that are only "mutual connection" mentions, and walks up to the largest block that holds only that person.
- Every person is stored once, keyed by the profile URL, with the keywords that found them.
- Then it waits a random time and loads `&page=N+1`, until there is no next page, the page cap is reached, or
  LinkedIn shows a warning.

To work on it, edit the files and press reload on the extension card in `chrome://extensions`.

## License

[MIT](LICENSE). Provided as-is, without warranty; you are responsible for how you use it.
