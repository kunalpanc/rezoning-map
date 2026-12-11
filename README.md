# Plat: rezoning requests in Raleigh & Durham

Plat is a map of open rezoning requests in **Raleigh** and **Durham**, built only from
official city data.

## What's in this folder

| File | What it is |
|---|---|
| `index.html` | The web page (its structure) |
| `style.css` | How the page looks, including the phone layout |
| `app.js` | What the page does: pins, clicking, the city filter |
| `scripts/fetch_data.py` | Downloads the latest data from the city |
| `data/rezonings.js` | The open cases the map shows (made by the script) |
| `data/rezonings.json` | **Every** case, including approved/denied/withdrawn, for later analysis |
| `data/raw/` | Each city's original answers, untouched, so we can always double-check |

## How to open the map

1. Open the **Terminal** app on your Mac.
2. Paste this and press Return. It starts a small web server that only your computer can see:

   ```bash
   cd ~/Documents/rezoning-map && python3 -m http.server 8000
   ```

3. In your web browser, go to **http://localhost:8000**
4. When you're done, go back to Terminal and press **Control + C** to stop the server.

(Why not just double-click `index.html`? The map tiles come from OpenStreetMap,
which may refuse pages opened straight from a file. The small server avoids that.)

## How to test it on your phone

1. Make sure your phone and Mac are on the same Wi‑Fi.
2. Start the server as above (step 2).
3. In a second Terminal window, run this to find your Mac's address:

   ```bash
   ipconfig getifaddr en0
   ```

4. On your phone, open `http://THAT-ADDRESS:8000` (for example `http://192.168.1.23:8000`).
   If your Mac asks whether to allow incoming connections for Python, click Allow.

## How to get fresh data

```bash
cd ~/Documents/rezoning-map && python3 scripts/fetch_data.py
```

It prints how many cases it saved and the time it pulled them. Reload the
map page to see the update. The "data pulled" date on the page updates too.

## The online version (GitHub Pages)

The site is hosted for free on GitHub Pages. GitHub also refreshes the data
by itself every morning (around 6–7 AM Eastern) using
`.github/workflows/update-data.yml`, so you don't need to run anything.

- **Refresh now:** on GitHub, open the **Actions** tab → **Update rezoning data**
  → **Run workflow**.
- **If a refresh fails** (for example a city's server is down), GitHub emails
  you, and the site keeps showing the last good data. The "data pulled" date on
  the page tells you how fresh it is.
- **Changing the page:** edit the files here, then upload the changed files to
  GitHub (Add file → Upload files). The site updates in a minute or two.

## History ("What's new")

Each morning the data script compares the cities' data with what it saw the
day before and writes down what changed in `data/history.json`:

- **New request**: a case that wasn't in the city's data before
- **Status change**: for example In Process → Approved
- **Hearing set**: a new Planning Commission or Council date (Durham)
- **No longer listed**: a case that disappeared from the city's data

It also saves a small copy of each day's statuses in `data/snapshots/`.

Tracking started on the first run on GitHub. Cases that already existed then
are not counted as "new". For Raleigh, the day a case first appears is the
closest thing to a filing date, because Raleigh doesn't publish one.

**Important:** the real history lives only on GitHub. Running the script on
your own computer makes a separate local history; never upload `data/`
from your computer, or it would replace the real one.

## Rules this project follows

- Only official city data. Nothing is made up.
- If the city doesn't provide a detail, the page says **"not listed"**.
- Zoning codes are explained using the city's own definitions
  (from Raleigh's Zoning Descriptions dataset and its official zoning map).
- The page always shows when the data was last pulled.

## What counts as "open"

- **Raleigh:** cases the city marks "In Process".
- **Durham:** cases Durham City-County Planning marks "Active" on its Zoning
  Change Cases map. Durham's case-tracking system also has a status, but it is
  out of date (it still says "Under Review" for dozens of cases that were
  already approved or heard), so we don't use it for status.

## What Raleigh's data does NOT include

Applicant, date filed, proposed use type, number of units, square footage, and a
project description. The status date is also blank for open cases. These all
show as "not listed". For approved or denied cases, the city's status date is
saved as the decision date.

## What Durham's data does NOT include

Address, applicant, proposed use type (as a separate field), and a reliable
status date. These show as "not listed". Also:

- **Units and square feet** are copied word for word from the city's project
  description when it states them (for example "up to 350 apartment units").
  If the wording is unusual, the field may say "not listed" even though the
  full description, always shown, mentions a size.
- **Acres** are measured from the city's mapped case boundary. Durham doesn't
  list acres as a number, so the page labels these as measured.
- **Official link:** Durham has no web page per case. Each pin links to the
  case's document folder (when the city provides one) and to Durham's general
  Zoning Map Change page.
- Durham planning covers both the City and the County, so some cases are
  outside city limits (often paired with an annexation request).

## Data sources

- City of Raleigh, "Rezoning Requests":
  https://services.arcgis.com/v400IkDOw1ad7Yad/arcgis/rest/services/Rezoning_Case_Boundaries_View/FeatureServer/0
- Durham City-County Planning, "Zoning Change Cases":
  https://webgis2.durhamnc.gov/server/rest/services/ProjectServices/Planning_ZoningCaseComments/MapServer/0
- Durham "Development Cases" (filing dates, project names, map points):
  https://webgis2.durhamnc.gov/server/rest/services/PublicServices/Planning/MapServer/17
