ROCKET BALL - COMPLETE SETUP GUIDE
==================================
Everything is free. You need: a GitHub account and a Cloudflare account.
Works from a phone (use the browser "Desktop site" option on github.com).

WHAT'S IN THIS ZIP (these go in the ROOT of your GitHub repo)
  worker.js                    server code (rooms, matchmaking, rankings, messages)
  wrangler.toml                tells Cloudflare how to deploy (name must be silver-meme)
  public/index.html            the game
  public/version.json          tells players a new version exists
  public/sw.js                 offline/update helper
  public/manifest.webmanifest  lets people install it like an app
  public/icon-192.png, icon-512.png, _headers
  public/admin.html            your private page to post in-game messages (optional)

------------------------------------------------------------------
PART 1 - PUT THE FILES IN GITHUB
------------------------------------------------------------------
1. Unzip RocketBall.zip on your device.
2. Open your repo on github.com. (Already created: the one connected to Cloudflare.)
3. Add file > Upload files. Drag in worker.js, wrangler.toml and the whole "public"
   folder. If your phone cannot upload folders, use Add file > Create new file and
   type the name with the folder, e.g.  public/index.html  (the slash makes the
   folder), paste the file's text, and Commit. Repeat for each file in public/.
   Text files (.js .html .json .toml .webmanifest .txt) can be pasted. The two .png
   icons are optional - skip them if you cannot upload them.
4. If the repo already has an older index.html or worker.js at the top level, replace
   worker.js and wrangler.toml, and DELETE the old top-level index.html (the game now
   lives in public/).
5. Commit changes.

------------------------------------------------------------------
PART 2 - CLOUDFLARE (first time only)
------------------------------------------------------------------
Your Worker is already named silver-meme and connected to GitHub, so each commit
redeploys automatically.
1. dash.cloudflare.com > Workers & Pages > silver-meme > Deployments.
   Wait for the newest build to say Success (1-2 minutes). If it says Failed, open it
   and read the log; the usual cause is a file in the wrong folder.
2. Settings > Build: leave the build command EMPTY, deploy command is
   "npx wrangler deploy" (default). No other settings needed.
3. Free plan is enough. Durable Objects (the server memory for rooms, queue and
   rankings) are created automatically from wrangler.toml.
4. Open https://silver-meme.carsonpenner1.workers.dev - the game should load.
   Menu > Online: the "N online" counter should show a number (not a dash).

------------------------------------------------------------------
PART 3 - TEST IT (2 minutes)
------------------------------------------------------------------
- Open the game address on two devices (or two browser tabs). In both: Online >
  1 v 1 > Find Match. They should pair up within a few seconds.
- Alone: Find Match drops you into free play; after ~20 seconds bots fill the match.
- Online > Leaderboard shows ranked players after the first finished ranked game.
- Online > Create Party gives a 4-letter code a friend can enter under Join.

------------------------------------------------------------------
PART 4 - AUTO-UPDATES (how you ship a new version)
------------------------------------------------------------------
1. Replace public/index.html in GitHub with the new game file.
2. Edit public/version.json: set "v" to the new build number (shown bottom-left of the
   menu in the game, e.g. 2026.12.05.6) and write a few lines in "notes".
3. Commit. Cloudflare redeploys; every open game notices within ~5 minutes (or when
   the tab is focused) and shows "A new version is ready" with an Update now button.
   With Auto-update ON (default) it reloads itself while the player is on the menu.

------------------------------------------------------------------
PART 5 (OPTIONAL) - POST IN-GAME MESSAGES
------------------------------------------------------------------
1. Cloudflare > Workers & Pages > silver-meme > Settings > Variables and Secrets >
   Add. Type: Secret. Name: ADMIN_KEY. Value: a long password only you know (8+
   characters). Save and deploy.
2. Visit https://silver-meme.carsonpenner1.workers.dev/admin , enter the key, type a
   message and press Post. Every player sees it as a popup next time they open the
   game, and in Updates > Messages.
If you skip this, nothing else is affected.

------------------------------------------------------------------
TROUBLESHOOTING
------------------------------------------------------------------
- "- online" never turns into a number: the Worker has not deployed the new
  worker.js yet, or the name in wrangler.toml is not silver-meme.
- Build fails: make sure wrangler.toml and worker.js are at the repo ROOT and the
  game files are inside public/.
- Game does not update: check public/version.json "v" differs from the build number
  the player has.
- Matchmaking never pairs: both players must use the same address and pick the same
  size (1v1, 2v2, 3v3). With nobody else online, bots fill in after ~20 s by design.
- School Wi-Fi blocks the address: try a phone hotspot to confirm it is the network.
- Free limits: 100,000 Worker requests per day. Idle players cost almost nothing.

------------------------------------------------------------------
USING A DOWNLOADED HTML COPY (less likely to be blocked by school filters)
------------------------------------------------------------------
- Players can download the game: open  https://silver-meme.carsonpenner1.workers.dev/download
  (saves RocketBall.html) and play it from their device. Solo modes work offline.
- A downloaded copy checks your server's version.json when it opens (if the address is
  reachable). When a newer version exists a banner appears; "Get update" downloads the new
  file. Players then replace their old copy. It cannot replace itself (browsers forbid it).
- Online play, rankings and the online counter still need the server address to be reachable.
- Copies older than build 2026.12.05.6 have no update check; they need one fresh download.
