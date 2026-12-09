import { soundEngine } from '../../engine/audio/SoundEngine';

/**
 * HeroAmbientAudio — Facade delegating directly to the single unified RivalzSoundEngine
 * so homepage scroll modulation and chapter cues never spawn overlapping Web Audio contexts.
 */
class HeroAmbientAudioController {
  private enabled = false;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public enable(): void {
    this.enabled = true;
    soundEngine.markUserUnlocked();
    soundEngine.unlockAndStartAmbient();
  }

  public disable(): void {
    this.enabled = false;
  }

  public setEnabled(next: boolean): void {
    if (next) this.enable();
    else this.disable();
  }

  public updateScroll(progress: number): void {
    soundEngine.modulateAmbient(progress);
  }

  public triggerChapterCue(chapterIndex: number): void {
    soundEngine.triggerChapterCue(chapterIndex);
  }

  public dispose(): void {
    this.enabled = false;
  }
}

export const heroAmbientAudio = new HeroAmbientAudioController();
