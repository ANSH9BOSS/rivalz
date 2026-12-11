import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  BASE_CRAFTING_SLOT_SPREAD,
  BASE_CRAFTING_SLOT_Y,
  computeCraftingSlotTransform,
  RecipeDirector,
} from '../src/engine/recipes/CraftingAnimationEngine';
import { RECIPE_ANIMATION_PROFILES } from '../src/data/recipes.data';
import { getSlotLocalCoords } from '../src/engine/recipes/RecipeTransitionEngine';
import {
  validateRegisteredPlayersPage,
  validateRegisteredTeamsPage,
} from '../src/services/rivalzValidators';
import { AdaptiveQualityManager } from '../src/engine/arsenal/AdaptiveQualityManager';
import { FRACTURE_POOL_CAPACITY } from '../src/engine/arsenal/RealityFractureEngine';
import { MAX_SURFACE_SAMPLES } from '../src/engine/arsenal/WeaponAssetManager';
import type { HardwareCapabilities, QualityProfile } from '../src/engine/performance/PerformanceEngine';
import { OFFICIAL_RIVALZ_CONFIG } from '../src/config/officialConfig';
import { BRAND_CONFIG } from '../src/config/brand';

const ROOT = process.cwd();

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('Crafting Recipes — Zero-Shrinking Slot Transform Solver', () => {
  const profile = RECIPE_ANIMATION_PROFILES['shulker-assembly'];
  const slot4 = getSlotLocalCoords(4);
  const slot0 = getSlotLocalCoords(0);

  it('keeps exact baseline coordinates and scale = 1.0 in READY', () => {
    const t = computeCraftingSlotTransform({
      phase: 'READY',
      targetCoord: slot0,
      fromCoord: slot0,
      itemKind: 'retained',
      isSwitching: false,
      switchProgress: 1,
      craftProgress: 0,
      postCraftRestoreProgress: 1,
    });
    assert.equal(t.scale, 1);
    assert.equal(t.ly, BASE_CRAFTING_SLOT_Y);
    assert.ok(Math.abs(t.lx - slot0.x * BASE_CRAFTING_SLOT_SPREAD) < 1e-9);
    assert.ok(Math.abs(t.lz - slot0.z * BASE_CRAFTING_SLOT_SPREAD) < 1e-9);
  });

  it('converges and restores to EXACT scale = 1.0 and baseline position after CRAFTED finishes', () => {
    const director = new RecipeDirector(false);
    director.skipArrival();

    director.triggerCraftPreview(profile);
    assert.equal(director.phase, 'CRAFTING_LIFT');

    // Step across lift -> converge -> materialize -> crafted -> postCraftRestore
    let completedCount = 0;
    for (let i = 0; i < 160; i++) {
      director.step(0.03, profile, undefined, () => {
        completedCount += 1;
      });
    }

    assert.equal(completedCount, 1);
    assert.equal(director.phase, 'CRAFTED');
    assert.equal(director.getPostCraftRestoreProgress(), 1);

    const restored = computeCraftingSlotTransform({
      phase: director.phase,
      targetCoord: slot4,
      fromCoord: slot0,
      itemKind: 'migrated',
      isSwitching: false,
      switchProgress: 1,
      craftProgress: director.craftProgress,
      postCraftRestoreProgress: director.getPostCraftRestoreProgress(),
    });
    assert.equal(restored.scale, 1);
    assert.equal(restored.ly, BASE_CRAFTING_SLOT_Y);
    assert.equal(restored.lx, slot4.x * BASE_CRAFTING_SLOT_SPREAD);
    assert.equal(restored.lz, slot4.z * BASE_CRAFTING_SLOT_SPREAD);

    // Rapid re-click Craft -> step to completion again -> must still equal exact 1.0
    director.triggerCraftPreview(profile);
    for (let i = 0; i < 160; i++) {
      director.step(0.03, profile);
    }
    const afterSecondCraft = computeCraftingSlotTransform({
      phase: director.phase,
      targetCoord: slot0,
      fromCoord: slot4,
      itemKind: 'entering',
      isSwitching: false,
      switchProgress: 1,
      craftProgress: director.craftProgress,
      postCraftRestoreProgress: director.getPostCraftRestoreProgress(),
    });
    assert.equal(afterSecondCraft.scale, 1);
    assert.equal(afterSecondCraft.ly, BASE_CRAFTING_SLOT_Y);
  });

  it('restores immediately on resetRecipe(), triggerRecipeSwitch(), and toggleInspect() exit', () => {
    const director = new RecipeDirector(false);
    director.skipArrival();
    director.triggerCraftPreview(profile);
    for (let i = 0; i < 30; i++) director.step(0.025, profile);

    director.resetRecipe();
    assert.equal(director.phase, 'READY');
    assert.equal(director.getPostCraftRestoreProgress(), 1);

    director.triggerCraftPreview(profile);
    for (let i = 0; i < 160; i++) director.step(0.03, profile);
    director.toggleInspect(true);
    assert.equal(director.phase, 'INSPECT');
    director.toggleInspect(false);
    assert.equal(director.phase, 'CRAFTED');
    assert.equal(director.getPostCraftRestoreProgress(), 1);

    director.triggerRecipeSwitch();
    assert.equal(director.phase, 'READY');
    assert.equal(director.getPostCraftRestoreProgress(), 1);
  });
});

describe('Registered Teams & Players Payload Validators (/teams resilience)', () => {
  it('handles empty teams directory with total: 0 safely', () => {
    const parsed = validateRegisteredTeamsPage({
      total: 0,
      limit: 24,
      offset: 0,
      items: [],
    });
    assert.ok(parsed);
    assert.equal(parsed.total, 0);
    assert.deepEqual(parsed.items, []);
  });

  it('handles direct arrays, nested { data }, { teams }, and malformed banner layers without throwing', () => {
    const wrapped = validateRegisteredTeamsPage({
      data: {
        teams: [
          {
            id: 'team_void',
            teamName: 'Void Vanguard',
            tag: 'VOID',
            rating: 1420,
            memberCount: 7,
            banner: { baseColor: 'black', layers: null },
          },
          {
            id: 'team_broken_banner',
            name: 'Ash Legion',
            status: 'DISBANDED',
            banner: { layers: [{ pattern: 123, color: null }, 'corrupt'] },
          },
        ],
        total: 12,
      },
    });
    assert.ok(wrapped);
    assert.equal(wrapped.total, 12);
    assert.equal(wrapped.items.length, 2);
    assert.equal(wrapped.items[0].name, 'Void Vanguard');
    assert.equal(wrapped.items[0].teamElo, 1420);
    assert.equal(wrapped.items[1].archived, true);
    assert.ok(Array.isArray(wrapped.items[1].banner?.layers));

    const directArrayPlayers = validateRegisteredPlayersPage([
      {
        playerUuid: 'abc-123',
        username: 'AnshBoss',
        online: true,
        rating: 1580,
        currentTeamId: 'team_void',
        teamName: 'Void Vanguard',
        division: 'diamond',
      },
    ]);
    assert.ok(directArrayPlayers);
    assert.equal(directArrayPlayers.items.length, 1);
    assert.equal(directArrayPlayers.items[0].currentTeamName, 'Void Vanguard');
    assert.equal(directArrayPlayers.items[0].division?.name, 'Diamond');
  });
});

describe('Weapons SMP — Particle & Visual Optimization', () => {
  const baseCaps: HardwareCapabilities = {
    webglSupported: true,
    webgl2Supported: true,
    isSoftwareGl: false,
    devicePixelRatio: 2,
    viewportWidth: 1440,
    viewportHeight: 900,
    hardwareConcurrency: 8,
    isMobileViewport: false,
    isTouchDevice: false,
    reducedMotion: false,
  };

  const mkProfile = (level: QualityProfile['level']): QualityProfile => ({
    level,
    dpr: 2,
    antialias: true,
    msaaSamples: 4,
    smaa: false,
    bloom: true,
    shadows: true,
    shadowMapSize: 2048,
    reflectorRes: 512,
    transmission: false,
    anisotropy: 4,
    instanceCount: 1,
    shaderGrain: false,
    toneMappingExposure: 1,
  });

  it('reduces particle pool and adaptive budgets by ~70% and disables idle bloom overdraw', () => {
    assert.equal(FRACTURE_POOL_CAPACITY, 3200);
    assert.equal(MAX_SURFACE_SAMPLES, 3200);

    const mgr = new AdaptiveQualityManager();
    const ultra = mgr.resolveBudget(baseCaps, mkProfile('ultra'));
    const high = mgr.resolveBudget(baseCaps, mkProfile('high'));
    const medium = mgr.resolveBudget(baseCaps, mkProfile('balanced'));
    const low = mgr.resolveBudget(baseCaps, mkProfile('low'));

    // Original baseline was 11000 / 7200 / 3600 / 1400
    assert.ok(ultra.fractureFragments <= 3500 && ultra.fractureFragments >= 2800);
    assert.ok(high.fractureFragments <= 2400);
    assert.ok(medium.fractureFragments <= 1300);
    assert.ok(low.fractureFragments <= 500);
    assert.equal(ultra.enableBloom, false);
    assert.equal(high.enableBloom, false);
  });
});

describe('Structural Architecture & Regression Guards', () => {
  it('restores native browser scrolling without Lenis in PublicLayout', () => {
    const src = readSrc('src/layouts/public/PublicLayout.tsx');
    assert.ok(!src.includes('lenis') && !src.includes('Lenis'));
  });

  it('mounts RouteErrorBoundary in App.tsx and defines Tailwind v4 no-scrollbar utility', () => {
    const appSrc = readSrc('src/App.tsx');
    const cssSrc = readSrc('src/index.css');
    const selectorSrc = readSrc('src/components/corrupted/v5/CorruptionSelector.tsx');
    assert.ok(appSrc.includes('RouteErrorBoundary'));
    assert.ok(cssSrc.includes('@utility no-scrollbar'));
    assert.ok(selectorSrc.includes('overflow-y-hidden') && selectorSrc.includes('no-scrollbar'));
  });

  it('prevents Rules numerals clipping and upgrades ComparePage paginated directory', () => {
    const rulesSrc = readSrc('src/pages/RulesPage.tsx');
    const compareSrc = readSrc('src/pages/ComparePage.tsx');
    const recipesPageSrc = readSrc('src/pages/RecipesExperiencePage.tsx');
    const weaponsStageSrc = readSrc('src/components/weapons/WeaponsStage3D.tsx');

    assert.ok(!rulesSrc.includes('leading-[0.86]'));
    assert.ok(!rulesSrc.includes('leading-[0.88]'));
    assert.ok(rulesSrc.includes('leading-[1.08]'));
    assert.ok(!compareSrc.includes('defaultPlayers.slice(0, 8)'));
    assert.ok(!compareSrc.includes('defaultTeams.slice(0, 8)'));
    assert.ok(compareSrc.includes('Load More'));
    assert.ok(recipesPageSrc.includes('CraftingTransformSymbol'));
    assert.ok(weaponsStageSrc.includes('IntersectionObserver'));
  });

  it('wires official Discord invite link https://discord.gg/Jme8T9pGg and DiscordIcon across navigation and CTAs', () => {
    assert.equal(OFFICIAL_RIVALZ_CONFIG.discord.inviteUrl, 'https://discord.gg/Jme8T9pGg');
    assert.equal(BRAND_CONFIG.discordInviteUrl, 'https://discord.gg/Jme8T9pGg');

    const iconsSrc = readSrc('src/components/ui/Icons.tsx');
    const topNavSrc = readSrc('src/components/navigation/TopNav.tsx');
    const footerSrc = readSrc('src/layouts/public/PublicLayout.tsx');
    const menuSrc = readSrc('src/components/navigation/FullscreenMenu.tsx');
    const homeSrc = readSrc('src/pages/HomePage.tsx');
    const applySrc = readSrc('src/pages/ApplyPage.tsx');
    const communitySrc = readSrc('src/pages/CommunityPage.tsx');

    assert.ok(iconsSrc.includes('export const DiscordIcon'));
    assert.ok(topNavSrc.includes('DiscordIcon') && topNavSrc.includes('discordInviteUrl'));
    assert.ok(footerSrc.includes('DiscordIcon') && footerSrc.includes('discordInviteUrl'));
    assert.ok(menuSrc.includes('DiscordIcon') && !menuSrc.includes('R/DC'));
    assert.ok(homeSrc.includes('DiscordIcon'));
    assert.ok(applySrc.includes('DiscordIcon'));
    assert.ok(communitySrc.includes('DiscordIcon'));
  });
});
