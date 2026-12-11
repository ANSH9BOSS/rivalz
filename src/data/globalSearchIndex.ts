import { PUBLIC_ROUTES } from '../config/routes';
import {
  CONCEPT_LOGO_ASSETS,
  CORRUPTED_COMMANDS,
  CORRUPTION_ENTRIES,
  REBIRTH_ASSET,
  VERIFIED_CRAFTING_RECIPES,
  WATT_STATES,
} from './corruptionRegistry';
import { WEAPONS_SMP_REGISTRY } from './weaponsSmpRegistry';
import {
  DIAMOND_SPEAR_SPEC,
  DRAGON_EGG_SPEC,
  HIERARCHY_HAMMER_SPEC,
} from './rankedSmpRegistry';
import { ITEMS_BY_ID, RECIPE_DATA_REGISTRY } from './recipes.data';
import { RULE_CATEGORIES } from './rules.data';
import { KIT_RULE_SECTIONS } from './kit-rules.data';

export type AtlasStaticCategory =
  | 'concepts'
  | 'powers_weapons'
  | 'recipes'
  | 'rules_guides';

export interface AtlasStaticItem {
  id: string;
  category: AtlasStaticCategory;
  badge: string;
  title: string;
  subtitle: string;
  path: string;
  keywords: string[];
  accentHex?: string;
}

const STATIC_ITEMS: AtlasStaticItem[] = (() => {
  const items: AtlasStaticItem[] = [];

  // 1. Core Concept Hubs
  (Object.values(CONCEPT_LOGO_ASSETS)).forEach((concept) => {
    items.push({
      id: `concept-${concept.conceptId}`,
      category: 'concepts',
      badge: 'Concept',
      title: concept.title,
      subtitle: concept.subtitle,
      path: `/concepts/${concept.conceptId}`,
      keywords: [concept.conceptId, concept.title, concept.subtitle, 'concept'],
      accentHex: concept.palette.accent,
    });
  });

  // 2. Corrupted SMP Powers, Rebirth, Watt & Commands
  for (const c of CORRUPTION_ENTRIES) {
    items.push({
      id: `corruption-${c.id}`,
      category: 'powers_weapons',
      badge: 'Corruption',
      title: `${c.name} — ${c.epithet}`,
      subtitle: `${c.verifiedMechanics.activationCommand} · ${c.verifiedMechanics.cooldown} cooldown`,
      path: `/concepts/corrupted`,
      keywords: [
        c.id,
        c.name,
        c.epithet,
        'corruption',
        'corrupted smp',
        c.verifiedMechanics.cooldown,
        ...c.verifiedMechanics.configuredParams,
      ],
      accentHex: c.decorativeVisual.accentHex,
    });
  }

  items.push({
    id: 'corrupted-rebirth',
    category: 'powers_weapons',
    badge: 'Corrupted',
    title: REBIRTH_ASSET.name,
    subtitle: REBIRTH_ASSET.verifiedSummary,
    path: '/concepts/corrupted',
    keywords: ['rebirth', 'change corruption', 'watt', 'corrupted'],
    accentHex: '#EAB308',
  });

  for (const w of WATT_STATES) {
    items.push({
      id: `watt-${w.level}`,
      category: 'powers_weapons',
      badge: 'Watt Polarity',
      title: w.label,
      subtitle: w.confirmedRule,
      path: '/concepts/corrupted',
      keywords: [w.label, w.shortLabel, 'watt', 'watts', 'polarity'],
      accentHex: '#873CFF',
    });
  }

  for (const cmd of CORRUPTED_COMMANDS) {
    items.push({
      id: `cmd-${cmd.command}`,
      category: 'rules_guides',
      badge: 'Command',
      title: cmd.command,
      subtitle: `${cmd.summary} (${cmd.usageNote})`,
      path: '/concepts/corrupted',
      keywords: [cmd.command, 'command', cmd.summary, 'corrupted'],
      accentHex: '#A855F7',
    });
  }

  for (const rec of VERIFIED_CRAFTING_RECIPES) {
    items.push({
      id: `corrupted-recipe-${rec.id}`,
      category: 'recipes',
      badge: 'Corrupted Craft',
      title: `${rec.name} Recipe`,
      subtitle: `${rec.subtitle} · ${rec.note}`,
      path: '/concepts/corrupted',
      keywords: [
        rec.name,
        rec.subtitle,
        'recipe',
        'crafting',
        ...rec.ingredientsSummary.map((i) => i.id.replace(/_/g, ' ')),
      ],
      accentHex: rec.accentHex,
    });
  }

  // 3. Weapons SMP Arsenal (33 verified weapons)
  for (const w of WEAPONS_SMP_REGISTRY) {
    const abilityNames = w.abilities.map((a) => a.name).join(' · ');
    items.push({
      id: `weapon-${w.id}`,
      category: 'powers_weapons',
      badge: `Weapon · ${w.weaponClass}`,
      title: w.name,
      subtitle: `${w.stats.damage}${abilityNames ? ` · ${abilityNames}` : ''}`,
      path: '/concepts/weapons',
      keywords: [
        w.id,
        w.name,
        w.category,
        w.weaponClass,
        'weapon',
        'weapons smp',
        ...w.abilities.map((a) => a.name),
        ...w.stats.enchantments,
      ],
      accentHex: w.visualFx.primaryHex,
    });
  }

  // 4. Ranked SMP Core Relics & Hierarchy
  items.push(
    {
      id: 'ranked-hammer',
      category: 'powers_weapons',
      badge: 'Ranked #1',
      title: HIERARCHY_HAMMER_SPEC.name,
      subtitle: `${HIERARCHY_HAMMER_SPEC.subtitle} · Sentencing & Verdict`,
      path: '/concepts/ranked',
      keywords: ['hierarchy hammer', 'hammer', 'rank 1', 'sentencing', 'verdict'],
      accentHex: '#F2BC45',
    },
    {
      id: 'ranked-spear',
      category: 'powers_weapons',
      badge: 'Ranked Weapon',
      title: DIAMOND_SPEAR_SPEC.name,
      subtitle: DIAMOND_SPEAR_SPEC.traits.join(' · '),
      path: '/concepts/ranked',
      keywords: ['diamond spear', 'spear', 'lunge', 'ranked'],
      accentHex: '#60A5FA',
    },
    {
      id: 'ranked-dragon-egg',
      category: 'powers_weapons',
      badge: 'Ranked Artifact',
      title: DRAGON_EGG_SPEC.name,
      subtitle: 'Global dimensional locator across 60M block range',
      path: '/concepts/ranked',
      keywords: ['dragon egg', 'egg', 'locator', 'ranked'],
      accentHex: '#A855F7',
    },
  );

  // 5. Custom Crafting Recipes (17 Official Server Recipes)
  for (const recipe of RECIPE_DATA_REGISTRY) {
    const outItem = ITEMS_BY_ID[recipe.outputId];
    items.push({
      id: `recipe-${recipe.id}`,
      category: 'recipes',
      badge: `Recipe #${String(recipe.order).padStart(2, '0')}`,
      title: recipe.name,
      subtitle: `Crafts ${recipe.outputCount}× ${outItem.name}`,
      path: `/recipes?recipe=${encodeURIComponent(recipe.id)}`,
      keywords: [
        recipe.id,
        recipe.name,
        recipe.outputId,
        'recipe',
        'craft',
        ...outItem.aliases,
      ],
      accentHex: recipe.accentHex,
    });
  }

  // 6. Server Rules Categories (15 Categories)
  for (const ruleCat of RULE_CATEGORIES) {
    items.push({
      id: `rule-${ruleCat.slug}`,
      category: 'rules_guides',
      badge: `Rule ${ruleCat.number}`,
      title: ruleCat.title,
      subtitle: ruleCat.subtitle,
      path: `/rules/${encodeURIComponent(ruleCat.slug)}`,
      keywords: [
        ruleCat.number,
        ruleCat.slug,
        ruleCat.title,
        ruleCat.subtitle,
        ruleCat.summary,
        ...ruleCat.keywords,
      ],
      accentHex: '#A855F7',
    });
  }

  // 7. Kit Rules Handbook (7 Sections)
  for (const kit of KIT_RULE_SECTIONS) {
    const detailText =
      kit.rules?.join(' ') ||
      kit.groups?.flatMap((g) => g.items).join(' ') ||
      'Competitive loadout handbook';
    items.push({
      id: `kit-${kit.slug}`,
      category: 'rules_guides',
      badge: `Kit Rule ${kit.number}`,
      title: kit.title,
      subtitle: detailText.slice(0, 96),
      path: '/kit-rules',
      keywords: [
        kit.number,
        kit.slug,
        kit.title,
        'kit',
        'kit rules',
        'mace',
        detailText,
      ],
      accentHex: '#F2BC45',
    });
  }

  // 8. Public Navigation Pages
  for (const route of PUBLIC_ROUTES) {
    if (route.path.startsWith('/concepts/')) continue;
    items.push({
      id: `route-${route.path}`,
      category: 'rules_guides',
      badge: 'Page',
      title: route.label,
      subtitle: route.description,
      path: route.path,
      keywords: [route.label, route.path, route.description, 'page'],
      accentHex: '#8429E8',
    });
  }

  items.push({
    id: 'route-events',
    category: 'rules_guides',
    badge: 'Page',
    title: 'Competitive Events',
    subtitle: 'Tournaments, seasonal schedules, and event rosters',
    path: '/events',
    keywords: ['events', 'tournaments', 'brackets', 'schedule'],
    accentHex: '#F2BC45',
  });

  return items;
})();

export function searchStaticAtlas(
  rawQuery: string,
  categoryFilter: AtlasStaticCategory | 'all' = 'all',
  limit = 24,
): AtlasStaticItem[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) {
    if (categoryFilter === 'all') return [];
    return STATIC_ITEMS.filter((item) => item.category === categoryFilter).slice(
      0,
      limit,
    );
  }

  const tokens = q.split(/\s+/).filter(Boolean);
  const scored: Array<{ item: AtlasStaticItem; score: number }> = [];

  for (const item of STATIC_ITEMS) {
    if (categoryFilter !== 'all' && item.category !== categoryFilter) continue;

    const titleLower = item.title.toLowerCase();
    const subLower = item.subtitle.toLowerCase();
    const badgeLower = item.badge.toLowerCase();
    const kwLower = item.keywords.join(' ').toLowerCase();

    let score = 0;
    if (titleLower === q) score += 160;
    else if (titleLower.startsWith(q)) score += 120;
    else if (titleLower.includes(q)) score += 90;

    if (badgeLower.includes(q)) score += 50;
    if (subLower.includes(q)) score += 45;
    if (kwLower.includes(q)) score += 40;

    if (score === 0 && tokens.length > 1) {
      const combined = `${titleLower} ${subLower} ${badgeLower} ${kwLower}`;
      if (tokens.every((t) => combined.includes(t))) {
        score += 35;
      }
    }

    if (score > 0) {
      scored.push({ item, score });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.item);
}
