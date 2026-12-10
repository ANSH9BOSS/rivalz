export interface KitRuleGroup {
  readonly heading: 'Allowed' | 'Banned';
  readonly items: readonly string[];
}

export interface KitRuleSection {
  readonly number: string;
  readonly slug: string;
  readonly title: string;
  readonly rules?: readonly string[];
  readonly groups?: readonly KitRuleGroup[];
  readonly inventoryImage?: {
    readonly src: string;
    readonly alt: string;
    readonly width: number;
    readonly height: number;
  };
}

export const KIT_RULES_INTRO =
  'Competitive equipment, enchantment, potion, combat item, and cooldown rules.';

export const KIT_RULE_SECTIONS: readonly KitRuleSection[] = [
  {
    number: '01',
    slug: 'equipment-and-armor',
    title: 'Equipment & Armor',
    rules: [
      'Netherite Armor & Tools — Disabled.',
      'Mace — Unenchantable, capped at 4 hearts.',
      'Maces remain unlimited in quantity.',
    ],
  },
  {
    number: '02',
    slug: 'enchantment-restrictions',
    title: 'Enchantment Restrictions',
    groups: [
      {
        heading: 'Allowed',
        items: [
          'Sharpness IV.',
          'Protection III.',
          'Knockback II — Allowed only for trapping.',
          'Power IV on bows.',
        ],
      },
      {
        heading: 'Banned',
        items: ['Fire Aspect.', 'Flame.', 'Punch.', 'Lunge.'],
      },
    ],
  },
  {
    number: '03',
    slug: 'potion-regulations',
    title: 'Potion Regulations',
    groups: [
      {
        heading: 'Allowed',
        items: [
          'Weaving.',
          'Speed Tier I.',
          'Invisibility.',
          'Instant Health.',
          'Turtle Master.',
          'Strength Tier I.',
        ],
      },
      {
        heading: 'Banned',
        items: [
          'Debuff Potions.',
          'All types of Tipped Arrows.',
          'All Tier II potions except Instant Health II.',
        ],
      },
    ],
  },
  {
    number: '04',
    slug: 'combat-items',
    title: 'Combat Items',
    rules: [
      'Totem — Allowed only through loot drops.',
      'E-Gapples — Allowed, limit 2.',
      'Bow — Allowed with Power IV.',
      'Carting / XBow — Allowed, capped at 4.5 hearts.',
      'Cart — Allowed, capped at 4.5 hearts.',
    ],
  },
  {
    number: '05',
    slug: 'restricted-strategies',
    title: 'Restricted Strategies',
    rules: [
      'Bucket Draining — Banned.',
      'Lava during fights — Banned.',
      'Bed Bombing — Banned.',
      'Enderpearls — Banned.',
    ],
  },
  {
    number: '06',
    slug: 'item-cooldowns',
    title: 'Item Cooldowns',
    rules: [
      'Mace — 30 seconds.',
      'Chorus Fruit — 10 seconds.',
      'Enchanted Golden Apple — 8 seconds.',
    ],
  },
  {
    number: '07',
    slug: 'standard-loadout-inventory',
    title: 'Standard Loadout Inventory',
    inventoryImage: {
      src: '/assets/aistudio/image_e9345e45.png',
      alt: 'Official RivalzSmp Standard Loadout Inventory',
      width: 350,
      height: 332,
    },
  },
];
