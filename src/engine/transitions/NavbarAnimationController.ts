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
            duration: 0.16 * durationScale,
            ease: 'power2.in',
          },
          0,
        );
      }

      if (refs.linkInners.length > 0) {
        tl.to(
          refs.linkInners,
          {
            yPercent: -115,
            opacity: 0,
            duration: 0.21 * durationScale,
            stagger: 0.025,
            ease: 'power3.in',
          },
          0,
        );
      }

      if (refs.menuIconBars.length > 0) {
        tl.to(
          refs.menuIconBars,
          {
            scaleX: 0.15,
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
            yPercent: -115,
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
            yPercent: -110,
            opacity: 0,
            duration: 0.24 * durationScale,
            ease: 'power3.in',
          },
          0.03,
        );
      }
    });
  }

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
          { yPercent: -108, opacity: 0 },
          {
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
          { yPercent: 112, opacity: 0 },
          {
            yPercent: 0,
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
          { yPercent: 112, opacity: 0 },
          {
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
          { scaleX: 0.2, opacity: 0, transformOrigin: 'left center' },
          {
            scaleX: 1,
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
