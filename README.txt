CHECK ENGINE LEAGUE - COMPLETE SETUP GUIDE
==========================================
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
1. Unzip CheckEngineLeague.zip on your device.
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
   menu in the game, e.g. 2026.12.06.1) and write a few lines in "notes".
3. Commit. Cloudflare redeploys; every open game notices within ~5 minutes (or when
   the tab is focused) and shows "A new version is ready" with an Update now button.
   With Auto-update ON (default) it reloads itself while the player is on the menu.

------------------------------------------------------------------
PART 5 (OPTIONAL) - HOME BANNER, IN-GAME MESSAGES, GEMINI
------------------------------------------------------------------
Home banner: the strip at the top of the home screen shows whatever text you set on the
admin page. Leave it empty and no banner is shown.
Gemini (optional): add a second Secret named GEMINI_API_KEY (a free key from Google AI
Studio). On the admin page you can then press Generate to have Gemini write a banner
line, edit it, and Use it - or switch on Auto to get a fresh line every day (a daily cron
trigger in wrangler.toml runs it). Without a key everything still works manually.
Messages: 
1. Cloudflare > Workers & Pages > silver-meme > Settings > Variables and Secrets >
   Add. Type: Secret. Name: ADMIN_KEY. Value: a long password only you know (8+
   characters). Save and deploy.
2. Visit https://silver-meme.carsonpenner1.workers.dev/admin , enter the key, type a
   message and press Post. Every player sees it as a popup next time they open the
   game, and in Updates > Messages.
If you skip this, nothing else is affected.

------------------------------------------------------------------
ACCOUNTS, RANKS, LEADERBOARD, FORFEIT
------------------------------------------------------------------
- Home screen > rank card > "Sign in / Sign up": username + email + password. Signing in
  keeps your rating and wins on any device. Guests can still play ranked; their rank lives
  on that device. Caveats: the email is NOT verified and there is no password reset yet.
- Ranks: Bronze, Silver, Gold, Platinum, Diamond, Champion, Mechanic. Everyone starts at
  Bronze (800). Wins raise your rating, losses lower it.
- Leaderboard (Online > Leaderboard) is ordered by most wins all time, with names.
- Pause > Forfeit (or quitting/closing the tab during a ranked match) counts as a loss.
  Settings > Forfeit prompt turns the confirmation off.

------------------------------------------------------------------
BOT LAB (MACHINE LEARNING)
------------------------------------------------------------------
Home > Bot Lab. The bots' brains are 13 tunable numbers. The lab learns better ones with
evolution strategies: it plays bot-vs-bot matches in a fast simulator, keeps the variations
that score more, and repeats. Train, Test vs default, Reset, and copy/paste a brain to
share it. Bots in your matches use the trained brain when "Use trained bots" is On.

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
  (saves CheckEngineLeague.html) and play it from their device. Solo modes work offline.
- A downloaded copy (build 2026.12.06.1 or newer) UPDATES ITSELF: when it opens and finds a
  newer version on your server, it downloads it, stores it inside the browser and runs it
  immediately - next time the old file opens it runs the newest version it has fetched.
  Players do not have to replace the file. (If the server cannot be reached it just runs
  what it has.)
- Copies from builds 2026.12.05.1-.6 show a banner; pressing "Get update" downloads the new
  file once, and that new file updates itself from then on. Copies older than .5 have no
  update check and need one fresh download.
- Online play, rankings and the online counter still need the server address to be reachable.


ADMIN PANEL (/admin.html on your Worker URL, sign in with ADMIN_KEY)
- Dashboard: players, accounts, matches today, forfeits, rank spread
- Banner: text + colour + live preview, Gemini drafts/auto-daily
- Messages: post pop-ups, delete old ones
- Players: search, hide from leaderboard, set rating, rename, reset
- Server: maintenance mode (pauses online play, shows your message), season reset (type WIPE)

TRICKSHOT MODE: low gravity + unlimited flips (a fresh flip the moment the last one ends). Flip resets work in every mode: touch the ball with your car's wheels in the air to get your flip back.

RANDOM TRAINING: Training menu > Randomized Training > Striker / Aerial / Saves at Easy, Medium or Hard. Every shot rolls a new ball speed, position and angle.

GARAGE: live rotating car preview (wheel colour/glow, paint, topper, boost colour+style, goal explosion type+colour with a Preview button). Cosmetics are local: other players see their own settings. Name tags float over other players' cars (Options > Name tags).
