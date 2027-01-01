# Sheila, the Assistant

<p align="center"><img src="sheila.jpg" alt="Sheila" width="480"></p>

**Meet Sheila.** She runs the back office of your criminal career from a Telegram chat.

While you're away, she watches the clock. She tells you when you've landed, who mugged you, when a bounty lands on your head and when your course is done.

When there's money to make, she does the sums: which foreign items pay best, how much cash to bring, when the shelves may refill and who looks worth attacking.

She only advises. You pull the trigger.

## Disclaimer

Sheila is an unofficial fan-made tool. She is not made, endorsed or supported by Torn, Telegram, Cloudflare, GitHub or the data providers.

She is provided as is, with no guarantee. Prices, stock, restock times, fair fight figures and alerts can be wrong, late or missing. You make every decision in the game, and the author is not responsible for lost money, items, stats or account action.

You run your own copy and are responsible for keeping your keys safe and for following Torn's rules.

## Alerts

| Alert | When |
|---|---|
| Flight departed, landing soon, landed | The landing warning comes 3 minutes before |
| Attack or mugging | With your life at that moment |
| Bounty placed on you | Checked every 5 minutes |
| Organized crime | Status changes, team now full, ready time (full teams only), or no longer in one |
| Energy or nerve full | Held while you are flying or abroad |
| Drug or booster cooldown over | Held while you are flying or abroad |
| Education and virus coding finished | On completion |
| Rent ending | 3 days or less left |
| Messages and other events | As they arrive |
| Daily report | 8am |
| Mid-flight update | Watched items at your destination sell out or restock (or the top 3 if none are watched) |
| Cashier's Check reminder | 23 hours after you are outbid or your auction sells |
| Fly now | A watched foreign item is expected to restock as you land |

Sheila checks for alerts once a minute. Replies are instant once the webhook is on (step 7 of Setup).

Sheila talks with a cool, cheeky tone, including a short remark before any list. Attack and bounty alerts stay plain.

## Buttons and commands

Type `/` or tap **Menu** in Telegram to see every command. Sheila sets this list up herself.

| Command | Shows |
|---|---|
| `/next` | What to do now (gym, crimes, refills, organized crime, rent, bounty, watched restocks, best flight), as a short briefing written by AI |
| `/foreign` | Profitable foreign stock: profit is the higher of sell or market price, minus buy price. Highest trip profit first, sold-out items last, and only your destination's items while you fly there |
| `/filter` | Wallet filter on or off (on by default) |
| `/budget 500k` | Filter by your own amount instead of your wallet |
| `/restocks_…` | Recorded restock times for a watched item (link in Watching) |
| `/targets` | Players near 3x fair fight who can be attacked now |
| `/level` | High-level, weaker, inactive players for experience |
| `/ff 1234567` | Fair fight and status of one player (ID or profile link) |
| `/hunt` | Bounties on players you can attack now, highest reward first |
| `/data` | How much stock history has been collected |
| `/history 2` | Delete chat messages after 2 hours (default 3, up to 47, `off` to keep them) |
| `/bountymin 500k` | Lowest bounty shown (default $20,000) |
| `/bountyff 2` | Highest fair fight shown (default 2.5x) |
| `/watching` | Watched items and expected restock times |
| `/best` | Most profitable flights per minute |
| `/overnight` | Long flights to fit 8 hours of sleep |
| `/flights` | Flight times |
| `/stats` | Bars, battle stats, work stats, job points, organized crime |
| `/networth` | Where your money is |
| `/skills` | Skill levels |
| `/report` | Daily summary |
| `/list` | Running countdowns |
| `/timer 2h30m Auction ends` | Your own countdown |
| `/clear` | Removes your own timers |
| `/help` | Command list, and brings back the buttons |

At Torn, the wallet filter and every "bring" amount include the flight ticket (standard and airstrip), so you can still fill your load. Once you have left, the ticket is already paid.

Attack alerts come from your Torn attack log and stay in the chat for 24 hours.

**Restock timing:** Sheila times how long each item takes to come back after selling out. With 3 or more timings that mostly agree (within 20 minutes), a sold-out item is predicted from that delay; otherwise the same-hour comparison is used. It only helps when the delay is longer than your flight.

## API key use (Torn API terms)

> [!IMPORTANT]
> Read this before adding your key.

You run your own copy, so your keys stay in your own Cloudflare account. The author receives nothing.

| Data storage | Data sharing | Purpose of use | Key storage & sharing | Key access level |
|---|---|---|---|---|
| Persistent in your own Cloudflare account, until you delete the Worker: chat ID, settings, timers, watch list, alert state, 90 days of public stock history | Alerts go to your own chat through Telegram. `/next` sends your suggested moves (energy, nerve, crimes, rent, trip, and any suggested bounty target) to Cloudflare Workers AI in your own account, without any keys. Nobody else | Personal gain: game alerts and trading suggestions | Stored as a Cloudflare secret and used only for automation. Not shared | Limited |

Optional fair fight: the separate `FFS_KEY` and the IDs of players you check are sent to [FFScouter](https://ffscouter.com), which stores the key. Read its terms before turning it on.

Stock data is downloaded from YATA and Prometheus. None of your data or keys is sent to them.

Sheila uses only the official Torn API. She does not scrape pages, make requests to the game site or perform actions for you.

## Setup

About the accounts: you need Telegram, Torn, GitHub and Cloudflare. Everything can be done in a phone browser.

> [!CAUTION]
> **Never put a key, token or passcode in any file, message or screenshot you share.** A public repository can be read by anyone, including its history. Deleting a file does not remove it. If a key leaks, replace it at once.

### Step 1: Create the Telegram bot

1. In Telegram, open **@BotFather** (blue tick).
2. Send `/newbot`.
3. Type a display name, then a username ending in `bot`.
4. Copy the **token** it gives you. This is `TG_TOKEN`.

### Step 2: Create the Torn API key

1. In Torn, open **Settings**, then **API Keys**.
2. Create a key with **Limited Access**.
3. Copy it. This is `TORN_KEY`.

### Step 3: Put the files on GitHub

1. Sign in at github.com and create a new repository.
2. Tap **Add file**, then **Upload files**.
3. Choose `worker.js`, `wrangler.jsonc` and `README.md`.
4. Tap **Commit changes**.

### Step 4: Connect Cloudflare

1. Sign in at dash.cloudflare.com and open **Workers & Pages**.
2. Select **Create application**, then **GitHub**, and allow access if asked.
3. Select your repository.
4. Set the project name to `sheila` (it must match `wrangler.jsonc`).
5. Check that the deploy command is `npx wrangler deploy`.
6. Select **Save and Deploy**, and wait for the build to succeed.

### Step 5: Add the secrets

1. Open the `sheila` Worker, then **Settings**.
2. Under **Variables and Secrets**, select **Add**.
3. Choose the type **Secret** and add each of these:

   | Name | Value |
   |---|---|
   | `TG_TOKEN` | Bot token from step 1 |
   | `TORN_KEY` | Torn key from step 2 |
   | `PASSCODE` | Any private phrase you choose |

4. Select **Deploy** to apply them.

### Step 6: Link your chat

1. Open your bot in Telegram and tap **Start**. Sheila introduces herself within 2 minutes.
2. Send your passcode, exactly as you typed it in Cloudflare.
3. Wait up to 2 minutes for her command menu. Only this chat can use the bot.

### Step 7: Turn on instant replies

1. Copy your Worker's address from Cloudflare (it ends in `workers.dev`).
2. Add `/setup` to the end and open it **once** in your browser.
3. Send `/help` to check that the reply comes at once.

### Step 8 (optional): Fair fight and target lists

Follow the Fair fight section below.

### Updating Sheila

1. In GitHub, tap **Add file**, then **Upload files**.
2. Choose the new files (same names) and tap **Commit changes**.
3. Cloudflare deploys them automatically. Your secrets and data stay.

### If something goes wrong

| Problem | Check |
|---|---|
| Build failed | The three files are at the top level of the repository, and the Worker is named `sheila` |
| No reply to the passcode | All three secret names are spelled exactly, then wait 2 minutes |
| "Bot problem" about the key | `TORN_KEY` is correct and has Limited Access |
| Replies are slow | Do step 7 again |
| Buttons are gone | Send `/help` |

## Fair fight (optional)

Estimates come from [FFScouter](https://ffscouter.com).

> [!WARNING]
> FFScouter stores your key and related data until you delete your account. Read its data policy first.

1. In Torn, create a **separate** API key.
2. Register that key on ffscouter.com.
3. In Cloudflare, add it as a secret named `FFS_KEY` (same way as step 5).
4. Send `/targets` to check that it works.

Delete the key in Torn to revoke access.

## AI wording

`/next` is worded by an AI model on Cloudflare Workers AI. The code picks the moves and figures. If the AI is unavailable, slow, or leaves out or invents a figure, Sheila sends the plain list. The free allowance of 10,000 Neurons a day is about 150 replies (estimate) and resets at 00:00 UTC.

## Settings

Change these at the top of `worker.js`, then commit.

| Setting | Default | Meaning |
|---|---|---|
| `AI_MODEL` | Llama 3.3 70B | Model that words `/next` |
| `CAPACITY` | 18 | Items carried per trip |
| `TICKET` | `airstrip` | `standard`, `airstrip`, `wlt` or `business` |
| `SPARE_CASH` | 500000 | Spare cash that triggers a vault warning |
| `SELL_FEE` | 0.05 | Allowance for selling fees |
| `RENT_WARN_DAYS` | 3 | Days before rent ends |
| `REPORT_HOUR` | 8 | Daily report hour, 0 to 23 |
| `LAND_WARN_MIN` | 3 | Minutes of warning before landing |
| `TZ` | `Asia/Kuala_Lumpur` | Time zone |

## Files

- `worker.js`: the bot
- `sheila.jpg`: her picture, shown at the top of this page
- `wrangler.jsonc`: Cloudflare configuration, including the one-minute schedule

Sheila records restock times and compares the same hour over the previous 3 days. A fly-now alert needs a restock in that hour on at least 2 of them. These are estimates.

Flight times come from Torn wiki figures and vary by about 3%. Foreign stock data comes from YATA and Prometheus, using whichever is newer for each country. It may be out of date by the time you land.

## Future plans

Upgrades to restock prediction:

- Compare selling speed as well as restock hour, allowing for community events
- Show a time window with a confidence level
- Check predictions against what happened, to show how often they are right
- Forecasting, once enough history is collected (recorded silently for 90 days, see `/data`)
- Time the arrival by how fast the item sells

Chat with Sheila using an AI model:

- Answer typed questions in her own voice, using your current stats and stock data
- `/next` is already worded by Cloudflare Workers AI; typed chat would come next
- Chat only: alerts and figures stay as they are, and she still never plays for you
- Disclose the AI in the API key table before release

## License

Sheila's code is released under the [MIT License](LICENSE).
