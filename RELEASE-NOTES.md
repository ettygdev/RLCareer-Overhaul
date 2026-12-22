# RLCareer Overhaul 1.0.0

## What changed since v0.11.16

This release brings ranked play into the same career as club competitions, transfers and training. A player you meet in a ranked game can appear in Recent Players, join your party and become a recurring contact on Y. A promise made in an interview can come back into the news after your next series. Managers and players see the same scene from different sides of the roster.

[Installation and controls](README.md) · [Credits](CREDITS.md) · [Third-party notices](THIRD-PARTY-NOTICES.txt)

## Continuing an existing career

Keep your current save and replace the launcher beside RL Career Hub. Back up the entire saves folder before updating. Existing careers can change difficulty, enable cheats and use the new conversations, events and ranked features. The opener for a new career lets you review the world, regional formats and difficulty before the season begins.

Overhaul targets **RL Career Hub 0.2.0-beta.38 on Windows x64**. Native menus, parties, ratings, inventory and career currency operate in the offline career session. Online Rocket League ranks, accounts and purchases are separate.

## Career Ranked

### Three ladders and a seasonal progression system

- Play or simulate Duel, Doubles and Standard. Each playlist has its own MMR, placements, match history and standings. The simulated population includes career players with individual ratings and activity.
- Ranked seasons start at Season 25 for a newly initialized ranked season record and run for four calendar months. Each playlist has ten placements. Simulated games count. The end of a season applies a soft rating reset and starts a fresh placement record.
- Track the best placed tier and progress toward seasonal rewards through eligible wins. The season system connects rating changes, reward tiers and titles to the career inventory.
- Simulated players play sessions of different lengths, with more games on their main playlist. Club competition dates affect availability. The daily simulation uses shared calculations to reduce repeated work across large player pools.
- Play as a Pro uses the selected player's available 1v1, 2v2 and 3v3 ratings, including World Editor changes. You can adjust difficulty separately for each mode.

### Competitive inside Rocket League

The retained career session opens Competitive through Rocket League's own menus. The three tiles show career-specific ranks, playlist information and population. Hover details work with the mouse and controller focus. Tile alignment, spacing, transitions and click areas were revised to keep the highlighted playlist readable.

The results screen matches portraits, rank emblems, divisions and MMR to the native scoreboard order. The result flow handles a confirmed forfeit as well as a completed match, captures the score before leaving and updates progression. Play Again lets you queue from the results screen. Ranked fixtures stay out of club trophy records, competition brackets and Honours totals.

## Friends, parties and player identity

- Recent Players links opponents and teammates to their career profiles. Friendship requests can be accepted or declined. Home groups outstanding requests into a single counter, with individual decisions in the detailed view.
- Seen requests are acknowledged so restarting the game does not replay the same notification. Presence, invitations and friend list changes refresh in the retained session. Identity matching and stable row ordering address nicknames switching between entries.
- Invite friends from the native social menu, review the party and remove a member from the party card. The game updates visible cars, presets and portraits as members join, leave or change appearance.
- Play as a Pro carries the selected identity into matches. The identity refresh now responds to changes, reducing repeated native lookups and avoiding a crash during menu startup.

## Starting a career and editing the world

The creation screen summarizes your choices before the Hub generates the world. World Editor supports editing official player ratings and playlist MMR, creating regional organizations and working with player profiles, attributes and Composure. Grouped forms replace redundant controls. Custom clubs appear in standings and tournament views.

Regional Open sizes can differ within a career. The final field has 16 teams in every format.

| Entries | Route into the final field |
| ---: | --- |
| 16 | Direct entry |
| 32 | Swiss qualification |
| 64 | Play-In followed by Swiss qualification |

Standalone mode includes competition data and tournament views adapted from Modifier. Standings, qualifying groups, Play-In, Swiss, playoffs, Winter Cup, Season, Agency and Honours share the Hub layout. The launcher can also detect an installed Modifier. Regional settings, extended competitions, mixed-format series and qualification paths are reflected in the calendar and competition views.

## Player and Manager careers

### Decisions, training and contracts

Players can discuss roles with their coach and request different lineups by playlist. For example, a player can ask to start in 1v1 and sit out 3v3. An accepted change is written into Squad when the lineup is eligible. Trust, squad depth and the coach's decision still matter.

Managers control recruitment, budgets, staff and club decisions. Training selection was repaired for Manager saves. Player cards separate identity, morale and rating dials, including the controlled player's Overall. Training plans, offers, agents, sponsors, facilities and equipment use revised views with more consistent navigation.

The inbox prioritizes pending decisions and their deadlines over ordinary updates. Office and Agency share this distinction. Notifications and Chats use dedicated conversation views. News sorting and duplicate handling make it easier to follow a story as it develops.

### Recruitment and roster changes

- Strong relationships can form a duo. Partners may prefer a joint move, turn down an individual approach, look for a third player or reunite after a separation. Available places and transfer conditions constrain moves.
- Free agents can rebuild a roster in an available unsigned team slot. Results can make an unsigned lineup more attractive to organizations.
- Recruitment trials simulate **three scrims**. The result combines performance, teammates' opinions and the evaluations of the coach and management. A successful trial can lead to an offer. A scheduled club scrim is a practice fixture with a different purpose.
- Clubs can explore a replacement before announcing a move. Rumors and private conversations can give the affected player an early warning. A rumor alone does not complete a transfer.
- Standalone AI clubs evaluate recent competitive form, player dissatisfaction, squad needs, available places and potential upgrades. Ranked games do not count as poor club form. Most squads target three or four players, with rare larger squads. Recruitment, youth intake, replacements and season turnover use those targets.
- Cross-region opportunities take international reputation into account. Transfers still depend on sporting and financial eligibility. The standalone policy checks the supported Hub engine before activation and leaves the separate Modifier integration alone.

## Career Events and reputation

Career Events has its own screen. Decisions are separated by role so a player can respond to personal choices without taking over club management. Events can have deadlines, immediate effects and later follow-ups. The event history gives context to decisions that resurface.

| Area | Examples of developments |
| --- | --- |
| Sporting | Runs of bad form, rapid development, tactical changes, substitute performances, early retirement and roster breakups |
| Internal | Scrim disputes, disagreements with a coach, captaincy challenges, playing time, salary demands, contract refusals and leaked conversations |
| Financial | Sponsor changes, investment, budget cuts, payment issues, personal deals, ownership changes and performance bonuses |
| Personal | Fatigue, motivation, breaks, settling after transfers, relocation, travel issues and changes in popularity |
| Competitions | Eligibility issues, emergency substitutions, invitations, international bootcamps, prestige scrims and future qualification changes |

Eligibility depends on the state of the career. For example, travel incidents depend on upcoming events and a player on the bench can become dissatisfied over time. Changes to future regional slots take effect in the relevant season.

### Eight independent reputation scores

| Reputation | Where it matters |
| --- | --- |
| Sporting | Performance and interest from stronger teams |
| Professional | Coach and management confidence, including trial decisions |
| Media | Visibility, interviews and public attention |
| Commercial | Sponsorship and earning opportunities |
| Teamwork | Teammate feedback and willingness to play together |
| Loyalty | Relationships with organizations and recruitment decisions |
| Clutch | Performances in close or important matches |
| International | Interest from teams in other regions |

These scores can move in different directions. A decisive win may increase sporting and clutch reputation while a public attack on a teammate damages trust and future recruitment prospects.

## Y, interviews and the news cycle

### Accounts, conversations and consequences

Players, coaches and creators have public activity on Y. Search for a coach by name, nickname or club. Profile walls bring recent and archived posts together, separate replies from original posts and avoid mixing creator accounts with players who share a numeric identifier. Creator activity includes reporting, analysis, opinions and reactions to developing stories.

Private messages support free text, reactions, read status, unread messages, aliases, blocking and conversation history. A reply can finish after you leave the conversation. Opening a chat preserves messages about existing events instead of turning them into fresh replies to an earlier message.

Characters use relationship history, trust, personality, recent results and earlier commitments. They can initiate contact, remember a detail, react to a joke, accept an apology or let an argument develop into a rivalry. Repeated hostility can affect morale and trust, lead to complaints or make a contact stop responding. Public disagreements and reconciliation can attract comments and news coverage.

Written agreements go through career checks. Invitations, confirmed actions and requests for clarification have different outcomes. A conversation about practice does not automatically create a match. Generic invitations without a real trial or scrim were removed. Routine approaches share a cooldown, with longer intervals for repeat contacts, training, recruitment trials and bootcamps. Urgent developments can still interrupt the calendar.

### Optional local AI

Choose Light, Balanced or High in Settings. Qwen3 runs locally through llama.cpp after the chosen model is downloaded and verified. French and English conversations use speaker history, game context and character-specific styles. The runtime can stay loaded between replies, queues requests for its single generation slot and unloads after inactivity.

The language setting for arguments offers Mild, Standard and Explicit. Explicit allows stronger language in private player conversations. Coaches and public posts have separate behavior. Updated handling of shorthand, comparisons and retirement taunts helps characters respond to the current subject. Stray emoji codes, role labels and repeated lines are filtered. A contextual local comeback can be used after repeated rejected generations.

Installation reports progress and tests the downloaded model. A repair option reinstalls the selected tier. The interface distinguishes a timeout, a rejected answer, a paused session and an unsaved reply. Retry is available where appropriate.

### Interviews

Interviews pause simulation and open a dedicated, centered screen. Journalists can cover a series, a contract, a rumor, a former club, a lineup dispute or a public controversy. Choose a prepared answer, write your own or skip. With local AI, the reporter generates a question and can follow up on your actual words without another button press. Each interview ends after at most two questions.

A typed answer can be interpreted without choosing its tone. The career engine applies the recognized outcome. Supporting teammates, criticizing the coach, challenging management or making a promise can affect relationships and public coverage. Later results can bring a promise back into the conversation. Built-in questions and prepared answers remain available if generation is unavailable.

## Career Wiki, statistics and Hub navigation

The Wiki links clubs, players, staff, creators and competitions. Browse results, standings and playoff brackets, including brackets reconstructed from available fixtures. Player profile pages show career context and individual information. Access the Wiki through Standings.

Honours separates summary cards from table filters. Inspect goals, assists, saves, shots, demolitions and score alongside per-game figures and accuracy. Simulated results contribute where data is available. Estimates and missing historical coverage are distinguished from recorded performance.

Home, Next Match, Matches, Season, Training, Office, transfers, Club, Settings, Socials and the inbox received coordinated layouts. Updates address panel heights, contrast, overlapping labels, controller hover, repeated tabs and focus after returning from Rocket League. Media playback remembers consent. Failed launches return an error instead of leaving a permanent launching message.

## Strategies, bots and match control

### Designing a play

Strategies has four kickoff plans and four in-game plans. Use the pitch to position cars and draw role-specific routes. Assign Car 1, Car 2 and Car 3, choose the kickoff taker or a two-car approach and define the contact and next action. Mawkzy and side-flip options are separate. Color-coded roles, D-pad shortcuts and local strategy files support editing and reuse.

### Team communication and movement

- Configure Quick Chat categories and issue orders or requests. Bots can initiate calls when the situation changes and respond to other bots as well as the human player. Small formats have their own communication adjustments.
- First-to-ball priority, support spacing and cover were revised to reduce double commits and collisions. The last player stays behind the play more often. Low-boost routing, contested pads, open nets, slow touches, aerial passes, recoveries and zero-second play received targeted changes.
- Team Coordination defaults to enabled when the preference is missing. Quick Chat processing does less work during active play and pauses with the match menu.
- In supported matches, **Sim the Rest** appears in the pause menu and disappears on resume. The simulated finish supplies the result and individual player scores for the post-match screen.

Match results now handle missing scorer and assist lists in 3v3 fixtures. Earlier goals are recovered from recorded games when available, and existing player statistics are preserved.

## Garage, shop, rewards and presentation

Purchased car bodies can be equipped directly from a receipt or the career garage. Blue and orange presets carry into the retained session. Incompatible decals remain saved. Native previews, party cars and match appearances refresh when a preset changes.

The career shop uses rotating offers and expanded drop pools. The six standard pools gained 52 distinct products across Sport, Special, Deluxe, Import, Exotic and Black Market. Golden Egg retained its separate selection. Eligible drops can be reopened from the preview.

Club-supplied equipment, credits and bonus grants now produce receipts. Pending notices survive a reload until acknowledged. Existing club kits are recognized to avoid granting them a second time. Tournament, RLCS and seasonal SSL titles received display and reload fixes.

Presentation updates include player portraits, team crests, HUD artwork, the ranked results screen and intermission and timeout audio. The launcher includes both recordings and 24 coach portraits. The local assets folder supports replacement images, audio and strategies. Existing overrides are preserved during initialization.

## Settings, performance and compatibility

- Enable Cheats during creation or from Settings in an existing career. Grouped controls cover career credits, personal funds, club budget, Overall, individual attributes, playlist MMR, morale, coach trust, Y followers, items, drops and tournament titles. Changes apply to the selected career.
- The Hub can start Rocket League without a scheduled opponent. Session handling tracks the game process, BakkesMod connection, native menu and RLBot runtime. An early refusal releases the startup screen. A visible game window alone no longer counts as a usable session.
- Match completion, cancellation, training and ranked requeue can reuse the retained session. Startup recovery protects the saved career from temporary exhibition fixtures. Native game commands and career state are coordinated when switching back to the Hub.
- Daily progression, ranked simulation, player lookups, garage exports, social refreshes and archived Y profile searches received performance work. The archive index exists in memory and preserves saved history.
- The launcher verifies update downloads against the expected release, size and digest. Windows file properties and the Hub version badge now identify RLCareer Overhaul 1.0.0. The release guide, changelog, credits and third-party notices can be read directly from the executable.

## Contributors

**[FilstaNet](https://github.com/FilstaNet)** contributed RL Career Hub Modifier. **[r1nnit](https://github.com/r1nnit)** contributed to Modifier, Play as a Pro and UI-Scale. **Ettyg99** maintains Overhaul and its integrations. See the [credits](CREDITS.md) and [third-party notices](THIRD-PARTY-NOTICES.txt) for the full attribution and license texts.

