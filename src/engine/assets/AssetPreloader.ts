import { AUDIO_ASSET_CONFIG } from '../../config/audio';
import { CORRUPTION_ENTRIES, REBIRTH_ASSET, WATT_STATES } from '../../data/corruptionRegistry';
import { WEAPON_ARSENAL_REGISTRY } from '../../data/weaponArsenalRegistry';

export const VISIT_SESSION_KEY = 'rivalzsmp.visited.v1';
export const ASSET_CACHE_STAMP_KEY = 'rivalzsmp.assets_warm.v1';

export interface AssetPreloadProgress {
  loaded: number;
  total: number;
  ratio: number;
  active: boolean;
  failedCount: number;
}

export interface InitialEntryPreloadResult {
  loaded: number;
  total: number;
  essentialFailed: boolean;
  failedEssentialUrls: string[];
  failedOptionalCount: number;
}

type ProgressListener = (progress: AssetPreloadProgress) => void;

interface ClassifiedAssetSpec {
  essentialImages: string[];
  optionalImages: string[];
  optionalBinaries: string[];
}

function normalizePath(path: string): string {
  const [clean] = path.split(/[?#]/);
  return clean || '/';
}

function getRouteModuleLoader(targetPath: string): (() => Promise<unknown>) | null {
  if (targetPath === '/concepts/corrupted') {
    return () => import('../../pages/CorruptedExperiencePage');
  }
  if (targetPath === '/concepts/ranked') {
    return () => import('../../pages/RankedExperiencePage');
  }
  if (targetPath === '/concepts') {
    return () => import('../../pages/ConceptsPage');
  }
  if (targetPath === '/concepts/weapons') {
    return () => import('../../pages/WeaponsExperiencePage');
  }
  if (targetPath === '/apply') {
    return () => import('../../pages/ApplyPage');
  }
  if (targetPath === '/recipes') {
    return () => import('../../pages/RecipesExperiencePage');
  }
  if (targetPath === '/rules') {
    return () => import('../../pages/RulesPage');
  }
  if (targetPath === '/kit-rules') {
    return () => import('../../pages/KitRulesPage');
  }
  if (targetPath === '/leaderboards') {
    return () => import('../../pages/LeaderboardsPage');
  }
  if (targetPath === '/players' || targetPath.startsWith('/players/')) {
    return () =>
      targetPath === '/players'
        ? import('../../pages/PlayersDirectoryPage')
        : import('../../pages/PlayerProfilePage');
  }
  if (targetPath === '/teams' || targetPath.startsWith('/teams/')) {
    return () =>
      targetPath === '/teams'
        ? import('../../pages/TeamsDirectoryPage')
        : import('../../pages/TeamProfilePage');
  }
  if (targetPath === '/compare') {
    return () => import('../../pages/ComparePage');
  }
  if (targetPath === '/hall-of-fame') {
    return () => import('../../pages/HallOfFamePage');
  }
  if (targetPath === '/activity') {
    return () => import('../../pages/ActivityCenterPage');
  }
  if (targetPath === '/status') {
    return () => import('../../pages/ServerStatusPage');
  }
  if (targetPath === '/community' || targetPath.startsWith('/community/')) {
    return () => import('../../pages/CommunityPage');
  }
  if (targetPath === '/events' || targetPath.startsWith('/events/')) {
    return () =>
      targetPath === '/events'
        ? import('../../pages/EventsPage')
        : import('../../pages/EventDetailPage');
  }
  if (targetPath !== '/') {
    return () => import('../../pages/PlaceholderRoutePage');
  }
  return null;
}

function getClassifiedRouteAssets(targetPath: string): ClassifiedAssetSpec {
  if (targetPath === '/') {
    return {
      essentialImages: ['/assets/brand/rivalz-logo.webp'],
      optionalImages: [
        '/assets/aistudio/image_95fe106d.png',
        '/assets/aistudio/ender_f30a6db0.png',
        '/assets/minecraft/textures/block/obsidian.png',
        '/assets/minecraft/textures/block/crying_obsidian.png',
      ],
      optionalBinaries: [],
    };
  }

  if (targetPath === '/concepts') {
    return {
      essentialImages: [
        '/assets/aistudio/image_95fe106d.png',
        '/assets/minecraft/textures/item/diamond_chestplate.png',
        '/assets/minecraft/textures/item/mace.png',
      ],
      optionalImages: ['/assets/brand/rivalz-logo.webp'],
      optionalBinaries: [],
    };
  }

  if (targetPath === '/concepts/corrupted') {
    const corruptionIcons = CORRUPTION_ENTRIES.map((c) => c.iconPath);
    const wattIcons = WATT_STATES.map((w) => w.iconPath);
    const mcTextures = [
      '/assets/minecraft/textures/block/obsidian.png',
      '/assets/minecraft/textures/block/crying_obsidian.png',
      '/assets/minecraft/textures/block/end_stone.png',
      '/assets/minecraft/textures/block/purpur_block.png',
      '/assets/minecraft/textures/block/basalt_side.png',
      '/assets/minecraft/textures/block/magma.png',
      '/assets/minecraft/textures/block/lava_still.png',
      '/assets/minecraft/textures/block/prismarine.png',
      '/assets/minecraft/textures/block/dark_prismarine.png',
      '/assets/minecraft/textures/block/gold_block.png',
      '/assets/minecraft/textures/block/quartz_block_side.png',
      '/assets/minecraft/textures/item/ender_pearl.png',
      '/assets/minecraft/textures/item/wind_charge.png',
      '/assets/minecraft/textures/item/trident.png',
      '/assets/minecraft/textures/gui/sprites/hud/heart/full.png',
      '/assets/minecraft/textures/block/reinforced_deepslate_side.png',
      '/assets/minecraft/textures/block/blackstone.png',
      '/assets/minecraft/textures/block/netherite_block.png',
      '/assets/minecraft/textures/item/end_crystal.png',
      '/assets/minecraft/textures/item/trial_key.png',
      '/assets/minecraft/textures/item/ominous_trial_key.png',
      '/assets/minecraft/textures/item/netherite_ingot.png',
      '/assets/minecraft/textures/item/golden_apple.png',
      REBIRTH_ASSET.iconPath,
    ];
    const weaponGlbs = WEAPON_ARSENAL_REGISTRY.weapons.map((w) => w.glbPath);
    return {
      essentialImages: [
        '/assets/aistudio/image_95fe106d.png',
        '/assets/aistudio/ender_f30a6db0.png',
        '/assets/minecraft/textures/block/obsidian.png',
        '/assets/minecraft/textures/block/crying_obsidian.png',
      ],
      optionalImages: [...corruptionIcons, ...wattIcons, ...mcTextures],
      optionalBinaries: weaponGlbs,
    };
  }

  if (targetPath === '/concepts/ranked') {
    return {
      essentialImages: ['/assets/minecraft/textures/item/diamond_chestplate.png'],
      optionalImages: [
        '/assets/minecraft/textures/item/emerald.png',
        '/assets/minecraft/textures/item/netherite_sword.png',
      ],
      optionalBinaries: [],
    };
  }

  if (targetPath === '/concepts/weapons') {
    return {
      essentialImages: ['/assets/minecraft/textures/item/mace.png'],
      optionalImages: [
        '/assets/minecraft/textures/item/netherite_sword.png',
        '/assets/minecraft/textures/item/netherite_ingot.png',
      ],
      optionalBinaries: ['/models/weaving.glb'],
    };
  }

  if (targetPath === '/rules') {
    return {
      essentialImages: ['/assets/minecraft/textures/item/enchanted_book.png'],
      optionalImages: [],
      optionalBinaries: [],
    };
  }

  if (targetPath === '/kit-rules') {
    return {
      essentialImages: ['/assets/minecraft/textures/item/mace.png'],
      optionalImages: [],
      optionalBinaries: [],
    };
  }

  if (targetPath === '/recipes') {
    return {
      essentialImages: [
        '/assets/minecraft/textures/block/crafting_table_top.png',
        '/assets/minecraft/textures/block/crafting_table_front.png',
        '/assets/minecraft/textures/entity/shulker/shulker_yellow.png',
        '/assets/minecraft/textures/item/ender_pearl.png',
      ],
      optionalImages: [
        '/assets/minecraft/textures/block/crafting_table_side.png',
        '/assets/minecraft/textures/block/oak_planks.png',
        '/assets/minecraft/textures/item/ender_eye.png',
        '/assets/minecraft/textures/entity/chest/ender.png',
      ],
      optionalBinaries: [],
    };
  }

  return { essentialImages: [], optionalImages: [], optionalBinaries: [] };
}

function getRouteAssetUrls(targetPath: string): {
  images: string[];
  binaries: string[];
} {
  const spec = getClassifiedRouteAssets(targetPath);
  return {
    images: [...spec.essentialImages, ...spec.optionalImages],
    binaries: spec.optionalBinaries,
  };
}

class IntelligentAssetPreloader {
  private readonly loadedUrls = new Set<string>();
  private readonly inFlight = new Map<string, Promise<boolean>>();
  private readonly listeners = new Set<ProgressListener>();
  private currentProgress: AssetPreloadProgress = {
    loaded: 0,
    total: 0,
    ratio: 1,
    active: false,
    failedCount: 0,
  };

  public subscribe(listener: ProgressListener): () => void {
    this.listeners.add(listener);
    listener(this.currentProgress);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(next: AssetPreloadProgress): void {
    this.currentProgress = next;
    this.listeners.forEach((l) => l(next));
  }

  public isReturningSession(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      const visited = window.sessionStorage.getItem(VISIT_SESSION_KEY) === '1';
      if (visited) return true;
      const stamped = window.localStorage.getItem(ASSET_CACHE_STAMP_KEY);
      if (stamped) {
        const ageMs = Date.now() - Number(stamped);
        if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs < 1000 * 60 * 60 * 6) {
          return true;
        }
      }
    } catch {
      // ignore storage errors
    }
    return false;
  }

  public markSessionComplete(): void {
    if (typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem(VISIT_SESSION_KEY, '1');
      window.localStorage.setItem(ASSET_CACHE_STAMP_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }
  }

  private loadImageAssetOnce(url: string, timeoutMs = 2600): Promise<boolean> {
    if (this.loadedUrls.has(url)) return Promise.resolve(true);
    const existing = this.inFlight.get(url);
    if (existing) return existing;

    const p = new Promise<boolean>((resolve) => {
      if (typeof Image === 'undefined') {
        resolve(true);
        return;
      }
      let settled = false;
      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          this.inFlight.delete(url);
          resolve(false);
        }
      }, timeoutMs);

      const img = new Image();
      img.onload = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        this.loadedUrls.add(url);
        this.inFlight.delete(url);
        resolve(true);
      };
      img.onerror = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        this.inFlight.delete(url);
        resolve(false);
      };
      img.src = url;
    });

    this.inFlight.set(url, p);
    return p;
  }

  private async loadImageAsset(
    url: string,
    timeoutMs = 2600,
    maxRetries = 0,
  ): Promise<boolean> {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const ok = await this.loadImageAssetOnce(url, timeoutMs);
      if (ok) return true;
      if (attempt < maxRetries) {
        await new Promise<void>((r) => window.setTimeout(r, 140 * (attempt + 1)));
      }
    }
    return false;
  }

  private loadBinaryAsset(url: string, timeoutMs = 2600): Promise<boolean> {
    if (this.loadedUrls.has(url)) return Promise.resolve(true);
    const existing = this.inFlight.get(url);
    if (existing) return existing;

    const p = (async () => {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(url, {
          signal: controller.signal,
          cache: 'force-cache',
        });
        window.clearTimeout(timer);
        if (!res.ok) return false;
        this.loadedUrls.add(url);
        return true;
      } catch {
        window.clearTimeout(timer);
        return false;
      } finally {
        this.inFlight.delete(url);
      }
    })();

    this.inFlight.set(url, p);
    return p;
  }

  private waitForFonts(timeoutMs = 1500): Promise<boolean> {
    if (typeof document === 'undefined' || !document.fonts?.ready) {
      return Promise.resolve(true);
    }
    return Promise.race([
      document.fonts.ready.then(() => true).catch(() => false),
      new Promise<boolean>((resolve) =>
        window.setTimeout(() => resolve(true), timeoutMs),
      ),
    ]);
  }

  private shouldSkipHeavyPrefetch(): boolean {
    if (typeof navigator === 'undefined') return false;
    const navConn = (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (navConn?.saveData) return true;
    if (navConn?.effectiveType === '2g' || navConn?.effectiveType === 'slow-2g') return true;
    return false;
  }

  /**
   * Warm cache gently on navigation hover / focus without blocking UI.
   */
  public warmRoute(targetPath: string): void {
    const clean = normalizePath(targetPath);
    const modLoader = getRouteModuleLoader(clean);
    if (modLoader) {
      void modLoader().catch(() => undefined);
    }
    if (this.shouldSkipHeavyPrefetch()) return;
    const assets = getRouteAssetUrls(clean);
    for (const imgUrl of assets.images.slice(0, 4)) {
      void this.loadImageAsset(imgUrl, 1600, 0);
    }
  }

  /**
   * Fast non-blocking navigation preload: awaits only the JS route chunk (up to maxWaitMs)
   * while warming essential route images asynchronously in the background.
   */
  public async preloadRouteChunk(
    targetPath: string,
    maxWaitMs = 280,
  ): Promise<void> {
    const clean = normalizePath(targetPath);
    const modLoader = getRouteModuleLoader(clean);
    const tasks: Array<Promise<unknown>> = [];
    if (modLoader) {
      tasks.push(modLoader().catch(() => undefined));
    }
    if (!this.shouldSkipHeavyPrefetch()) {
      const assets = getRouteAssetUrls(clean);
      for (const imgUrl of assets.images.slice(0, 4)) {
        void this.loadImageAsset(imgUrl, 1600, 0);
      }
    }
    if (tasks.length === 0) return;
    await Promise.race([
      Promise.all(tasks),
      new Promise<void>((resolve) => window.setTimeout(resolve, maxWaitMs)),
    ]);
  }

  /**
   * Real initial-entry asset preloader with essential vs. optional classification,
   * bounded retries, request timeouts, and exact callback progress reporting.
   */
  public async preloadInitialEntry(
    pathname: string,
    opts?: {
      onProgress?: (loaded: number, total: number, taskName: string) => void;
      essentialTimeoutMs?: number;
      optionalTimeoutMs?: number;
      maxRetries?: number;
      signal?: AbortSignal;
    },
  ): Promise<InitialEntryPreloadResult> {
    const clean = normalizePath(pathname);
    const spec = getClassifiedRouteAssets(clean);
    const modLoader = getRouteModuleLoader(clean);
    const essentialTimeout = opts?.essentialTimeoutMs ?? 4500;
    const optionalTimeout = opts?.optionalTimeoutMs ?? 2400;
    const maxRetries = opts?.maxRetries ?? 2;

    interface BootTask {
      url: string;
      essential: boolean;
      label: string;
      run: () => Promise<boolean>;
    }

    const tasks: BootTask[] = [];

    tasks.push({
      url: 'fonts:display',
      essential: false,
      label: 'INITIALIZING EXPERIENCE',
      run: () => this.waitForFonts(1300),
    });

    if (modLoader) {
      tasks.push({
        url: `route:${clean}`,
        essential: true,
        label: 'LOADING WORLD ASSETS',
        run: async () => {
          for (let attempt = 0; attempt <= maxRetries; attempt++) {
            try {
              await modLoader();
              return true;
            } catch {
              if (attempt < maxRetries) {
                await new Promise<void>((r) => window.setTimeout(r, 150));
              }
            }
          }
          return false;
        },
      });
    }

    for (const url of spec.essentialImages) {
      tasks.push({
        url,
        essential: true,
        label: 'LOADING WORLD ASSETS',
        run: () => this.loadImageAsset(url, essentialTimeout, maxRetries),
      });
    }

    for (const url of spec.optionalImages) {
      tasks.push({
        url,
        essential: false,
        label: 'LOADING WORLD ASSETS',
        run: () => this.loadImageAsset(url, optionalTimeout, 0),
      });
    }

    for (const url of spec.optionalBinaries.slice(0, 3)) {
      tasks.push({
        url,
        essential: false,
        label: 'LOADING WORLD ASSETS',
        run: () => this.loadBinaryAsset(url, optionalTimeout),
      });
    }

    const total = tasks.length;
    let loaded = 0;
    const failedEssentialUrls: string[] = [];
    let failedOptionalCount = 0;

    opts?.onProgress?.(0, total, 'LOADING WORLD ASSETS');

    await Promise.all(
      tasks.map(async (task) => {
        if (opts?.signal?.aborted) return;
        const ok = await task.run();
        if (opts?.signal?.aborted) return;
        loaded += 1;
        if (!ok) {
          if (task.essential) {
            failedEssentialUrls.push(task.url);
          } else {
            failedOptionalCount += 1;
          }
        }
        opts?.onProgress?.(loaded, total, task.label);
      }),
    );

    return {
      loaded,
      total,
      essentialFailed: failedEssentialUrls.length > 0,
      failedEssentialUrls,
      failedOptionalCount,
    };
  }

  /**
   * Executes real parallel preloading for destination module + fonts + textures + models + optional audio,
   * reporting deterministic progress without fabricated percentages and recovering gracefully on failures.
   */
  public async preloadRoute(
    targetPath: string,
    maxWaitMs = 1900,
  ): Promise<AssetPreloadProgress> {
    const clean = normalizePath(targetPath);
    const modLoader = getRouteModuleLoader(clean);
    const { images, binaries } = getRouteAssetUrls(clean);

    const tasks: Array<() => Promise<boolean>> = [];

    if (modLoader) {
      tasks.push(() =>
        modLoader()
          .then(() => true)
          .catch(() => false),
      );
    }
    tasks.push(() => this.waitForFonts(900));

    // Only enqueue essential/important assets not yet confirmed cached
    const pendingImages = images.filter((u) => !this.loadedUrls.has(u)).slice(0, 12);
    const pendingBins = binaries.filter((u) => !this.loadedUrls.has(u));

    for (const url of pendingImages) {
      tasks.push(() => this.loadImageAsset(url, maxWaitMs, 1));
    }
    for (const url of pendingBins) {
      tasks.push(() => this.loadBinaryAsset(url, maxWaitMs));
    }
    if (
      AUDIO_ASSET_CONFIG.ambientLoopUrl &&
      !this.loadedUrls.has(AUDIO_ASSET_CONFIG.ambientLoopUrl)
    ) {
      const audioUrl = AUDIO_ASSET_CONFIG.ambientLoopUrl;
      tasks.push(() => this.loadBinaryAsset(audioUrl, maxWaitMs));
    }

    const total = tasks.length;
    if (total === 0) {
      const done: AssetPreloadProgress = {
        loaded: 1,
        total: 1,
        ratio: 1,
        active: false,
        failedCount: 0,
      };
      this.emit(done);
      return done;
    }

    let loaded = 0;
    let failedCount = 0;

    this.emit({
      loaded: 0,
      total,
      ratio: 0,
      active: true,
      failedCount: 0,
    });

    const settledPromise = Promise.all(
      tasks.map((fn) =>
        fn().then((ok) => {
          loaded += 1;
          if (!ok) failedCount += 1;
          this.emit({
            loaded,
            total,
            ratio: Math.min(1, loaded / total),
            active: loaded < total,
            failedCount,
          });
        }),
      ),
    );

    await Promise.race([
      settledPromise,
      new Promise<void>((resolve) => window.setTimeout(resolve, maxWaitMs)),
    ]);

    const finalState: AssetPreloadProgress = {
      loaded,
      total,
      ratio: 1,
      active: false,
      failedCount,
    };
    this.emit(finalState);
    return finalState;
  }
}

export const assetPreloader = new IntelligentAssetPreloader();
