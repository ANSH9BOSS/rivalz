export function setRouteSeo(opts: {
  title: string;
  description: string;
  canonicalPath?: string;
  structuredData?: Record<string, unknown>;
}): void {
  if (typeof document === 'undefined') return;
  document.title = opts.title;

  const upsertMeta = (
    attrName: 'name' | 'property',
    attrValue: string,
    content: string,
  ) => {
    let el = document.querySelector(`meta[${attrName}="${attrValue}"]`);
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attrName, attrValue);
      document.head.appendChild(el);
    }
    el.setAttribute('content', content);
  };

  const fullUrl = opts.canonicalPath
    ? `${window.location.origin}${opts.canonicalPath}`
    : window.location.href;

  upsertMeta('name', 'description', opts.description);
  upsertMeta('property', 'og:type', 'website');
  upsertMeta('property', 'og:title', opts.title);
  upsertMeta('property', 'og:description', opts.description);
  upsertMeta('property', 'og:url', fullUrl);
  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', opts.title);
  upsertMeta('name', 'twitter:description', opts.description);

  if (opts.canonicalPath) {
    let link = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'canonical';
      document.head.appendChild(link);
    }
    link.href = fullUrl;
  }

  const ldPayload = opts.structuredData ?? {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: opts.title,
    description: opts.description,
    url: fullUrl,
    isPartOf: {
      '@type': 'WebSite',
      name: 'Rivalz SMP',
      url: window.location.origin,
    },
  };

  let ldScript = document.getElementById('rivalz-ldjson') as HTMLScriptElement | null;
  if (!ldScript) {
    ldScript = document.createElement('script');
    ldScript.id = 'rivalz-ldjson';
    ldScript.type = 'application/ld+json';
    document.head.appendChild(ldScript);
  }
  ldScript.textContent = JSON.stringify(ldPayload);
}
