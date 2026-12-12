/**
 * Prints a copy of an element of the page in a hidden frame, with the styles of the page,
 * on A4 landscape. The frame waits for its images, then opens the print dialog of the
 * browser, and is removed after the print. Same flow as the print of the member card.
 */
export function printElement(elementId: string): void {
  const content = document.getElementById(elementId)?.cloneNode(true);
  if (!content) return;

  const iframe = document.createElement('iframe');
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const iframeWin = iframe.contentWindow;
  const iframeDoc = iframeWin?.document;
  if (!iframeDoc) {
    iframe.remove();
    return;
  }

  const styles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
    .map(node =>
      node.tagName === 'LINK'
        ? `<link rel="stylesheet" href="${(node as HTMLLinkElement).href}">`
        : node.outerHTML,
    )
    .join('\n');
  const base = document.createElement('base');
  base.href = document.baseURI;

  iframeDoc.open();
  iframeDoc.write(`
    <!DOCTYPE html>
    <html>
      <head>
        ${base.outerHTML}
        <title>Print</title>
        ${styles}
        <style>
          @page { size: A4 landscape; }
        </style>
      </head>
      <body>
        ${(content as HTMLElement).outerHTML}
      </body>
    </html>
  `);
  iframeDoc.close();

  const images = Array.from(iframeDoc.images);
  const imagesLoaded = Promise.all(
    images.map(
      img =>
        new Promise<void>(resolve => {
          if (img.complete) return resolve();
          img.onload = () => resolve();
          img.onerror = () => resolve();
        }),
    ),
  );

  void imagesLoaded.then(() => {
    const cleanup = () => {
      clearTimeout(cleanupTimer);
      iframeWin?.removeEventListener('afterprint', cleanup);
      iframe.remove();
    };
    iframeWin?.addEventListener('afterprint', cleanup, { once: true });
    const cleanupTimer = setTimeout(cleanup, 120_000);
    iframeWin?.focus();
    iframeWin?.print();
  });
}
