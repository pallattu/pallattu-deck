/**
 * Moves the shared copyable install command row out of the site header and into
 * the first visible card of the active body view.
 */
export function detachInstallPill(wrapEl: HTMLElement | null): void {
  if (wrapEl?.parentElement) {
    wrapEl.remove();
  }
}

function appendAfterHeroCtas(hostEl: HTMLElement, wrapEl: HTMLElement): void {
  const ctasEl = hostEl.querySelector<HTMLElement>('.hero-ctas');
  if (ctasEl?.parentElement) {
    ctasEl.insertAdjacentElement('afterend', wrapEl);
    return;
  }
  hostEl.appendChild(wrapEl);
}

export function placeInstallPillInBody(wrapEl: HTMLElement | null, product: string): void {
  if (!wrapEl || typeof document === 'undefined') return;
  const { body } = document;

  if (body.classList.contains('docs-mode')) {
    const docsTarget =
      document.querySelector<HTMLElement>('#docs-content-root .docs-header') ??
      document.getElementById('docs-content-root');
    if (docsTarget) {
      wrapEl.dataset.installSlot = 'docs';
      docsTarget.appendChild(wrapEl);
    }
    return;
  }

  if (body.classList.contains('example-focus-mode')) {
    const exampleTarget =
      document.querySelector<HTMLElement>('.demo-card.focused-example > .demo-card-header') ??
      document.querySelector<HTMLElement>('.demo-card.focused-example');
    if (exampleTarget) {
      wrapEl.dataset.installSlot = 'example';
      exampleTarget.appendChild(wrapEl);
    }
    return;
  }

  if (body.classList.contains('studio-subpage-mode')) {
    const subpageTarget = document.getElementById('studio-page-header');
    if (subpageTarget) {
      wrapEl.dataset.installSlot = 'subpage';
      subpageTarget.appendChild(wrapEl);
    }
    return;
  }

  wrapEl.dataset.installSlot = 'hero';
  if (product === 'studio') {
    const studioCard =
      document.querySelector<HTMLElement>(
        '.hero-product-panel[data-hero-product="studio"] .sh-hero-card'
      ) ?? document.querySelector<HTMLElement>('main .hero');
    if (studioCard) appendAfterHeroCtas(studioCard, wrapEl);
    return;
  }

  const productCopy =
    document.querySelector<HTMLElement>(
      `.hero-product-panel[data-hero-product="${product}"] .hero-copy`
    ) ??
    document.querySelector<HTMLElement>('.hero .hero-copy') ??
    document.querySelector<HTMLElement>('main .hero');
  if (productCopy) appendAfterHeroCtas(productCopy, wrapEl);
}
