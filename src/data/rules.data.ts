export type RuleVisualizationKind =
  | 'combat'
  | 'protection'
  | 'evidence'
  | 'appeals'
  | 'kit-rules';

export interface RuleSubsection {
  readonly id: string;
  readonly heading: string;
  readonly items: readonly string[];
}

export interface RuleCategory {
  readonly index: number;
  readonly number: string;
  readonly slug: string;
  readonly title: string;
  readonly subtitle: string;
  readonly iconId: string;
  readonly iconAlt: string;
  readonly summary: string;
  readonly rules: readonly string[];
  readonly subsections?: readonly RuleSubsection[];
  readonly keywords: readonly string[];
  readonly visualization?: RuleVisualizationKind;
}

export const OFFICIAL_RULES_INTRO =
  'Read all competitive, community, and combat policies carefully before joining RivalzSmp.';

export const OFFICIAL_APPEAL_CHANNEL = '・🎫︰ticket';

export const RULE_CATEGORIES: readonly RuleCategory[] = [
  {
    index: 1,
    number: '01',
    slug: 'community-conduct',
    title: 'Community & Conduct',
    subtitle: 'Respect, chat discipline & staff authority',
    iconId: 'minecraft:writable_book',
    iconAlt: 'Book and Quill',
    summary:
      'Keep every interaction respectful, constructive, and aligned with Discord and server guidelines.',
    rules: [
      'Treat all players and staff with basic respect. Harassment, hate speech, slurs, doxxing threats, or personal attacks are strictly prohibited.',
      'Keep all text, voice, builds, and media strictly SFW. NSFW, shock, or discriminatory content will result in immediate removal.',
      'Do not spam chat, flood channels, abuse voice soundboards, or post unauthorized advertisements and external server invites.',
      'Follow staff instructions during active moderation reviews and use designated Discord channels for disputes instead of public arguments.',
    ],
    keywords: [
      'respect',
      'conduct',
      'harassment',
      'toxicity',
      'sfw',
      'nsfw',
      'spam',
      'staff',
      'community',
      '01',
    ],
  },
  {
    index: 2,
    number: '02',
    slug: 'combat-pvp',
    title: 'Combat & PvP',
    subtitle: '60s combat tag, prohibited explosives & TNT Minecarts',
    iconId: 'minecraft:netherite_sword',
    iconAlt: 'Netherite Sword',
    summary:
      'Active engagements follow strict combat-log timers, restricted explosive items, and capped TNT Minecart damage.',
    rules: [
      'Combat Logging is strictly prohibited: a 60-second combat tag triggers on player engagement, and disconnecting before the 60s timer expires results in automatic death and inventory loss.',
      'End Crystals, Respawn Anchors, and Bed bombing are strictly prohibited during PvP combat.',
      'Elytras are strictly prohibited during active PvP combat.',
      'TNT Minecarts are permitted for PvP and traps, subject to a hard damage cap of 3.5 hearts max damage.',
      'Avoid spawn-camping or holding players in inescapable combat loops without fair counterplay.',
    ],
    subsections: [
      {
        id: 'combat-items',
        heading: 'Permitted & Restricted Combat Mechanics',
        items: [
          'End Crystal: Prohibited in PvP combat.',
          'Respawn Anchor: Prohibited in PvP combat.',
          'Bed Bombing: Prohibited in PvP combat.',
          'Elytra: Prohibited during active combat.',
          'TNT Minecart: Permitted for PvP & traps (3.5 hearts max damage).',
        ],
      },
    ],
    keywords: [
      'combat',
      'pvp',
      '60',
      '60s',
      '60 seconds',
      'combat log',
      'combat logging',
      'end crystal',
      'crystal',
      'respawn anchor',
      'anchor',
      'bed',
      'bed bombing',
      'elytra',
      'tnt minecart',
      'minecart',
      '3.5',
      '3.5 hearts',
      'hearts',
      '02',
    ],
    visualization: 'combat',
  },
  {
    index: 3,
    number: '03',
    slug: 'vision-logging',
    title: 'Vision Logging (VLOG)',
    subtitle: 'Visibility abuse & tactical disconnect prevention',
    iconId: 'minecraft:spyglass',
    iconAlt: 'Spyglass',
    summary:
      'Intentionally logging out to break visual tracking or evade hostile observation is classified as Vision Logging (VLOG).',
    rules: [
      'Vision Logging (VLOG) — disconnecting intentionally to vanish from another player’s line of sight, evade an active chase, or mask your position — is strictly forbidden.',
      'Reconnecting selectively to scout surroundings, ambush pursuers from logout invulnerability, or dodge incoming engagements violates fair-play rules.',
      'Verified Replay Mod or Flashback footage demonstrating deliberate VLOG behavior is admissible for moderation enforcement.',
    ],
    keywords: [
      'vlog',
      'vision logging',
      'vision',
      'logging',
      'logout',
      'disconnect',
      'chase',
      'evade',
      '03',
    ],
  },
  {
    index: 4,
    number: '04',
    slug: 'fair-play-exploits',
    title: 'Fair Play & Exploits',
    subtitle: 'Zero tolerance for cheats, radar & bug abuse',
    iconId: 'minecraft:end_crystal',
    iconAlt: 'End Crystal',
    summary:
      'All gameplay must remain strictly vanilla-fair without unauthorized client modifications, radar, or exploit abuse.',
    rules: [
      'Hacked clients, X-Ray texture packs or mods, freecam, auto-clickers, macro scripts, and movement/reach enhancements are strictly banned.',
      'Entity/player radars, FriendGuard overlays, or minimaps displaying hidden players, caves, or underground bases are prohibited.',
      'Do not abuse chunk-reload tricks (including F3 + A wall-peeking), item duplication glitches, or plugin/server bugs. Report any discovered exploit immediately to Staff.',
    ],
    keywords: [
      'fair play',
      'exploits',
      'cheat',
      'hacks',
      'hacking',
      'xray',
      'x-ray',
      'freecam',
      'macro',
      'radar',
      'friendguard',
      'f3 + a',
      'f3+a',
      'dupe',
      'glitch',
      '04',
    ],
  },
  {
    index: 5,
    number: '05',
    slug: 'world-gameplay',
    title: 'World & Gameplay',
    subtitle: 'Server stability, survival integrity & world boundaries',
    iconId: 'minecraft:obsidian',
    iconAlt: 'Obsidian Block',
    summary:
      'Survival progression, raiding, and world building must respect server performance and SMP world borders.',
    rules: [
      'Do not construct lag machines, excessive entity farms, or intentional chunk-overload contraptions designed to degrade TPS.',
      'Respect configured world borders, dimension restrictions, and seasonal event boundaries set by administration.',
      'Base raiding and survival looting are governed by active RivalzSmp gameplay policies unless protected by explicit rules below.',
    ],
    keywords: [
      'world',
      'gameplay',
      'lag machine',
      'tps',
      'border',
      'raid',
      'grief',
      'redstone',
      '05',
    ],
  },
  {
    index: 6,
    number: '06',
    slug: 'player-protection',
    title: 'Player Protection',
    subtitle: '200 × 200 spawn protection & 30-minute new-player grace',
    iconId: 'minecraft:shield',
    iconAlt: 'Shield',
    summary:
      'Unarmored players within the 200 × 200 Spawn zone and newly joined players under 30-minute grace receive targeted protection.',
    rules: [
      'Inside the 200 × 200 zone centered around Spawn, unarmored players are protected and must not be killed unprovoked.',
      'Self-Defense Exceptions: Unarmored Spawn protection is forfeited immediately if that unarmored player attacks you or steals your items.',
      'New-Player Protection: Newly joined players are granted 30 minutes of initial protection to establish themselves safely.',
      'Standard combat, weapon, and fair-play rules continue to apply throughout the Spawn zone — Spawn is not an unrestricted anarchy shelter for armed combat.',
    ],
    subsections: [
      {
        id: 'spawn-exceptions',
        heading: 'When Unarmored Protection Does Not Apply',
        items: [
          'The unarmored player initiates an attack against you.',
          'The unarmored player steals your items or loot.',
          'The player equips armor or engages as an armed combatant.',
        ],
      },
    ],
    keywords: [
      'protection',
      'spawn',
      '200',
      '200x200',
      '200 × 200',
      'unarmored',
      'self defense',
      'self-defense',
      'steal',
      'attack',
      '30',
      '30 minutes',
      'new player',
      'grace',
      '06',
    ],
    visualization: 'protection',
  },
  {
    index: 7,
    number: '07',
    slug: 'teams-alliances',
    title: 'Teams & Alliances',
    subtitle: 'Registered teams & ban on permanent alliances',
    iconId: 'minecraft:trial_key',
    iconAlt: 'Trial Key',
    summary:
      'Players compete within official team registrations; permanent cross-team alliances are strictly prohibited.',
    rules: [
      'Teams must adhere strictly to official RivalzSmp team registration and roster rules.',
      'Permanent alliances, shared long-term coalitions, or covert multi-team pacts between separate teams are strictly forbidden.',
      'Teams must engage independently in territory, resource, and competitive conflicts except under verified temporary alliance conditions.',
    ],
    keywords: [
      'teams',
      'alliance',
      'alliances',
      'permanent alliance',
      'coalition',
      'team',
      'roster',
      '07',
    ],
  },
  {
    index: 8,
    number: '08',
    slug: 'temporary-alliances',
    title: 'Temporary Alliances',
    subtitle: 'Exceptionally powerful threats & immediate separation',
    iconId: 'minecraft:ominous_trial_key',
    iconAlt: 'Ominous Trial Key',
    summary:
      'Brief cross-team cooperation is allowed strictly against an exceptionally powerful threat and ends the moment it is eliminated.',
    rules: [
      'Temporary alliances between separate teams are permitted only when responding to an exceptionally powerful or dominant threat.',
      'Cooperation must remain strictly focused on neutralizing that specific threat without sharing permanent bases, stashes, or non-threat targets.',
      'Once the threat is eliminated or withdraws from the engagement, all temporarily allied teams must separate immediately.',
    ],
    keywords: [
      'temporary alliance',
      'temporary',
      'alliance',
      'threat',
      'separate',
      'separation',
      'cooperation',
      '08',
    ],
  },
  {
    index: 9,
    number: '09',
    slug: 'targeting-fairness',
    title: 'Targeting & Fairness',
    subtitle: 'Anti-dogpiling & competitive integrity',
    iconId: 'minecraft:iron_sword',
    iconAlt: 'Iron Sword',
    summary:
      'Out-of-game stalking, stream-sniping, and unfair multi-team dogpiling undermine fair competition and are forbidden.',
    rules: [
      'Coordinated harassment, persistent spawn-hunting, or unfair multi-team dogpiling against individual players is prohibited.',
      'Stream-sniping, using external broadcasts to track hidden bases or live movements, and out-of-game meta-gaming are strictly forbidden.',
      'Competitive rivalry must take place in-game through legitimate scouting, skill, and fair engagements.',
    ],
    keywords: [
      'targeting',
      'fairness',
      'stream sniping',
      'dogpiling',
      'hunting',
      'harassment',
      'meta-gaming',
      '09',
    ],
  },
  {
    index: 10,
    number: '10',
    slug: 'enforcement',
    title: 'Enforcement',
    subtitle: 'Staff review, rollbacks & proportional sanctions',
    iconId: 'minecraft:netherite_ingot',
    iconAlt: 'Netherite Ingot',
    summary:
      'Administration enforces rules with proportional penalties, exploit rollbacks, and binding dispute rulings.',
    rules: [
      'Staff may issue warnings, mutes, temporary suspensions, item or rank forfeitures, or permanent bans depending on violation severity and prior history.',
      'Staff reserve the authority to investigate suspicious combat or progression, pause disputed trades, and rollback confirmed exploit losses.',
      'Attempting to bypass enforcement, deceive investigating moderators, or pressure staff publicly incurs escalated sanctions.',
    ],
    keywords: [
      'enforcement',
      'staff',
      'ban',
      'mute',
      'rollback',
      'punishment',
      'sanction',
      '10',
    ],
  },
  {
    index: 11,
    number: '11',
    slug: 'accounts-ious',
    title: 'Accounts & IOUs',
    subtitle: 'Single-account integrity & binding player agreements',
    iconId: 'minecraft:emerald',
    iconAlt: 'Emerald',
    summary:
      'Alternate accounts are prohibited, and mutually confirmed IOUs carry enforceable competitive weight.',
    rules: [
      'Alternate accounts ("alts") are strictly prohibited for ban evasion, extra lives/progression, cooldown bypassing, chunk loading, or scouting.',
      'Only your primary approved Minecraft account may participate on RivalzSmp.',
      'Mutually confirmed IOUs, wagers, and formal trade obligations are binding — defaulting intentionally or scamming confirmed IOUs is enforceable.',
    ],
    keywords: [
      'accounts',
      'alt',
      'alts',
      'alternate account',
      'ban evasion',
      'iou',
      'ious',
      'trade',
      'scam',
      'wager',
      '11',
    ],
  },
  {
    index: 12,
    number: '12',
    slug: 'evidence-requirements',
    title: 'Evidence Requirements',
    subtitle: 'Replay Mod & Flashback admissibility standards',
    iconId: 'minecraft:enchanted_book',
    iconAlt: 'Enchanted Book',
    summary:
      'Replay Mod and Flashback validate logging violations, but cannot serve as standalone proof of hacking.',
    rules: [
      'Replay Mod and Flashback recordings are accepted as valid evidence for combat logging, vision logging (VLOG), chase logging, and positional rule violations.',
      'Replay Mod and Flashback recordings are NOT sufficient as standalone evidence for hacking or cheat accusations due to potential client-side recording delays and packet desync.',
      'Cheating accusations require direct first-person POV footage, unmistakable server-side logs, or corroborating staff verification.',
    ],
    subsections: [
      {
        id: 'recording-matrix',
        heading: 'Replay Mod & Flashback Scope',
        items: [
          'Valid For: Combat logging, Vision Logging (VLOG), chase logging, and world-rule verification.',
          'Not Standalone Proof For: Reach, velocity, killaura, or combat-cheat accusations.',
        ],
      },
    ],
    keywords: [
      'evidence',
      'replay mod',
      'replay',
      'flashback',
      'recording',
      'pov',
      'hacking',
      'desync',
      'delay',
      'vlog',
      'combat logging',
      'chase logging',
      '12',
    ],
    visualization: 'evidence',
  },
  {
    index: 13,
    number: '13',
    slug: 'reports-punishments',
    title: 'Reports & Punishments',
    subtitle: 'Ticketed reporting & false-report accountability',
    iconId: 'minecraft:crying_obsidian',
    iconAlt: 'Crying Obsidian',
    summary:
      'Submit unedited evidence privately via official Discord tickets; fabricated or deceptive reports carry strict penalties.',
    rules: [
      'Report rule violations privately through official Discord tickets with clear IGNs, timestamps, and unedited supporting clips.',
      'Public witch-hunting, chat accusations, or leaking partial clips to provoke harassment is prohibited.',
      'Submitting falsified screenshots, edited recordings, or bad-faith false reports results in immediate disciplinary action.',
    ],
    keywords: [
      'reports',
      'punishments',
      'report',
      'ticket',
      'false report',
      'witch hunt',
      'evidence',
      '13',
    ],
  },
  {
    index: 14,
    number: '14',
    slug: 'appeals',
    title: 'Appeals',
    subtitle: `Official Discord ticket workflow (${OFFICIAL_APPEAL_CHANNEL})`,
    iconId: 'minecraft:amethyst_shard',
    iconAlt: 'Amethyst Shard',
    summary: `Submit all punishment appeals and formal dispute reviews through ${OFFICIAL_APPEAL_CHANNEL} on the official Discord server.`,
    rules: [
      `To appeal a punishment or contest a moderation ruling, open an official ticket inside ${OFFICIAL_APPEAL_CHANNEL} on the RivalzSmp Discord.`,
      'Include your exact Minecraft username, date of the incident, the stated reason, and any unedited counter-evidence.',
      'Do not DM staff members directly or recreate duplicate tickets for an active review.',
    ],
    keywords: [
      'appeals',
      'appeal',
      'unban',
      'discord',
      'ticket',
      'open ticket',
      '・🎫︰ticket',
      '14',
    ],
    visualization: 'appeals',
  },
  {
    index: 15,
    number: '15',
    slug: 'competitive-kit-rules',
    title: 'Competitive Kit Rules',
    subtitle: 'Approved loadouts, Mace policy & /kit-rules handbook',
    iconId: 'minecraft:mace',
    iconAlt: 'Minecraft Mace',
    summary:
      'Competitive loadouts, Mace permissions, and equipment restrictions follow the dedicated RivalzSmp Kit Rules specification.',
    rules: [
      'All competitive engagements must conform to the official Competitive Kit Rules handbook before entering combat.',
      'Mace Policy: Unlimited, subject to existing approved kit rules.',
      'Always verify current approved weapon classes and loadout rules on the dedicated Kit Rules page prior to ranked or organized fights.',
    ],
    keywords: [
      'kit',
      'kit rules',
      'competitive kit',
      'mace',
      'loadout',
      'enchantment',
      'potion',
      'cooldown',
      '15',
    ],
    visualization: 'kit-rules',
  },
];

export function findRuleCategoryByParam(
  param: string | null | undefined,
): RuleCategory | null {
  if (!param) return null;
  const cleaned = param.trim().toLowerCase().replace(/^#/, '');
  if (!cleaned) return null;

  return (
    RULE_CATEGORIES.find((cat) => {
      if (cat.slug === cleaned) return true;
      if (cat.number === cleaned) return true;
      if (String(cat.index) === cleaned) return true;
      if (cleaned.padStart(2, '0') === cat.number) return true;
      return false;
    }) ?? null
  );
}

export interface RuleSearchMatch {
  readonly category: RuleCategory;
  readonly score: number;
  readonly matchedInTitle: boolean;
  readonly snippet: string;
}

export function searchRuleCategories(rawQuery: string): RuleSearchMatch[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];

  const tokens = q.split(/\s+/).filter(Boolean);
  const results: RuleSearchMatch[] = [];

  for (const cat of RULE_CATEGORIES) {
    const titleLower = cat.title.toLowerCase();
    const subtitleLower = cat.subtitle.toLowerCase();
    const summaryLower = cat.summary.toLowerCase();
    const keywordsLower = cat.keywords.map((k) => k.toLowerCase());
    const allBullets = [
      ...cat.rules,
      ...(cat.subsections?.flatMap((s) => [s.heading, ...s.items]) ?? []),
    ];

    let score = 0;
    let matchedInTitle = false;
    let bestSnippet = cat.summary;

    if (cat.number === q || String(cat.index) === q) {
      score += 120;
      matchedInTitle = true;
    }

    if (titleLower.includes(q)) {
      score += 90;
      matchedInTitle = true;
    }
    if (subtitleLower.includes(q)) {
      score += 55;
      bestSnippet = cat.subtitle;
    }
    if (summaryLower.includes(q)) {
      score += 45;
      bestSnippet = cat.summary;
    }
    if (keywordsLower.some((kw) => kw.includes(q) || q.includes(kw))) {
      score += 65;
    }

    for (const bullet of allBullets) {
      const bLower = bullet.toLowerCase();
      if (bLower.includes(q)) {
        score += 50;
        bestSnippet = bullet;
        break;
      }
    }

    // Multi-token fallback scoring
    if (tokens.length > 1 || score === 0) {
      const combined = [
        cat.number,
        cat.title,
        cat.subtitle,
        cat.summary,
        ...cat.keywords,
        ...allBullets,
      ]
        .join(' ')
        .toLowerCase();

      const allTokensPresent = tokens.every((tok) => combined.includes(tok));
      if (allTokensPresent) {
        score += 30 * tokens.length;
        const matchedBullet = allBullets.find((b) =>
          tokens.some((tok) => b.toLowerCase().includes(tok)),
        );
        if (matchedBullet) bestSnippet = matchedBullet;
      }
    }

    if (score > 0) {
      results.push({
        category: cat,
        score,
        matchedInTitle,
        snippet: bestSnippet,
      });
    }
  }

  return results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.category.index - b.category.index;
  });
}
