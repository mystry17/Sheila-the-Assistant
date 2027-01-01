// Sheila: Torn City -> Telegram bot for Cloudflare Workers.
// No keys go in this file. Add them as secrets in the Cloudflare dashboard.
let TORN_KEY = '', TG_TOKEN = '', PASSCODE = '', CHAT = '';
let lastWallet = Infinity;
let FFS_KEY = '';   // a separate Torn key, registered with FFScouter
let BUDGET;   // undefined: use the wallet, 'all': no filter, number: your own amount

// Button label -> the command it runs, grouped by row: the first button has
// its own row, then two to a row.
const BUTTONS = {
  '🎯 Next move': '/next',
  '🌍 Foreign stock': '/foreign', '💰 Best flights': '/best',
  '😴 Overnight': '/overnight', '✈️ Flight times': '/flights',
  '👀 Watching': '/watching', '👛 Wallet filter': '/filter',
  '⚔️ Targets': '/targets', '📈 Level targets': '/level',
  '💵 Bounty hunt': '/hunt', '📋 Report': '/report',
  '📊 My stats': '/stats', '🧠 Skills': '/skills',
  '🏦 Networth': '/networth', '⏰ Countdowns': '/list',
  '⏱ 30m timer': '/timer 30m Timer', '⏱ 1h timer': '/timer 1h Timer'
};

// The list Telegram shows when you type / or tap the menu button
const MENU = [
  ['next', 'What to do now'], ['foreign', 'Profitable foreign stock'], ['best', 'Most profitable flights'],
  ['overnight', '8 hour sleep picks'], ['flights', 'Flight times'], ['watching', 'Your fly-now alerts'],
  ['filter', 'Wallet filter on or off'], ['budget', 'Your own budget (add amount)'],
  ['targets', 'Fair fight targets'], ['level', 'Leveling targets'], ['ff', 'Check a player (add ID)'],
  ['hunt', 'Bounties you can claim now'], ['bountymin', 'Lowest bounty (add amount)'],
  ['bountyff', 'Highest fair fight (add number)'], ['report', 'Daily summary'], ['stats', 'Bars and stats'],
  ['skills', 'Crime and other skills'], ['networth', 'Where your money is'], ['list', 'Show countdowns'],
  ['timer', 'New countdown (add time)'], ['clear', 'Remove your own timers'],
  ['history', 'Hours before messages are deleted'], ['data', 'Stock history collected'], ['help', 'Bring back the buttons']
];

// What she says to someone who has not entered the passcode yet
const HELLO = 'Hi, I\'m Sheila, or you might recognise me as The Assistant. I watch your Torn account, ' +
  'flag trouble, time your flights and tell you what\'s worth doing.\n\n' +
  'I hear someone referred you. Passcode, please. Then let me see what I can do for you.';

// And once the passcode checks out
function welcome() {
  return 'Looks like it checks out. Here\'s the menu of my services:\n\n' +
    MENU.map(m => '/' + m[0] + '  ' + m[1]).join('\n') +
    '\n\nPlease remember, I am The Assistant, not The Slave, okay? I can guide and navigate you, ' +
    'not do your bidding. Remember that.';
}

const isStart = m => Boolean(m && (m.text || '').trim().split(/[\s@]/)[0] === '/start');

async function setMenu() {
  try {
    await tg('setMyCommands', { commands: MENU.map(m => ({ command: m[0], description: m[1] })) });
  } catch (e) {
    console.log(String(e.message).split(TG_TOKEN).join('***'));
  }
}

const RENT_WARN_DAYS = 3;
const CAPACITY = 18;
const SPARE_CASH = 500000;   // warn if carrying this much more than the flight needs          // items you can carry per trip
const TICKET = 'airstrip';    // 'standard', 'airstrip', 'wlt' or 'business'
const SELL_FEE = 0.05;        // allowance for selling fees
const TZ = 'Asia/Kuala_Lumpur';
const REPORT_HOUR = 8;        // daily report time, 0 to 23
const LAND_WARN_MIN = 3;      // warning before landing

// [name, standard, airstrip, wlt, business (minutes), standard ticket cost]
// Torn wiki figures, without the travel book. Real flights vary by about 3%.
const PLACES = {
  mex: ['Mexico', 24, 17, 12, 7, 6500], cay: ['Cayman Islands', 33, 23, 17, 10, 10000],
  can: ['Canada', 39, 27, 19, 12, 9000], haw: ['Hawaii', 127, 89, 63, 38, 11000],
  uni: ['United Kingdom', 151, 106, 75, 45, 18000], arg: ['Argentina', 158, 111, 79, 47, 21000],
  swi: ['Switzerland', 166, 116, 83, 50, 27000], jap: ['Japan', 213, 149, 107, 64, 32000],
  chi: ['China', 229, 160, 114, 69, 35000], uae: ['UAE', 257, 180, 128, 77, 32000],
  sou: ['South Africa', 282, 197, 141, 85, 40000]
};

function now() { return Math.floor(Date.now() / 1000); }

// Remember a countdown. A time in the past or empty means nothing is running.
function track(s, key, at, text) {
  if (at && at > now()) s.timers[key] = { at: at, text: text };
  else delete s.timers[key];
}

// Everyday messages get her cool, cheeky voice, picked at random so she doesn't
// repeat herself. Serious alerts stay plain and professional.
function pick(lines) { return lines[Math.floor(Math.random() * lines.length)]; }

async function fireDue(s) {
  for (const k of Object.keys(s.timers)) {
    if (s.timers[k].at <= now()) {
      await send(s.timers[k].text);
      delete s.timers[k];
    }
  }
}

async function checkTorn(s) {
  const d = await torn('user?selections=travel,education,notifications,bars,cooldowns');

  const t = d.travel || {};
  s.away = t.time_left > 0 || Boolean(t.destination && t.destination !== 'Torn');
  const eta = t.arrival_at || (t.time_left ? now() + t.time_left : 0);
  s.flyingTo = eta > now() ? countryCode(t.destination) : '';
  s.eta = eta;
  if (eta > now() && !(s.timers.travel && Math.abs(s.timers.travel.at - eta) < 60)) {
    await send('🛫 ' + pick(['Off to ' + t.destination + '. Try to look like you have a plan.',
      t.destination + ', then. I\'ll keep count while you nap.',
      'Airborne for ' + t.destination + '. Don\'t expect me to wave.']) +
      '\nLands ' + clock(eta) + ' (in ' + left(eta) + ').');
  }
  track(s, 'travel', eta, '✈️ Landed: ' + t.destination + '. ' + pick([
    'Try not to waste it. /next', 'You\'re welcome for the reminder. /next',
    'Move. Standing around is how people get robbed. /next']));
  track(s, 'preland', eta ? eta - LAND_WARN_MIN * 60 : 0, '🛬 Landing in ' + LAND_WARN_MIN + ' min: ' +
    t.destination + '. ' + (t.destination === 'Torn'
      ? pick(['Sell, then vault it. In that order.', 'Sell fast. Your pockets are not a vault.'])
      : pick(['Buy, then leave. No sightseeing.', 'Wallet out, shop, back on the plane.'])));

  const cur = (d.education || {}).current;
  track(s, 'education', cur && cur.until, '🎓 ' + pick(['Course finished. You\'re almost educated. Pick the next one.',
    'Class is over. Enrol again before you forget how.']));

  await readyAlerts(s, d);

  const msgs = (d.notifications || {}).messages || 0;
  if (msgs > (s.msgs || 0)) await send('✉️ ' + msgs + ' unread message(s). ' + pick(['Someone wants you. Imagine that.',
    'I don\'t read them for you.', 'Popular today, are we?']));
  s.msgs = msgs;

  // The attack log is the reliable source. Event wording is only the backup.
  let logged = false;
  try {
    await checkAttacks(s, (d.bars || {}).life);
    logged = true;
  } catch (e) {
    const why = String(e.message).split(TORN_KEY).join('***');
    console.log(why);
    if (s.attackError !== why) await send('⚠️ Cannot read your attack log: ' + why);
    s.attackError = why;
  }

  // Torn limits how many event records can be read in a day, so ask only for new ones
  let feed;
  try {
    feed = await torn('user/events?limit=25' + (s.lastEvent ? '&from=' + s.lastEvent : ''));
    s.eventError = '';
  } catch (e) {
    const why = String(e.message).split(TORN_KEY).join('***');
    console.log(why);
    if (s.eventError !== why) await send('⚠️ Cannot read your events: ' + why);
    s.eventError = why;
    return;
  }
  const events = Object.values(feed.events || {}).sort((a, b) => a.timestamp - b.timestamp);
  if (!events.length) return;
  if (s.lastEvent) {
    const fresh = events.filter(e => e.timestamp >= s.lastEvent && !s.seen.includes(e.id)).slice(-10);
    const life = (d.bars || {}).life;
    for (const e of fresh) {
      const attacker = String(e.event).match(/XID=(\d+)/i);
      const text = String(e.event).replace(/<[^>]+>/g, '').replace(/\s*\[view\]/gi, '').trim();
      // Matches "X attacked you", "mugged you", "hospitalized you" and "you were attacked"
      if (/\b(attacked|mugged|hospitali[sz]ed) you\b|\byou (were|have been) (attacked|mugged|hospitali[sz]ed)\b/i.test(text)) {
        if (!logged) {
          await send('🚨 ATTACK\n' + text + (life ? '\nLife now: ' + life.current + '/' + life.maximum : '') +
            (attacker ? await attackerNote(attacker[1]) : ''), ATTACK_HOURS);
        }
      } else {
        await send('🔔 ' + text);
      }
      // Outbid, or your item sold: the money waits as a Cashier's Check for 24 hours
      const due = e.timestamp + 23 * 3600;
      if (/\boutbid\b|\byour\b.*\bauction\b.*\bsold\b/i.test(text) && due > now()) {
        s.timers['custom_check' + e.id] = { at: due,
          text: "🧾 Your Cashier's Check is back in about an hour. Cash it, vault it. Don't get sentimental." };
        await send("🧾 Money's parked. I'll nag you at " + clock(due) + " to cash that Cashier's Check.");
      }
    }
  }
  s.lastEvent = events[events.length - 1].timestamp;
  s.seen = events.filter(e => e.timestamp === s.lastEvent).map(e => e.id);
}

// Attacks on you. The first run also reports any from the last 24 hours.
async function checkAttacks(s, life) {
  // Only attacks since shortly before the last good check (the overlap catches long fights)
  const checked = now(), from = (s.attackChecked || checked - 86400) - 900;
  const res = await fetch('https://api.torn.com/user/?selections=basic,attacks&limit=25&from=' + from + '&key=' + TORN_KEY);
  const d = await res.json();
  if (d.error) throw new Error('Torn (attacks): ' + d.error.error);
  if (!d.player_id || !d.attacks) throw new Error('Torn (attacks): no attack list returned');
  const me = d.player_id, since = s.lastAttack || now() - 86400, done = s.attacks || [];
  const fresh = Object.entries(d.attacks || {}).map(([id, a]) => ({
    id: String(a.code || a.id || id),
    at: a.timestamp_ended || a.ended || 0,
    by: a.attacker_id || (a.attacker || {}).id || 0,
    name: a.attacker_name || (a.attacker || {}).name || '',
    on: a.defender_id || (a.defender || {}).id,
    result: String(a.result || 'Attacked')
  })).filter(a => a.on === me && a.by !== me && a.at >= since && !done.includes(a.id))
    .sort((a, b) => a.at - b.at).slice(-5);
  for (const a of fresh) {
    await send('🚨 ATTACK\n' + (a.name || 'A stealthed player') + ' attacked you.\nResult: ' + a.result +
      '\nTime: ' + clock(a.at) + (life ? '\nLife now: ' + life.current + '/' + life.maximum : '') +
      (a.by ? (await attackerNote(a.by) || '\nhttps://www.torn.com/profiles.php?XID=' + a.by) : ''), ATTACK_HOURS);
    done.push(a.id);
  }
  s.attackChecked = checked;
  s.attacks = done.slice(-50);
  s.lastAttack = fresh.length ? fresh[fresh.length - 1].at : since;
  s.attackError = '';
}

// Full bars and finished cooldowns, once each
async function readyAlerts(s, d) {
  const t = d.travel || {};
  // Hold alerts while you are flying or abroad; they arrive once you are home
  if (t.time_left > 0 || (t.destination && t.destination !== 'Torn')) return;
  s.full = s.full || {};
  s.cooling = s.cooling || {};
  const bars = d.bars || {}, cd = d.cooldowns || {};
  for (const [key, text] of [['energy', '⚡ ' + pick(['Energy full. The gym misses you. Barely.',
        'Energy full. Train, or stay weak. Your call.', 'Full energy, going to waste as we speak.'])],
      ['nerve', '🔥 ' + pick(['Nerve full. Go commit something.', 'Full nerve. Crime won\'t do itself.',
        'Nerve full. Behave badly, profitably.'])]]) {
    const b = bars[key];
    if (!b) continue;
    const full = b.current >= b.maximum;
    if (full && !s.full[key]) await send(text + ' ' + b.current + '/' + b.maximum);
    s.full[key] = full;
  }
  for (const [key, text] of [['drug', '💊 ' + pick(['Drug cooldown over. You may resume your bad habits.',
        'Drug cooldown is done. Try to look surprised.'])],
      ['booster', '🥤 ' + pick(['Booster cooldown over. Drink up.', 'Booster cooldown is done. Your move.'])]]) {
    if (cd[key] === undefined) continue;
    if (cd[key] === 0 && s.cooling[key]) await send(text);
    s.cooling[key] = cd[key] > 0;
  }
}

function cashWarning(wallet, needed) {
  if (!Number.isFinite(wallet) || wallet - needed < SPARE_CASH) return '';
  return '\n\n⚠️ You carry ' + cash(wallet) + ' but this flight needs ' + cash(needed) +
    '. Vault about ' + cash(wallet - needed) + ' first (property or faction vault).';
}

async function checkVirus(s) {
  const v = (await torn('user/virus')).virus;
  track(s, 'virus', v && v.until,
    pick(['💻 Virus coding finished', '💻 Your little virus is ready']) +
      (v && v.item ? ': ' + v.item.name : '.'));
}

async function checkRent(s) {
  const list = (await torn('user/properties')).properties || [];
  s.rent = s.rent || {};
  for (const p of Object.values(list)) {
    const days = p.rental_period_remaining != null ? p.rental_period_remaining
      : p.rented ? p.rented.days_left : null;
    if (days == null) continue;
    const id = String(p.id);
    if (Number(days) > RENT_WARN_DAYS) { delete s.rent[id]; continue; }
    if (s.rent[id] === Number(days)) continue;
    await send('🏠 ' + ((p.property || {}).name || 'Property ' + id) + ': ' + days + ' day(s) of rent left. ' +
      pick(['Pay up or pack up.', 'Your landlord won\'t ask nicely.', 'Sort it before you\'re sleeping outside.']));
    s.rent[id] = Number(days);
  }
}

async function checkBounties(s) {
  const list = (await torn('user/bounties')).bounties || [];
  const seen = s.bounties || [];
  const keys = [];
  for (const b of list) {
    const key = [b.lister_id, b.reward, b.valid_until, b.reason].join('|');
    keys.push(key);
    if (seen.includes(key)) continue;
    await send('🎯 A bounty has been placed on you: ' + cash(b.reward) + (b.quantity > 1 ? ' x ' + b.quantity : '') +
      '\nFrom: ' + (b.is_anonymous || !b.lister_name ? 'Anonymous' : b.lister_name) +
      (b.reason ? '\nReason: ' + b.reason : '') +
      (b.valid_until ? '\nUntil ' + clock(b.valid_until) : '') +
      '\nVault your cash. Others may come for you.');
  }
  s.bounties = keys;
}

// How full the team is. A crime with an empty seat cannot run yet.
function crimeTeam(c) {
  const slots = Object.values((c || {}).slots || {});
  const joined = slots.filter(x => x.user || x.user_id).length;
  return { total: slots.length, joined: joined, open: slots.length - joined };
}

function teamNote(c) {
  const t = crimeTeam(c);
  return t.total ? t.joined + ' of ' + t.total + ' joined' : '';
}

async function checkCrime(s) {
  const c = (await torn('user/organizedcrime')).organizedCrime;
  const key = c ? c.id + '|' + c.status : 'none';
  if (s.oc !== undefined && s.oc !== key) {
    await send(c ? '🕵️ Organized crime: ' + c.name + ' is now ' + c.status + '.' +
        (c.ready_at > now() && !crimeTeam(c).open ? ' Ready ' + clock(c.ready_at) + '.' : '')
      : '🕵️ You are not in an organized crime. Join one when you can.');
  }
  s.oc = key;
  const team = crimeTeam(c), full = c && team.total && !team.open ? c.id : 0;
  if (full && s.ocShort === c.id) {
    await send('🕵️ Your ' + c.name + ' team is full (' + teamNote(c) + ').' +
      (c.ready_at > now() ? ' Ready ' + clock(c.ready_at) + '.' : ' Stay in Torn and out of hospital.'));
  }
  s.ocShort = c && team.open ? c.id : 0;
  track(s, 'oc', c && !team.open && c.ready_at, c ? '🕵️ ' + c.name +
    ' has reached its ready time. Stay in Torn and out of hospital.' : '');
}

function change(value, before) {
  if (before === undefined || value === before) return '';
  const d = Math.round(value - before);
  return ' (' + (d >= 0 ? '+' : '-') + num(Math.abs(d)) + ' since last daily report)';
}

// save is true for the automatic report, which becomes the new comparison point
async function reportText(s, save) {
  const before = s.day || {}, today = {};
  const bars = await part('📶 Bars', async () => {
    const b = (await torn('user?selections=bars')).bars || {};
    return ['energy', 'nerve', 'life'].filter(k => b[k])
      .map(k => nice(k) + ': ' + b[k].current + '/' + b[k].maximum).join('\n');
  });
  const battle = await part('⚔️ Battle stats', async () => {
    today.battle = Math.floor((await v1('battlestats')).total);
    return 'Total: ' + num(today.battle) + change(today.battle, before.battle);
  });
  const worth = await part('🏦 Money', async () => {
    today.worth = (await v1('networth')).networth.total;
    const wallet = await cashOnHand();
    return 'Networth: ' + cash(today.worth) + change(today.worth, before.worth) +
      (Number.isFinite(wallet) ? '\nWallet: ' + cash(wallet) +
        (wallet >= SPARE_CASH ? ' ⚠️ vault it' : '') : '');
  });
  const rows = Object.entries(s.timers).filter(([k]) => k !== 'preland')
    .map(([, x]) => x).sort((a, b) => a.at - b.at).map(x => left(x.at) + ' → ' + x.text);
  if (save) s.day = Object.assign({}, before, today);
  return ['📋 Daily report', bars, battle, worth,
    '⏰ Countdowns\n' + (rows.join('\n') || 'None running')].filter(Boolean).join('\n\n');
}

async function dailyReport(s) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(now() * 1000));
  const get = type => parts.find(p => p.type === type).value;
  const date = get('year') + '-' + get('month') + '-' + get('day');
  if (Number(get('hour')) !== REPORT_HOUR || s.reported === date) return;
  await send(pick(['Morning. Here\'s where you stand.', 'Up already? Read this.']) + '\n\n' + await reportText(s, true));
  s.reported = date;
}

// Telegram commands, for auctions and anything else
// What she says before showing something you asked for
const INTROS = {
  foreign: ['Here\'s what\'s worth the airfare.', 'These are worth packing for.', 'Abroad, and actually profitable.'],
  best: ['Here\'s where the money is.', 'Your most profitable flights, as requested.', 'Fly these. Thank me later.'],
  overnight: ['Going to bed? Fly one of these first.', 'Sleep well. These keep you earning.', 'Pick one, then get some sleep.'],
  flights: ['Flight times. Choose your suffering.', 'Here\'s how long you\'ll be stuck in a seat.', 'Planning a getaway? Check the hours.'],
  next: ['Here\'s your to-do list.', 'Right, this needs doing.', 'Listen, I\'ll only say it once.'],
  watching: ['Here\'s what I\'m keeping an eye on.', 'Here\'s what\'s on my radar.', 'Still watching these, as instructed.'],
  restocks: ['What I\'ve seen so far.', 'Here\'s the restock record.', 'Every restock I\'ve caught.'],
  targets: ['Found you a fair fight.', 'Candidates. Check them before you swing.', 'These ones are your size.'],
  level: ['Easy ones. No bragging.', 'Experience, delivered.', 'A lesson for them, experience for you.'],
  hunt: ['The hospital needs to pay you for sending these suckers.', 'Someone wants these people hurt. Get paid.', 'Fresh bounties. Go collect.'],
  ff: ['Let\'s see who this is.', 'I looked them up.', 'Know before you swing.'],
  report: ['The damage, summarised.', 'Your day, on one page.', 'Here\'s how you\'re doing.'],
  stats: ['Here are your numbers.', 'Your condition, as requested.', 'Your stats. Room to grow.'],
  networth: ['Counting your money. Again.', 'Everything you own, such as it is.', 'Here\'s where your money\'s sitting.'],
  skills: ['Your talents, all of them.', 'What you\'re allegedly good at.', 'Here\'s what you\'ve picked up.'],
  list: ['On the clock.', 'What you asked me to remember.', 'Your countdowns, as requested.'],
  help: ['Fine. Once more, slowly.', 'What I can do. Which is more than you think.', 'Lost already? Here.']
};
let intro = '';             // goes on top of the next message she sends

// AI only rewords /next. The code above it picks the moves and the figures.
const AI_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
let AI;                     // Cloudflare Workers AI, set up in wrangler.jsonc
const VOICE = 'You are Sheila, a cool, cheeky, slightly cold personal assistant for the game Torn City, ' +
  'talking to your boss. Turn the moves into a spoken briefing of under 160 words, plain text, no list, no headings. ' +
  'Sound like a person: short sentences, dry teasing, and a quick reaction to the situation. ' +
  'Start with a capital letter and do not just join the moves with commas. ' +
  'Tone examples: "Look who finally showed up." "That energy bar is embarrassing." "Try not to spend it all." ' +
  'Mention every move, in the same order. Copy every figure, time, place, item and player name exactly as written. ' +
  'Never add advice, figures or facts of your own.';
const figures = t => (t.match(/\d[\d,]*(\.\d+)?/g) || []).map(x => x.replace(/,/g, '').replace(/\.0+$/, ''));

// Returns null if the AI is unavailable or changed something, so the plain list is sent
async function inHerWords(moves, must) {
  if (!AI) return null;
  let timer;
  try {
    const facts = moves.map(m => m.replace(/^(STATS|MONEY): /, '')).join('\n');
    const d = await Promise.race([
      AI.run(AI_MODEL, { messages: [{ role: 'system', content: VOICE }, { role: 'user', content: facts }],
        max_tokens: 450, temperature: 0.9 }),
      new Promise((_, no) => { timer = setTimeout(() => no(new Error('too slow')), 15000); })
    ]);
    const text = String((d && (d.response || (((d.choices || [])[0] || {}).message || {}).content)) || '').trim();
    const said = figures(text), known = figures(facts);
    const ok = text && said.every(x => known.includes(x)) &&
      must.every(m => m instanceof RegExp ? m.test(text)
        : /^\$?\d/.test(m) ? said.includes(figures(m)[0]) : text.toLowerCase().includes(m.toLowerCase()));
    if (!ok) console.log('AI reply not used: ' + text.slice(0, 300));
    return ok ? text : null;
  } catch (e) {
    console.log('AI not available: ' + e.message);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function commands(s, updates) {
  for (const u of updates) {
    s.offset = u.update_id + 1;
    const m = u.message;
    if (!m || !m.text || String(m.chat.id) !== CHAT) continue;
    remember(m.message_id, m.date);
    const text = BUTTONS[m.text.trim()] || m.text.trim();
    let r;
    const asked = text.match(/^\/([a-z]+)/i), name = asked ? asked[1].toLowerCase() : '';
    intro = INTROS[name === 'start' ? 'help' : name] && !(name === 'ff' && !/\d/.test(text))
      ? pick(INTROS[name === 'start' ? 'help' : name]) : '';
    if ((r = text.match(/^\/timer\s+((?:\d+\s*[dhm]\s*)+)(.*)$/i))) {
      let secs = 0;
      r[1].replace(/(\d+)\s*([dhm])/gi, (_, n, unit) => {
        secs += n * { d: 86400, h: 3600, m: 60 }[unit.toLowerCase()];
      });
      const label = r[2].trim() || 'Timer';
      s.timers['custom' + u.update_id] = { at: m.date + secs, text: '⏰ ' + label };
      await send(pick(['Noted. ', 'Fine, I\'ll remember it. ', 'On the clock. ']) + label + ' in ' + left(m.date + secs));
    } else if (text === '/best') {
      await send(await bestText());
    } else if (text === '/overnight') {
      await send(await overnightText());
    } else if (text === '/flights') {
      await send(flightsText());
    } else if (text === '/next') {
      await send(await nextMoves(s));
    } else if (text === '/filter') {
      s.budget = BUDGET = BUDGET === 'all' ? undefined : 'all';
      await send(BUDGET === 'all' ? '👛 Wallet filter OFF. Screens show everything.'
        : '👛 Wallet filter ON. Screens show only what your wallet can buy.');
    } else if ((r = text.match(/^\/budget\s+\$?([\d.,]+)\s*([km]?)$/i))) {
      const amount = Math.round(Number(r[1].replace(/,/g, '')) * ({ k: 1e3, m: 1e6 }[r[2].toLowerCase()] || 1));
      if (amount > 0) {
        s.budget = BUDGET = amount;
        await send('👛 Budget set to ' + cash(amount) + '. Tap Wallet filter twice to use your wallet again.');
      } else {
        await send('Try /budget 500k or /budget 2m.');
      }
    } else if (text === '/foreign') {
      await foreignList(s);
    } else if (text === '/watching') {
      await watchingList(s);
    } else if ((r = text.match(/^\/(watch|unwatch)_([a-z]{3})_(\d+)$/)) && PLACES[r[2]]) {
      const key = r[2] + '_' + r[3];
      s.watch = (s.watch || []).filter(k => k !== key);
      if (r[1] === 'watch') s.watch.push(key);
      const name = ((s.stock || {})[key] || {}).name || 'item ' + r[3];
      await send((r[1] === 'watch' ? 'Watching ' : 'Stopped watching ') + name + ' (' + PLACES[r[2]][0] + ').' +
        (r[1] === 'watch' ? ' ' + restockNote((s.stock || {})[key]) + '.' : ''));
    } else if ((r = text.match(/^\/restocks_([a-z]{3})_(\d+)$/)) && PLACES[r[1]]) {
      const key = r[1] + '_' + r[2];
      await send(restockHistory((s.stock || {})[key], key));
    } else if (text === '/targets') {
      await send(await targets('fight'));
    } else if (text === '/level') {
      await send(await targets('level'));
    } else if ((r = text.match(/^\/ff(?:\s+.*?(\d+)\D*)?$/i))) {
      await send(r[1] ? await fairFight(r[1]) : 'Send /ff with a player ID or profile link, like /ff 1234567');
    } else if (text === '/hunt') {
      await send(await bountyHunt(s));
    } else if ((r = text.match(/^\/bountymin\s+\$?([\d.,]+)\s*([km]?)$/i))) {
      s.bmin = Math.round(Number(r[1].replace(/,/g, '')) * ({ k: 1e3, m: 1e6 }[r[2].toLowerCase()] || 1)) || BOUNTY_MIN;
      await send('💵 Lowest bounty shown: ' + cash(s.bmin));
    } else if ((r = text.match(/^\/bountyff\s+([\d.]+)$/i))) {
      s.bff = Math.min(3, Math.max(1, Number(r[1]) || BOUNTY_FF));
      await send('💵 Highest fair fight shown: ' + s.bff + 'x');
    } else if ((r = text.match(/^\/history(?:\s+(\d+|off))?\s*h?$/i))) {
      if (r[1]) s.keep = r[1].toLowerCase() === 'off' ? 0 : Math.min(47, Number(r[1]));
      const hours = s.keep === undefined ? KEEP_HOURS : s.keep;
      await send(hours ? '🧹 Chat messages are deleted after ' + hours + ' h. Change with /history 2 or /history off.'
        : '🧹 Auto-delete is off. Turn it on with /history 3.');
    } else if (isStart(m)) {
      intro = '';
      await setMenu();   // also refreshes the / list after an update
      await send(welcome(), 0, true);
    } else if ((r = text.match(/^\/(budget|timer|bountymin|bountyff)$/i))) {
      const how = { budget: '/budget 500k', timer: '/timer 2h30m Auction ends', bountymin: '/bountymin 500k', bountyff: '/bountyff 2' };
      await send('Add a value, like this: ' + how[r[1].toLowerCase()]);
    } else if (text === '/data') {
      await send(s.recorded ? '🗃 ' + s.recorded + ' stock events recorded since ' + new Date(s.since * 1000).toISOString().slice(0, 10) + '. The last ' + HISTORY_DAYS + ' days are kept.'
        : '🗃 Nothing recorded yet. Give it a few minutes.');
    } else if (text === '/report') {
      await send(await reportText(s, false));
    } else if (text === '/stats') {
      await send(await statsText());
    } else if (text === '/networth') {
      await send(await networthText());
    } else if (text === '/skills') {
      await send(await skillsText());
    } else if (text === '/list') {
      const rows = Object.values(s.timers).sort((a, b) => a.at - b.at)
        .map(x => left(x.at) + ' → ' + x.text);
      await send(rows.join('\n') || pick(['No countdowns running. Suspiciously quiet.', 'Nothing on the clock.']));
    } else if (text === '/clear') {
      Object.keys(s.timers).filter(k => k.indexOf('custom') === 0).forEach(k => delete s.timers[k]);
      await send(pick(['Your timers are gone. Forgotten already.', 'Cleared. Your own timers, not your problems.']));
    } else {
      await send('/hunt  bounties you can claim now\n/bountymin 500k  lowest reward\n/bountyff 2  highest fair fight\n/targets  fair fight targets\n/level  leveling targets\n/ff 1234567  check a player\n/filter  wallet filter on or off\n/budget 500k  filter by your own amount\n/history 3  hours before chat messages are deleted\n/data  stock history collected so far\n/foreign  profitable foreign stock\n/watching  your fly-now alerts\n/report  daily summary\n/stats  bars and stats\n/networth  where your money is\n/skills  crime and other skills\n/next  what to do now\n/best  most profitable flights\n/overnight  8 hour sleep picks\n' +
        '/flights  flight times\n/timer 2h30m Auction ends\n/list  show countdowns\n/clear  remove your own timers', 0, true);
    }
  }
}

function clock(at) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short',
    hour: '2-digit', minute: '2-digit' }).format(new Date(at * 1000));
}

function minutes(key) {
  const i = ['standard', 'airstrip', 'wlt', 'business'].indexOf(TICKET);
  if (i < 0) throw new Error('TICKET must be standard, airstrip, wlt or business');
  return PLACES[key][i + 1];
}

function hm(m) { return Math.floor(m / 60) + 'h ' + (m % 60) + 'm'; }

function cash(n) { return '$' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

// Best item per country: stock from YATA, sale prices from Torn
async function cashOnHand() {
  const url = 'https://api.torn.com/user/?selections=money&key=' + TORN_KEY;
  const d = await (await fetch(url)).json();
  return typeof d.money_onhand === 'number' ? d.money_onhand : Infinity;
}

// The money that flight and stock screens are limited to
// Flight ticket, paid once when you leave Torn. WLT is free; business uses a ticket item.
function fare(key) {
  return TICKET === 'standard' || TICKET === 'airstrip' ? PLACES[key][5] : 0;
}

// How many you can buy after keeping `ticket` aside
function affordable(money, ticket, cost) {
  return Math.max(0, Math.floor((money - ticket) / cost));
}

function spendable(wallet) {
  return BUDGET === 'all' ? Infinity : BUDGET === undefined ? wallet : BUDGET;
}

function budgetNote(wallet) {
  const limit = spendable(wallet);
  if (limit === Infinity) return BUDGET === 'all' ? '👛 Filter off: showing everything.' : '👛 Wallet unknown: showing everything.';
  return '👛 For ' + cash(limit) + (BUDGET === undefined ? ' in your wallet.' : ' (your budget).');
}

async function trips() {
  const wallet = lastWallet = await cashOnHand();
  const get = async url => (await fetch(url)).json();
  const stocks = await yata();
  const items = (await get('https://api.torn.com/torn/?selections=items&key=' + TORN_KEY)).items;
  if (!stocks || !items) throw new Error('Price or stock data is unavailable. Try again soon.');
  return Object.keys(PLACES).map(key => {
    const c = stocks[key];
    if (!c) return null;
    let best = null;
    c.stocks.forEach(i => {
      const info = items[i.id] || {};
      const value = Math.max(info.sell_price || 0, (info.market_value || 0) * (1 - SELL_FEE));
      const qty = Math.min(CAPACITY, i.quantity, affordable(spendable(wallet), fare(key), i.cost));
      if (!value || qty <= 0) return;
      const profit = qty * (value - i.cost) - fare(key);
      if (!best || profit > best.profit) {
        best = { item: i.name, qty: qty, stock: i.quantity, outlay: qty * i.cost + fare(key), profit: profit };
      }
    });
    if (!best || best.profit <= 0) return null;
    best.key = key;
    best.ppm = best.profit / (2 * minutes(key));
    best.age = Math.round((now() - c.update) / 60);
    return best;
  }).filter(Boolean);
}

function line(t) {
  return PLACES[t.key][0] + ': ' + t.qty + ' x ' + t.item +
    '\n  profit ' + cash(t.profit) + ' (' + cash(t.ppm) + '/min), bring ' + cash(t.outlay) +
    '\n  stock ' + t.stock + ', seen ' + t.age + ' min ago';
}

async function bestText() {
  const top = (await trips()).sort((a, b) => b.ppm - a.ppm).slice(0, 3);
  return top.length ? 'Best profit per minute (round trip):\n' + top.map(line).join('\n') +
      cashWarning(lastWallet, top[0].outlay) + '\n\n' + budgetNote(lastWallet)
    : 'No profitable stock right now.\n' + budgetNote(lastWallet);
}

// Long hauls that land before you wake, ranked by profit for the one trip
async function overnightText() {
  const top = (await trips()).filter(t => minutes(t.key) >= Math.min(100, minutes('haw')) && minutes(t.key) <= 480)
    .sort((a, b) => b.profit - a.profit).slice(0, 3);
  if (!top.length) return 'No profitable long flight right now.\n' + budgetNote(lastWallet);
  return 'Leave now, sleep 8h, buy and fly home when you wake:\n' + top.map(t =>
    line(t) + '\n  lands ' + clock(now() + minutes(t.key) * 60) +
    ', then ' + hm(480 - minutes(t.key)) + ' waiting abroad').join('\n') +
    '\nStock can sell out before you wake.' + cashWarning(lastWallet, top[0].outlay) +
    '\n\n' + budgetNote(lastWallet);
}

function flightsText() {
  return 'One way / round trip (' + TICKET + '):\n' + Object.keys(PLACES)
    .map(k => PLACES[k][0] + ': ' + hm(minutes(k)) + ' / ' + hm(2 * minutes(k))).join('\n');
}

// Rules for money and battle stats; you carry out every move yourself
const NEXT_RESTOCK_HOURS = 3;   // how far ahead /next looks for a watched restock
const NEXT_OC_HOURS = 6;        // how far ahead /next warns about a full organized crime

// The watched item you would have to leave for soonest
function nextLeave(s) {
  let first = null;
  for (const key of s.watch || []) {
    const r = (s.stock || {})[key];
    if (!r) continue;
    const code = key.split('_')[0], flight = minutes(code) * 60;
    const due = dueRestock(r);
    const next = due ? (due.at >= now() + flight - 300 ? due : null) : nextRestock(r, now() + flight - 300);
    if (!next) continue;
    const leave = Math.max(now(), next.at + 120 - flight);
    if (leave - now() <= NEXT_RESTOCK_HOURS * 3600 && (!first || leave < first.leave)) {
      first = { leave: leave, at: next.at, name: r.name, place: PLACES[code][0] };
    }
  }
  return first;
}

async function nextMoves(s) {
  const d = await torn('user?selections=bars,travel,education');
  const eta = (d.travel || {}).arrival_at;
  if (eta > now()) return 'You are flying. Lands ' + clock(eta) + '.';
  // Extras: if one of these cannot be read, the rest still works
  const quiet = async job => { try { return await job(); } catch (e) { console.log(String(e.message).split(TORN_KEY).join('***')); return null; } };
  const me = await quiet(() => v1('basic,refills'));
  const crime = await quiet(() => torn('user/organizedcrime'));

  const bars = d.bars || {}, moves = [], must = [];
  const add = (text, ...keep) => { moves.push(text); must.push(...keep); };
  const time = at => new RegExp(clock(at).slice(-5));
  const status = (me || {}).status || {};
  const held = /hospital|jail/i.test(status.state || '') && status.until > now();
  if (held) {
    add('You are in ' + status.state.toLowerCase() + ' until ' + clock(status.until) +
      ', so the gym, crimes and flying wait', /hospital|jail/i, time(status.until));
  }
  const e = bars.energy, n = bars.nerve, refills = (me || {}).refills || {};
  if (!held && e && e.current >= 10) add('STATS: train at the gym, energy ' + e.current + '/' + e.maximum, /gym/i);
  if (!held && n && n.current >= n.maximum * 0.5) add('MONEY: do crimes, nerve ' + n.current + '/' + n.maximum, /crime/i);
  if (e && refills.energy_refill_used === false && e.current <= e.maximum * 0.25) {
    add('STATS: energy refill not used today (it costs points)', /energy refill|refill/i);
  }
  if (n && refills.nerve_refill_used === false && n.current <= n.maximum * 0.25) {
    add('MONEY: nerve refill not used today (it costs points)', /nerve/i, /refill/i);
  }

  const oc = (crime || {}).organizedCrime;
  if (oc) {
    const team = crimeTeam(oc), mine = Object.values(oc.slots || {})
      .find(x => me && ((x.user || {}).id || x.user_id) === me.player_id);
    const label = 'MONEY: organized crime ' + oc.name;
    if (mine && mine.item_requirement && mine.item_requirement.is_available === false) {
      add(label + ' needs an item for your role and you do not have it', oc.name, /item/i);
    }
    if (team.open) {
      const soon = oc.expired_at && oc.expired_at > now() && oc.expired_at - now() < 3 * 86400;
      add(label + ' cannot start yet: ' + teamNote(oc) + ', ' + team.open + ' more needed, so you are free to travel' +
        (soon ? '. It expires ' + clock(oc.expired_at) : ''), oc.name, ...(soon ? [time(oc.expired_at)] : []));
    } else if (oc.ready_at && oc.ready_at - now() <= NEXT_OC_HOURS * 3600) {
      add(oc.ready_at > now()
        ? label + ' is ready at ' + clock(oc.ready_at) + ', be in Torn and out of hospital'
        : label + ' is ready to run, stay in Torn and out of hospital', oc.name);
      if (oc.ready_at > now()) must.push(time(oc.ready_at));
    }
  }
  const rent = Object.values(s.rent || {});
  if (rent.length) add('Rent runs out in ' + Math.min(...rent) + ' day(s), renew it', /rent/i, String(Math.min(...rent)));

  let link = '';
  // Only with fair fight data, so that nobody far stronger is suggested
  if (!held && !s.away && FFS_KEY) {
    const hit = ((await quiet(() => findBounties(s, 6))) || [])[0];
    if (hit) {
      add('MONEY: bounty of ' + cash(hit.b.reward) + ' on ' + hit.b.target_name + ', fair fight ' +
        hit.b.est.fair_fight.toFixed(2) + 'x, first come first served', hit.b.target_name, cash(hit.b.reward));
      link = '\n\n' + hit.b.target_name + ': ' + profileLink(hit.b.target_id);
    }
  }
  const soon = held || s.away ? null : nextLeave(s);
  if (soon) {
    add('MONEY: leave for ' + soon.place + ' about ' + clock(soon.leave) + ' for ' + soon.name +
      ', restock likely ' + clock(soon.at) + ' (an estimate)', soon.place, soon.name, time(soon.leave));
  }
  const best = held ? null : (await trips()).sort((a, b) => b.ppm - a.ppm)[0];
  if (best) {
    add('MONEY: ' + (soon ? 'or, going now, ' : 'then ') + 'fly to ' + PLACES[best.key][0] + ' for ' + best.qty + ' x ' + best.item +
      ', about ' + cash(best.profit) + ' profit, bring ' + cash(best.outlay),
      PLACES[best.key][0], best.item, String(best.qty), cash(best.profit), cash(best.outlay));
  }
  const cur = (d.education || {}).current;
  if (!cur || cur.until <= now()) add('Start an education course', /education|course/i);

  if (!moves.length) return 'Nothing needs you right now.';
  const spoken = await inHerWords(moves, must);
  if (spoken) intro = '';
  return (spoken || moves.map((m, i) => (i + 1) + '. ' + m).join('\n')) +
    (best ? cashWarning(lastWallet, best.outlay) : '') + link;
}

// Foreign stock list, restock learning and "fly now" alerts
const STOCK_GAP = 45 * 60;   // older data than this cannot time a restock

// Public stock feeds in the same format. The newest report for each country wins.
const FEEDS = [['YATA', 'https://yata.yt/api/v1/travel/export/'],
  ['Prometheus', 'https://api.prombot.co.uk/api/travel']];
let feedNote = '';

async function yata() {
  const results = await Promise.all(FEEDS.map(async ([name, url]) => {
    try {
      const d = await (await fetch(url, { signal: AbortSignal.timeout(8000) })).json();
      return { name: name, stocks: d.stocks || null };
    } catch (e) {
      return { name: name, stocks: null };
    }
  }));
  const merged = {}, from = {};
  for (const r of results) {
    for (const [code, c] of Object.entries(r.stocks || {})) {
      if (!c || !Array.isArray(c.stocks) || !c.stocks.length) continue;
      if (!merged[code] || c.update > merged[code].update) {
        merged[code] = c;
        from[code] = r.name;
      }
    }
  }
  if (!Object.keys(merged).length) throw new Error('Stock data is unavailable. Try again soon.');
  feedNote = results.map(r => r.name + ': ' + (r.stocks
    ? 'newest for ' + Object.values(from).filter(n => n === r.name).length + ' countries'
    : 'unavailable')).join(', ');
  return merged;
}

async function prices() {
  const d = await (await fetch('https://api.torn.com/torn/?selections=items&key=' + TORN_KEY)).json();
  if (!d.items) throw new Error('Price data is unavailable. Try again soon.');
  return d.items;
}

// Selling price or market price, whichever is higher
function worth(items, id) {
  const i = items[id] || {};
  return Math.max(i.sell_price || 0, i.market_value || 0);
}

// Logs restock times, so the same hour can be compared across days
const KEEP_DAYS = 3;     // previous days that are compared
const NEED_DAYS = 2;     // days that must agree before a prediction

// Long-term stock history for forecasting later, one stored list for each day.
// Row: [type, item, time, seconds since previous report, quantity, ...]
// r = restocked, t = topped up, s = sold out (with what each method predicted)
const HISTORY_DAYS = 90;
let history = [];

function noteStock(old, key, u, q) {
  if (old.q === null) return;
  const seen = u - old.u;
  if (q === 0 && old.q > 0) {
    const byHour = nextRestock(old, u), g = usualGap(old);
    history.push(['s', key, u, seen, 0, byHour ? byHour.at : 0, g && g.steady ? u + g.mid : 0]);
  } else if (q > old.q) {
    history.push([old.q === 0 ? 'r' : 't', key, u, seen, q, old.q]);
  }
}

// A failure here must never stop the bot
async function saveHistory(store, s) {
  if (!history.length) return;
  const rows = history.splice(0);
  const day = n => 'hist_' + new Date((now() - n * 86400) * 1000).toISOString().slice(0, 10);
  try {
    await store.put(day(0), ((await store.get(day(0))) || []).concat(rows));
    for (let n = HISTORY_DAYS; n < HISTORY_DAYS + 7; n++) await store.delete(day(n));
    s.recorded = (s.recorded || 0) + rows.length;
    s.since = s.since || now();
  } catch (e) {
    console.log('History not saved: ' + e.message);
  }
}

async function recordStock(s) {
  const stocks = await yata();
  s.stock = s.stock || {};
  for (const code of Object.keys(PLACES)) {
    const c = stocks[code];
    if (!c) continue;
    for (const i of c.stocks) {
      const key = code + '_' + i.id, u = c.update, q = i.quantity;
      const old = s.stock[key] || { u: 0, q: null };
      if (u <= old.u) continue;
      const log = (old.log || []).filter(t => t > u - (KEEP_DAYS + 1) * 86400);
      // Count it only if the empty shelf was seen recently, so the time is close
      if (old.q === 0 && q > 0 && u - old.u <= STOCK_GAP) log.push(u);
      // Time from selling out to restocking, only when both moments were seen closely
      let empty = old.empty, gaps = old.gaps || [];
      const close = u - old.u <= STOCK_GAP;
      if (q === 0 && old.q > 0) empty = close ? u : undefined;
      if (q > 0) {
        if (old.q === 0 && empty && close) gaps = gaps.concat(u - empty).slice(-GAPS_KEPT);
        empty = undefined;
      }
      noteStock(old, key, u, q);
      s.stock[key] = { u: u, q: q, cost: i.cost, name: i.name, log: log, empty: empty, gaps: gaps,
        alertAt: old.alertAt };
    }
  }
}

const GAPS_KEPT = 8;     // sell-out to restock times remembered per item
const GAPS_NEEDED = 3;   // timings before they are trusted
const GAP_SPREAD = 20 * 60;   // and most must be this close to the middle one

function usualGap(r) {
  const gaps = ((r && r.gaps) || []).slice().sort((a, b) => a - b);
  if (!gaps.length) return null;
  const mid = gaps[Math.floor((gaps.length - 1) / 2)];
  const near = gaps.filter(g => Math.abs(g - mid) <= GAP_SPREAD).length;
  return { mid: mid, n: gaps.length, min: gaps[0], max: gaps[gaps.length - 1],
    steady: gaps.length >= GAPS_NEEDED && near * 3 >= gaps.length * 2 };
}

// Sold out right now with a steady delay: when it should be back
function dueRestock(r) {
  const g = usualGap(r);
  if (!g || !g.steady || r.q !== 0 || !r.empty) return null;
  const at = r.empty + g.mid;
  return at + GAP_SPREAD > now() ? { at: at, n: g.n } : null;   // long overdue: stop trusting it
}

function gapNote(r) {
  const g = usualGap(r);
  if (!g) return 'no sell-out timed yet';
  const span = d => hm(Math.round(d / 60));
  return 'back ' + span(g.mid) + ' after selling out (' + g.n + ' timed, ' + span(g.min) + ' to ' + span(g.max) +
    (g.steady ? ')' : ', not steady yet)');
}

// First expected restock from 'after', based on the same hour on previous days
function nextRestock(r, after) {
  const log = (r && r.log) || [];
  for (let start = after - after % 3600; start <= after + 86400; start += 3600) {
    const offsets = [];
    let days = 0;
    for (let k = 1; k <= KEEP_DAYS; k++) {
      const from = start - k * 86400;
      const hits = log.filter(t => t >= from && t < from + 3600);
      if (hits.length) days++;
      hits.forEach(t => offsets.push(t - from));
    }
    if (days < NEED_DAYS) continue;
    offsets.sort((a, b) => a - b);
    const at = start + offsets[Math.floor((offsets.length - 1) / 2)];
    if (at >= after) return { at: at, days: days };
  }
  return null;
}

function restockNote(r) {
  const due = dueRestock(r);
  if (due) return 'sold out, due back about ' + clock(due.at) + '\n  ' + gapNote(r);
  return hourNote(r) + '\n  ' + gapNote(r);
}

function hourNote(r) {
  const count = ((r && r.log) || []).length;
  const next = nextRestock(r, now());
  if (next) return 'likely restock ' + clock(next.at) + ' (' + next.days + ' of ' + KEEP_DAYS + ' days)';
  return count + ' restock(s) recorded, no repeating hour yet';
}

function restockHistory(r, key) {
  const log = (r && r.log) || [];
  const title = '📈 ' + ((r && r.name) || key) + ' (' + PLACES[key.split('_')[0]][0] + ')';
  if (!log.length) return title + '\nNo restocks recorded yet.';
  const days = {};
  for (const t of log) {
    const day = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short', day: 'numeric' })
      .format(new Date(t * 1000));
    (days[day] = days[day] || []).push(clock(t).slice(-5));
  }
  return title + '\n' + Object.entries(days).map(([d, times]) => d + ': ' + times.join(', ')).join('\n') +
    '\n\n' + restockNote(r);
}

async function flyAlerts(s) {
  if (s.away || !(s.watch || []).length) return;
  for (const key of s.watch) {
    const r = (s.stock || {})[key];
    const [code, id] = key.split('_');
    const flight = minutes(code) * 60;
    // A sold-out item with a steady delay is timed from the sell-out, not the clock hour
    const due = dueRestock(r);
    const next = due ? (due.at >= now() + flight - 300 ? due : null) : nextRestock(r, now() + flight - 300);
    if (!next) continue;
    const at = next.at;
    const leave = at + 120 - flight;   // aim to land 2 minutes after the restock
    if (now() < leave - 60 || now() > leave + 180) continue;
    if (r.alertAt && now() - r.alertAt < Math.max(1800, flight)) continue;
    const sell = worth(await prices(), id);
    await send('🚨 FLY NOW to ' + PLACES[code][0] + ' for ' + r.name + '. ' +
      pick(['Move it.', 'Stop reading and pack.', 'This is your window, not a suggestion.']) +
      '\nRestock likely about ' + clock(at) + (due
        ? ' (sold out ' + clock(r.empty) + ', timed ' + due.n + ' times)'
        : ' (seen that hour on ' + next.days + ' of ' + KEEP_DAYS + ' days)') +
      ', you land about ' + clock(now() + flight) +
      '\nBuy ' + cash(r.cost) + ', sells ' + cash(sell) +
      '\nProfit ' + cash((sell - r.cost) * CAPACITY - fare(code)) + ' for ' + CAPACITY +
      ', bring ' + cash(r.cost * CAPACITY + fare(code)) + (fare(code) ? ' (ticket included)' : '') +
      '\nIt\'s an estimate. Don\'t blame me if the shelf\'s bare.');
    r.alertAt = now();
  }
}

// While you fly: what is in stock where you are going, then any change to it
async function flightUpdate(s) {
  const code = s.flyingTo;
  if (!code) { delete s.inflight; return; }
  const here = Object.keys(s.stock || {}).filter(k => k.startsWith(code + '_'));
  if (!here.length) return;
  let f = s.inflight;
  const fresh = !f || f.code !== code || Math.abs(f.eta - s.eta) > 120;
  const watched = (s.watch || []).filter(k => here.includes(k));
  let items, limit;
  const load = async () => {
    if (!items) { items = await prices(); limit = spendable(await cashOnHand()); }
  };
  const gain = k => worth(items, k.split('_')[1]) - s.stock[k].cost;
  const byProfit = keys => keys.filter(k => s.stock[k].cost <= limit && gain(k) > 0)
    .sort((a, b) => gain(b) - gain(a));
  const row = k => {
    const r = s.stock[k];
    return r.name + ': ' + (r.q ? 'stock ' + r.q + ', buy ' + cash(r.cost) : 'SOLD OUT') +
      (now() - r.u > STOCK_GAP ? ' (old data)' : '');
  };

  if (fresh) {
    await load();
    // Your watched items there, or else the three most profitable
    const keys = watched.length ? watched : byProfit(here).slice(0, 3);
    if (!keys.length) return;
    f = s.inflight = { code: code, eta: s.eta, keys: keys, had: {} };
    keys.forEach(k => { f.had[k] = s.stock[k].q > 0; });
    await send('🛰 ' + pick(['Sit back. I\'ve got eyes on ', 'You fly, I\'ll spy on ']) + PLACES[code][0] +
      '. Lands ' + clock(s.eta) + '.\n' +
      keys.map(row).join('\n'));
    return;
  }

  const keys = Array.from(new Set(f.keys.concat(watched)));
  const changes = [];
  let soldOut = false;
  for (const k of keys) {
    if (!s.stock[k]) continue;
    const has = s.stock[k].q > 0;
    if (f.had[k] !== undefined && f.had[k] !== has) {
      changes.push((has ? '✅ Restocked. ' : '⚠️ ') + row(k));
      if (!has) soldOut = true;
    }
    f.had[k] = has;
  }
  if (!changes.length) return;
  if (soldOut) {
    await load();
    const k = byProfit(here.filter(x => s.stock[x].q > 0))[0];
    if (k) {
      const qty = Math.min(CAPACITY, s.stock[k].q, Math.floor(limit / s.stock[k].cost));
      changes.push('Backup: ' + s.stock[k].name + ', ' + qty + ' for ' + cash(qty * s.stock[k].cost) +
        ', about ' + cash(qty * gain(k)) + ' profit');
    }
  }
  await send('🛰 ' + pick(['Plot twist in ', 'News from ']) + PLACES[code][0] + '. You land ' + clock(s.eta) +
    '.\n' + changes.join('\n'));
}

// Fair fight: estimates come from FFScouter, live status from Torn
const FFS = 'https://ffscouter.com/api/v1/';
const NEED_FFS = 'Fair fight needs a FFScouter key. Register a new Torn key at ffscouter.com, ' +
  'then add it in Cloudflare as the secret FFS_KEY.';

async function ffs(path, params) {
  const query = new URLSearchParams(Object.assign({ key: FFS_KEY }, params));
  const d = await (await fetch(FFS + path + '?' + query, { signal: AbortSignal.timeout(10000) })).json();
  if (d && d.error) throw new Error('FFScouter: ' + String(d.error).split(FFS_KEY).join('***'));
  return d;
}

async function player(id) {
  const d = await (await fetch('https://api.torn.com/user/' + id + '?selections=profile&key=' + TORN_KEY)).json();
  if (d.error) throw new Error('Torn: ' + d.error.error);
  return d;
}

function profileLink(id) { return 'https://www.torn.com/profiles.php?XID=' + id; }

// Added to attack alerts. Never allowed to stop the alert itself.
async function attackerNote(id) {
  if (!FFS_KEY) return '';
  try {
    const x = (await ffs('get-stats', { targets: id }))[0];
    return x && x.fair_fight ? '\nAttacker: fair fight ' + x.fair_fight.toFixed(2) + ' for you, stats about ' +
      x.bs_estimate_human + '\n' + profileLink(id) : '';
  } catch (e) {
    return '';
  }
}

async function fairFight(id) {
  if (!FFS_KEY) return NEED_FFS;
  const x = (await ffs('get-stats', { targets: id }))[0] || {};
  const p = await player(id);
  return '⚔️ ' + p.name + ' (level ' + p.level + ')\n' +
    (x.fair_fight ? 'Fair fight: ' + x.fair_fight.toFixed(2) + 'x\nEstimated stats: ' + x.bs_estimate_human +
      ' (' + Math.round((now() - x.last_updated) / 86400) + ' days old)' : 'No estimate for this player.') +
    '\nStatus: ' + p.status.description + '\nLast action: ' + p.last_action.relative + '\n' + profileLink(id);
}

// 'fight' looks for close to 3x, 'level' for high-level players weaker than you
async function targets(kind) {
  if (!FFS_KEY) return NEED_FFS;
  const level = kind === 'level';
  const query = level ? { minlevel: 15, maxff: 2.2, inactiveonly: 1, limit: 50 }
    : { minff: 2.5, maxff: 3, inactiveonly: 1, limit: 50 };
  const list = ((await ffs('get-targets', query)).targets || []).slice();
  if (level) list.sort((a, b) => b.level - a.level);
  else list.sort(() => Math.random() - 0.5);      // a fresh selection each time

  // Check a few at a time and keep only those who can be attacked now
  const found = [];
  for (let i = 0; i < list.length && i < 18 && found.length < 6; i += 6) {
    const batch = list.slice(i, i + 6);
    const live = await Promise.all(batch.map(t => player(t.player_id).catch(() => null)));
    batch.forEach((t, k) => {
      if (live[k] && live[k].status.state === 'Okay' && found.length < 6) found.push({ t: t, p: live[k] });
    });
  }
  const title = level ? '📈 Leveling targets (high level, weaker than you, inactive)'
    : '⚔️ Fair fight targets (2.5x to 3x, inactive)';
  if (!found.length) return title + '\nNobody available right now. Try again in a few minutes.';
  return title + '\n\n' + found.map(f => f.t.name + ', level ' + f.t.level + '\n  FF ' +
    f.t.fair_fight.toFixed(2) + 'x, stats about ' + f.t.bs_estimate_human + '\n  last seen ' +
    f.p.last_action.relative + '\n  ' + profileLink(f.t.player_id)).join('\n\n') +
    (level ? '\n\nFor experience, choose Leave after winning.'
      : '\n\nThese can be close fights. Check before you attack.');
}

// Bounties you can claim now: enough reward, beatable and attackable
const BOUNTY_MIN = 20000;    // lowest reward shown, change with /bountymin
const BOUNTY_FF = 2.5;       // highest fair fight shown, change with /bountyff

async function findBounties(s, limit) {
  const min = s.bmin || BOUNTY_MIN, maxFF = s.bff || BOUNTY_FF;
  const pages = await Promise.all([0, 100, 200].map(offset => torn('torn/bounties?limit=100&offset=' + offset)));
  const byTarget = new Map();   // one row for each target, with the biggest reward
  for (const page of pages) {
    for (const b of page.bounties || []) {
      if (b.reward < min) continue;
      const old = byTarget.get(b.target_id);
      if (!old || b.reward > old.reward) byTarget.set(b.target_id, b);
    }
  }
  let list = Array.from(byTarget.values()).sort((a, b) => b.reward - a.reward);

  if (FFS_KEY && list.length) {
    list = list.slice(0, 200);
    const stats = await ffs('get-stats', { targets: list.map(b => b.target_id).join(',') });
    const known = new Map(stats.map(x => [x.player_id, x]));
    // Players without an estimate are left out, as they may be far stronger
    list = list.map(b => Object.assign({ est: known.get(b.target_id) || {} }, b))
      .filter(b => b.est.fair_fight && b.est.fair_fight <= maxFF);
  }

  const found = [];
  for (let i = 0; i < list.length && i < limit && found.length < 6; i += 6) {
    const batch = list.slice(i, i + 6);
    const live = await Promise.all(batch.map(b => player(b.target_id).catch(() => null)));
    batch.forEach((b, k) => {
      if (live[k] && live[k].status.state === 'Okay' && found.length < 6) found.push({ b: b, p: live[k] });
    });
  }
  return found;
}

async function bountyHunt(s) {
  const min = s.bmin || BOUNTY_MIN, maxFF = s.bff || BOUNTY_FF;
  const found = await findBounties(s, 24);
  const title = '💵 Bounties from ' + cash(min) + (FFS_KEY ? ', fair fight up to ' + maxFF + 'x' : '');
  if (!found.length) return title + '\nNobody available right now. Try again, or change /bountymin or /bountyff.';
  return title + '\n\n' + found.map(f => cash(f.b.reward) + (f.b.quantity > 1 ? ' x ' + f.b.quantity : '') +
    ', ' + f.b.target_name + ', level ' + f.b.target_level +
    (f.b.est ? '\n  FF ' + f.b.est.fair_fight.toFixed(2) + 'x, stats about ' + f.b.est.bs_estimate_human : '') +
    '\n  last seen ' + f.p.last_action.relative + '\n  ' + profileLink(f.b.target_id)).join('\n\n') +
    (FFS_KEY ? '' : '\n\nStrength unknown: add FFS_KEY to filter by fair fight.') +
    '\n\nSomeone else may claim it first.';
}

// Telegram messages have a size limit, so long lists are sent in parts
async function sendLong(blocks) {
  let text = '';
  for (const b of blocks) {
    if (text && text.length + b.length > 3500) { await send(text); text = ''; }
    text += (text ? '\n\n' : '') + b;
  }
  if (text) await send(text);
}

function countryCode(destination) {
  const name = destination === 'United Arab Emirates' ? 'UAE' : destination;
  return Object.keys(PLACES).find(k => PLACES[k][0] === name) || '';
}

// The country you are flying to or standing in, or '' when at or heading to Torn
async function destinationCode() {
  const t = (await torn('user?selections=travel')).travel || {};
  return countryCode(t.destination);
}

async function foreignList(s) {
  const only = await destinationCode();
  const stocks = await yata(), items = await prices();
  const wallet = await cashOnHand(), limit = spendable(wallet);
  const rows = [];
  for (const code of only ? [only] : Object.keys(PLACES)) {
    const c = stocks[code];
    if (!c) continue;
    for (const i of c.stocks) {
      const sell = worth(items, i.id);
      const ticket = only ? 0 : fare(code);   // already paid once you have left Torn
      const qty = Math.min(CAPACITY, affordable(limit, ticket, i.cost));
      if (i.cost > 0 && sell > i.cost && qty > 0) {
        rows.push({ code: code, i: i, sell: sell, update: c.update, qty: qty, ticket: ticket,
          profit: Math.min(qty, i.quantity) * (sell - i.cost) - ticket });
      }
    }
  }
  // Highest trip profit first; sold-out items go last, by what they would earn
  rows.sort((a, b) => b.profit - a.profit ||
    (b.qty * (b.sell - b.i.cost) - b.ticket) - (a.qty * (a.sell - a.i.cost) - a.ticket));
  const title = '🌍 Foreign stock' + (only ? ' in ' + PLACES[only][0] : '') + ', highest profit first';
  if (!rows.length) return send(title + '\n' + budgetNote(wallet) + '\nNothing profitable to buy with that.');
  await sendLong([title + '\nProfit = sell or market price (higher) - buy price\n' + budgetNote(wallet) + '\n' + feedNote].concat(
    rows.map(stockRow(only))));
}

// One item: price for one and for a full load, then what you can actually get
function stockRow(only) {
  return x => {
    const gain = x.sell - x.i.cost, can = Math.min(x.qty, x.i.quantity);
    let text = x.i.name + (only ? '' : ' (' + PLACES[x.code][0] + ')') +
      '\n  Buy ' + cash(x.i.cost) + ' (' + cash(x.i.cost * CAPACITY) + ' for ' + CAPACITY + ')' +
      '\n  +' + cash(gain) + ' each (+' + cash(gain * CAPACITY) + ')' +
      (x.ticket ? '\n  With ' + cash(x.ticket) + ' ticket: bring ' + cash(x.i.cost * CAPACITY + x.ticket) +
        ', profit ' + cash(gain * CAPACITY - x.ticket) : '');
    if (!x.i.quantity) text += '\n  SOLD OUT';
    else if (can < CAPACITY) text += '\n  Only ' + can + ' now: bring ' + cash(can * x.i.cost + x.ticket) + ', profit ' + cash(x.profit);
    return text + '\n  stock ' + x.i.quantity + ', ' + Math.round((now() - x.update) / 60) + ' min old  /watch_' +
      x.code + '_' + x.i.id;
  };
}

async function watchingList(s) {
  const rows = (s.watch || []).map(key => {
    const r = (s.stock || {})[key], code = key.split('_')[0];
    return (r ? r.name : key) + ' (' + PLACES[code][0] + ')\n  ' +
      (r ? 'stock ' + r.q + ', ' : '') + restockNote(r) + '\n  /restocks_' + key + '  /unwatch_' + key;
  });
  await sendLong(rows.length ? ['👀 Watching'].concat(rows)
    : ['You are not watching anything. Tap 🌍 Foreign stock, then a /watch link.']);
}

// Stats screens. Each part is fetched on its own, so one failure does not hide the rest.
async function v1(selection) {
  const url = 'https://api.torn.com/user/?selections=' + selection + '&key=' + TORN_KEY;
  const d = await (await fetch(url)).json();
  if (d.error) throw new Error(d.error.error);
  return d;
}

async function part(title, build) {
  try {
    const body = await build();
    return body ? title + '\n' + body : '';
  } catch (e) {
    return title + '\nNot available: ' + String(e.message).split(TORN_KEY).join('***');
  }
}

function num(n) { return Number(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

function nice(key) { return key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, ' '); }

// Lists every number above zero, using a nearby name when there is one
function numbers(node, label, out) {
  if (typeof node === 'number') {
    if (node > 0) out.push(label + ': ' + num(node));
  } else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      if (k === 'id' || k === 'company_id') continue;
      const name = node.name || (node.company || {}).name;
      numbers(v, name || (/^\d+$/.test(k) || k === 'points' || k === 'jobpoints' ? label : nice(k)), out);
    }
  }
  return out;
}

async function statsText() {
  const bars = await part('📶 Bars', async () => {
    const b = (await torn('user?selections=bars')).bars || {};
    return ['energy', 'nerve', 'happy', 'life'].filter(k => b[k])
      .map(k => nice(k) + ': ' + num(b[k].current) + '/' + num(b[k].maximum)).join('\n');
  });
  const battle = await part('⚔️ Battle stats', async () => {
    const d = await v1('battlestats');
    return ['strength', 'defense', 'speed', 'dexterity', 'total'].filter(k => d[k] !== undefined)
      .map(k => nice(k) + ': ' + num(Math.floor(d[k]))).join('\n');
  });
  const work = await part('🛠 Work stats', async () => {
    const d = await v1('workstats');
    const rows = ['manual_labor', 'intelligence', 'endurance'].filter(k => d[k] !== undefined);
    if (!rows.length) return '';
    return rows.map(k => nice(k) + ': ' + num(d[k])).join('\n') +
      '\nTotal: ' + num(rows.reduce((sum, k) => sum + d[k], 0));
  });
  const points = await part('💼 Job points', async () => {
    const d = await v1('jobpoints');
    return numbers(d.jobpoints || {}, 'Points', []).join('\n') || 'None';
  });
  const crime = await part('🕵️ Organized crime', async () => {
    const c = (await torn('user/organizedcrime')).organizedCrime;
    return c ? c.name + ' (' + c.status + (teamNote(c) ? ', ' + teamNote(c) : '') + ')' : '';
  });
  return [bars, battle, work, points, crime].filter(Boolean).join('\n\n');
}

async function networthText() {
  return part('🏦 Networth', async () => {
    const n = (await v1('networth')).networth || {};
    const rows = Object.entries(n)
      .filter(([k, v]) => v && !['total', 'timestamp', 'parsetime'].includes(k))
      .map(([k, v]) => nice(k) + ': ' + cash(v).replace('$-', '-$'));
    return 'Total: ' + cash(n.total) + '\n\n' + rows.join('\n');
  });
}

// Skills that don't come from crimes; everything else is listed under Crimes
const OTHER_SKILLS = ['hunting', 'racing', 'reviving'];

async function skillsText() {
  let all;
  const load = async () => all || (all = Object.values((await torn('user/skills')).skills || []));
  const rows = other => async () => (await load())
    .filter(x => OTHER_SKILLS.includes(String(x.name).toLowerCase()) === other)
    .sort((a, b) => b.level - a.level)
    .map(x => x.name + ': ' + x.level).join('\n') || 'None';
  return [await part('🧠 Crimes', rows(false)), await part('🎯 Other', rows(true))].join('\n\n');
}

function left(at) {
  const m = Math.max(0, Math.round((at - now()) / 60));
  return Math.floor(m / 1440) + 'd ' + Math.floor(m % 1440 / 60) + 'h ' + (m % 60) + 'm';
}

async function torn(path) {
  const url = 'https://api.torn.com/v2/' + path + (path.includes('?') ? '&' : '?') +
    'key=' + TORN_KEY + '&comment=tgalert';
  const d = await (await fetch(url)).json();
  if (d.error) throw new Error('Torn (' + path.split('?')[0] + '): ' + d.error.error);
  return d;
}

async function tg(method, body) {
  const res = await fetch('https://api.telegram.org/bot' + TG_TOKEN + '/' + method, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const d = await res.json();
  if (!d.ok) throw new Error('Telegram: ' + d.description);
  return d;
}

const ATTACK_HOURS = 24;    // attack alerts stay at least this long
const KEEP_HOURS = 3;       // chat messages older than this are deleted, change with /history
let chatLog = [];           // messages seen in this run: [id, unix time, sent by Sheila]

function remember(id, time, mine, hold) {
  if (id) chatLog.push([id, time || Math.floor(Date.now() / 1000), mine || 0, hold || 0]);
}

function keepLog(s) {
  s.chatLog = (s.chatLog || []).concat(chatLog.splice(0)).slice(-1000);
}

// Telegram only lets a bot delete messages younger than 48 hours
async function cleanChat(s) {
  keepLog(s);
  const hours = s.keep === undefined ? KEEP_HOURS : s.keep;
  if (!hours) return;
  const now = Math.floor(Date.now() / 1000);
  // The message that carries the buttons stays, so they don't disappear
  const newest = s.chatLog.reduce((id, m) => m[2] === 2 ? Math.max(id, m[0]) : id, 0);
  const old = s.chatLog.filter(m => m[1] <= now - Math.max(hours, m[3] || 0) * 3600 && m[0] !== newest).slice(0, 100);
  if (!old.length) return;
  const gone = new Set(old.filter(m => now - m[1] >= 48 * 3600).map(m => m[0]));
  const ids = old.filter(m => !gone.has(m[0])).map(m => m[0]);
  if (ids.length) {
    await tg('deleteMessages', { chat_id: CHAT, message_ids: ids });
    ids.forEach(id => gone.add(id));
  }
  s.chatLog = s.chatLog.filter(m => !gone.has(m[0]));
}

// The buttons go out only with /help, /start and first setup. Attaching them to
// every message would make them pop open again each time.
const KEYBOARD = 3;         // raise this to send everyone the buttons and menu again

async function send(text, hold, withButtons) {
  // One-line replies, such as "You are flying", need no opener
  if (intro && text.includes('\n')) text = intro + '\n\n' + text;
  intro = '';
  const message = { chat_id: CHAT, text: text };
  if (withButtons) {
    message.reply_markup = {
      keyboard: Object.keys(BUTTONS).reduce((rows, label, i) => {
        if (i === 0 || i % 2 === 1) rows.push([]);
        rows[rows.length - 1].push({ text: label });
        return rows;
      }, []),
      resize_keyboard: true, one_time_keyboard: true, is_persistent: false
    };
  }
  const d = await tg('sendMessage', message);
  remember(d.result && d.result.message_id, 0, withButtons ? 2 : 1, hold);
}

async function tick(s) {
  try {
    // With the webhook on, Telegram delivers messages itself
    if (!s.webhook) await commands(s, (await tg('getUpdates', { offset: s.offset || 0 })).result);
    await fireDue(s);
    await checkTorn(s);
    if (Date.now() - (s.slowAt || 0) > 15 * 60000) {
      await checkVirus(s);
      await checkRent(s);
      s.slowAt = Date.now();
    }
    // These are extras: a failure here must not stop the alerts above
    if (Date.now() - (s.extraAt || 0) > 5 * 60000) {
      s.extraAt = Date.now();
      for (const check of [checkBounties, checkCrime]) {
        try {
          await check(s);
        } catch (e) {
          console.log(String(e.message).split(TORN_KEY).join('***'));
        }
      }
    }
    if (Date.now() - (s.stockAt || 0) > 5 * 60000 - 5000) {
      s.stockAt = Date.now();
      try {
        await recordStock(s);
      } catch (e) {
        console.log(String(e.message));
      }
    }
    try {
      await flightUpdate(s);
    } catch (e) {
      console.log(String(e.message).split(TORN_KEY).join('***'));
    }
    await flyAlerts(s);
    await dailyReport(s);
    s.lastError = '';
  } catch (e) {
    // Report each new problem once, not every minute. Never echo the keys.
    const text = String(e.message).split(TORN_KEY).join('***').split(TG_TOKEN).join('***');
    console.log(text);
    intro = '';
    if (s.lastError !== text) await send('Bot problem: ' + text);
    s.lastError = text;
  }
}

// Telegram repeats this value with every delivery, so strangers cannot fake messages
async function hookSecret(token) {
  const data = new TextEncoder().encode('sheila-webhook:' + token);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
}

// One object holds Sheila's memory between runs
export class Sheila {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.queue = Promise.resolve();
    this.waiting = false;
  }

  // Ticks and messages take turns, so they never overwrite each other's changes
  inTurn(job) {
    const result = this.queue.then(job);
    this.queue = result.catch(() => {});
    return result;
  }

  async fetch(request) {
    const url = new URL(request ? request.url : 'https://sheila/tick');
    if (url.pathname === '/update') {
      const update = await request.json();
      await this.inTurn(() => this.receive(update));
      return new Response('ok');
    }
    if (url.pathname === '/setup') {
      return new Response(await this.inTurn(() => this.setup(url.searchParams.get('origin'))));
    }
    if (this.waiting) return new Response('busy');
    this.waiting = true;
    try {
      await this.inTurn(() => this.run());
    } finally {
      this.waiting = false;
    }
    return new Response('ok');
  }

  load() {
    TORN_KEY = (this.env.TORN_KEY || '').trim();
    FFS_KEY = (this.env.FFS_KEY || '').trim();
    TG_TOKEN = (this.env.TG_TOKEN || '').trim();
    PASSCODE = (this.env.PASSCODE || '').trim();
    AI = this.env.AI;
    return Boolean(TORN_KEY && TG_TOKEN && PASSCODE);
  }

  // Claims the chat of whoever sends the passcode first
  async claim(update) {
    const store = this.ctx.storage;
    CHAT = String(update.message.chat.id);
    const s = { timers: {}, offset: update.update_id + 1, keys: KEYBOARD };
    await store.put('chat', CHAT);
    remember(update.message.message_id, update.message.date);
    await setMenu();
    await send(welcome(), 0, true);
    return s;
  }

  // One message delivered by the webhook
  async receive(update) {
    if (!this.load()) return;
    const store = this.ctx.storage;
    CHAT = (await store.get('chat')) || '';
    let s = (await store.get('state')) || { timers: {} };
    const m = update.message;
    if (!m) return;
    if (!CHAT) {
      if ((m.text || '').trim() !== PASSCODE) {
        if (isStart(m)) await tg('sendMessage', { chat_id: m.chat.id, text: HELLO });
        return;
      }
      s = Object.assign(await this.claim(update), { webhook: true });
      keepLog(s);
      return store.put('state', s);
    }
    s.done = s.done || [];
    if (s.done.includes(update.update_id)) return;   // Telegram sent it twice
    s.done = s.done.concat(update.update_id).slice(-30);
    BUDGET = s.budget;
    try {
      await commands(s, [update]);
    } catch (e) {
      const text = String(e.message).split(TORN_KEY).join('***').split(TG_TOKEN).join('***');
      console.log(text);
      intro = '';
      if (String(m.chat.id) === CHAT) await send('Bot problem: ' + text);
    } finally {
      keepLog(s);
      await store.put('state', s);
    }
  }

  // Tells Telegram where to deliver messages
  async setup(origin) {
    if (!this.load()) return 'Add the TORN_KEY, TG_TOKEN and PASSCODE secrets first.';
    try {
      await tg('setWebhook', { url: origin + '/telegram', secret_token: await hookSecret(TG_TOKEN),
        allowed_updates: ['message'], max_connections: 1 });
    } catch (e) {
      return 'Could not turn on instant replies: ' + String(e.message).split(TG_TOKEN).join('***');
    }
    const store = this.ctx.storage;
    const s = (await store.get('state')) || { timers: {} };
    s.webhook = true;
    await store.put('state', s);
    return 'Instant replies are on. You can close this page.';
  }

  async run() {
    if (!this.load()) return console.log('Add the TORN_KEY, TG_TOKEN and PASSCODE secrets.');
    const store = this.ctx.storage;
    CHAT = (await store.get('chat')) || '';
    let s = await store.get('state');
    if (!CHAT) {
      if (s && s.webhook) return console.log('Waiting for the passcode in Telegram.');
      const updates = (await tg('getUpdates', {})).result;
      const hello = updates.filter(u => u.message && (u.message.text || '').trim() === PASSCODE).pop();
      if (!hello) {
        const start = updates.filter(u => isStart(u.message)).pop();
        if (start) {
          await tg('sendMessage', { chat_id: start.message.chat.id, text: HELLO });
          await tg('getUpdates', { offset: updates[updates.length - 1].update_id + 1 });   // greet once
        }
        return console.log('Waiting for the passcode in Telegram.');
      }
      s = await this.claim(hello);
      s.offset = updates[updates.length - 1].update_id + 1;
      await store.put('state', s);
    }
    s = s || { timers: {} };
    BUDGET = s.budget;
    try {
      if (s.keys !== KEYBOARD) {
        await setMenu();
        await send('⌨️ New button layout. Type / or tap Menu to see every command.', 0, true);
        s.keys = KEYBOARD;
      }
      await tick(s);
      try {
        await cleanChat(s);
      } catch (e) {
        console.log(String(e.message).split(TG_TOKEN).join('***'));
      }
    } finally {
      await saveHistory(store, s);
      keepLog(s);
      await store.put('state', s);
    }
  }
}

export default {
  async scheduled(event, env) {
    await env.SHEILA.get(env.SHEILA.idFromName('main')).fetch('https://sheila/tick');
  },
  async fetch(request, env) {
    const url = new URL(request.url);
    const sheila = () => env.SHEILA.get(env.SHEILA.idFromName('main'));
    if (url.pathname === '/telegram' && request.method === 'POST') {
      const secret = await hookSecret((env.TG_TOKEN || '').trim());
      if (request.headers.get('X-Telegram-Bot-Api-Secret-Token') !== secret) {
        return new Response('forbidden', { status: 403 });
      }
      return sheila().fetch('https://sheila/update', { method: 'POST', body: await request.text() });
    }
    if (url.pathname === '/setup') {
      return sheila().fetch('https://sheila/setup?origin=' + encodeURIComponent(url.origin));
    }
    return new Response('Sheila runs on a timer. Open /setup once to turn on instant replies.');
  }
};
