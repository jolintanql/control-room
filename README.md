# SG Control Room

Private demo dashboard with configurable widgets, maps, subject review and simulated camera footage.

## Run on your Mac

```bash
git clone https://github.com/jolintanql/control-room.git
cd control-room
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open http://localhost:8000. Keep Terminal open. Map tiles and external libraries require internet.

## Get updates

From the control-room folder, run `git pull --ff-only`, then refresh your browser. Stop the server with Control+C if you need that Terminal window.

## Edit

The app source is in `dist/index.html`, `dist/js`, `dist/css`, and `dist/data`. Images and videos are in `dist/assets`. All candidate records and camera feeds are fictional demo content.

Browser data and dashboard preferences are stored locally. To transfer data from the hosted app, use DATA > Export JSON there and DATA > Import JSON locally.

Changes made in ChatGPT must be committed to this repository to reach your Mac. Updating the hosted site alone does not update this repository. Ask to sync changes to GitHub after editing.
