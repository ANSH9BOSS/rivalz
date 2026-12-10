import gsap from 'gsap';

export interface NavbarDomRefs {
  header: HTMLElement | null;
  logoInner: HTMLElement | null;
  linkInners: HTMLElement[];
  activeIndicator: HTMLElement | null;
  menuIconBars: HTMLElement[];
  menuLabelInner: HTMLElement | null;
}

class NavbarAnimationControllerClass {
  private activeTimeline: gsap.core.Timeline | null = null;

  public killActive(): void {
    if (this.activeTimeline) {
      this.activeTimeline.kill();
      this.activeTimeline = null;
    }
  }

  public resetImmediate(refs: NavbarDomRefs | null): void {
    this.killActive();
    if (!refs) return;

    const elements = [
      refs.logoInner,
      ...refs.linkInners,
      refs.menuLabelInner,
      ...refs.menuIconBars,
    ].filter(Boolean) as HTMLElement[];

    if (elements.length > 0) {
      gsap.set(elements, { clearProps: 'transform,opacity' });
    }
    if (refs.activeIndicator) {
      gsap.set(refs.activeIndicator, { clearProps: 'transform,opacity' });
    }
  }

  /**
   * Beat 1 of dimensional route transition:
   * Retracts logo smoothly toward the left viewport edge, navigation links upward,
   * and menu trigger toward the right viewport edge.
   */
  public animateNavbarOut(
    refs: NavbarDomRefs | null,
    options: { reducedMotion: boolean; isMobile: boolean },
  ): Promise<void> {
    this.killActive();

    if (!refs || options.reducedMotion) {
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      const durationScale = options.isMobile ? 0.78 : 1;
      const tl = gsap.timeline({
        onComplete: () => {
          this.activeTimeline = null;
          resolve();
        },
      });
      this.activeTimeline = tl;

      if (refs.activeIndicator) {
        tl.to(
          refs.activeIndicator,
          {
            scaleX: 0,
            opacity: 0,
            transformOrigin: 'right center',
            duration: 0.15 * durationScale,
            ease: 'power2.in',
          },
          0,
        );
      }

      if (refs.linkInners.length > 0) {
        tl.to(
          refs.linkInners,
          {
            yPercent: -120,
            x: 10,
            opacity: 0,
            duration: 0.2 * durationScale,
            stagger: 0.024,
            ease: 'power3.in',
          },
          0,
        );
      }

      if (refs.menuIconBars.length > 0) {
        tl.to(
          refs.menuIconBars,
          {
            scaleX: 0.1,
            x: 14,
            opacity: 0,
            transformOrigin: 'right center',
            duration: 0.18 * durationScale,
            stagger: 0.02,
            ease: 'power2.in',
          },
          0.02,
        );
      }

      if (refs.menuLabelInner) {
        tl.to(
          refs.menuLabelInner,
          {
            x: 18,
            yPercent: -85,
            opacity: 0,
            duration: 0.19 * durationScale,
            ease: 'power3.in',
          },
          0.02,
        );
      }

      if (refs.logoInner) {
        tl.to(
          refs.logoInner,
          {
            x: -22,
            yPercent: -80,
            opacity: 0,
            duration: 0.23 * durationScale,
            ease: 'power3.in',
          },
          0.02,
        );
      }
    });
  }

  /**
   * Beat 7 of dimensional route transition:
   * Reconstructs the navbar cleanly from the viewport edges into locked registration.
   */
  public animateNavbarIn(
    refs: NavbarDomRefs | null,
    options: { reducedMotion: boolean; isMobile: boolean },
  ): Promise<void> {
    this.killActive();

    if (!refs || options.reducedMotion) {
      this.resetImmediate(refs);
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      const durationScale = options.isMobile ? 0.8 : 1;
      const tl = gsap.timeline({
        onComplete: () => {
          this.activeTimeline = null;
          this.resetImmediate(refs);
          resolve();
        },
      });
      this.activeTimeline = tl;

      if (refs.logoInner) {
        tl.fromTo(
          refs.logoInner,
          { x: -20, yPercent: -65, opacity: 0 },
          {
            x: 0,
            yPercent: 0,
            opacity: 1,
            duration: 0.36 * durationScale,
            ease: 'power3.out',
          },
          0,
        );
      }

      if (refs.linkInners.length > 0) {
        tl.fromTo(
          refs.linkInners,
          { yPercent: 112, x: 8, opacity: 0 },
          {
            yPercent: 0,
            x: 0,
            opacity: 1,
            duration: 0.34 * durationScale,
            stagger: 0.032,
            ease: 'power3.out',
          },
          0.05,
        );
      }

      if (refs.menuLabelInner) {
        tl.fromTo(
          refs.menuLabelInner,
          { x: 16, yPercent: 60, opacity: 0 },
          {
            x: 0,
            yPercent: 0,
            opacity: 1,
            duration: 0.3 * durationScale,
            ease: 'power3.out',
          },
          0.08,
        );
      }

      if (refs.menuIconBars.length > 0) {
        tl.fromTo(
          refs.menuIconBars,
          { scaleX: 0.15, x: 12, opacity: 0, transformOrigin: 'right center' },
          {
            scaleX: 1,
            x: 0,
            opacity: 1,
            duration: 0.28 * durationScale,
            stagger: 0.04,
            ease: 'power3.out',
          },
          0.1,
        );
      }

      if (refs.activeIndicator) {
        tl.fromTo(
          refs.activeIndicator,
          { scaleX: 0, opacity: 0, transformOrigin: 'left center' },
          {
            scaleX: 1,
            opacity: 1,
            duration: 0.28 * durationScale,
            ease: 'power3.out',
          },
          0.18,
        );
      }
    });
  }
}

export const navbarAnimationController = new NavbarAnimationControllerClass();
