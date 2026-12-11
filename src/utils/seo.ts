export function setRouteSeo(opts: {
  title: string;
  description: string;
  canonicalPath?: string;
}): void {
  if (typeof document === 'undefined') return;
  document.title = opts.title;

  const updateMeta = (selector: string, attr: string, content: string) => {
    const el = document.querySelector(selector);
    if (el) el.setAttribute(attr, content);
  };

  updateMeta('meta[name="description"]', 'content', opts.description);
  updateMeta('meta[property="og:title"]', 'content', opts.title);
  updateMeta('meta[property="og:description"]', 'content', opts.description);

  if (opts.canonicalPath) {
    let link = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'canonical';
      document.head.appendChild(link);
    }
    link.href = `${window.location.origin}${opts.canonicalPath}`;
  }
}
