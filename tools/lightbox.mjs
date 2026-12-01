// Image preview ("lightbox"), shared by every page through the footer.
//
// Which images open in the preview:
//   - any <img data-zoom>, anywhere on the page (opt in);
//   - images inside <main> or .article-body (project pages, blog posts), unless they sit in a
//     card or other link to a page, or carry data-no-zoom / .no-zoom (opt out).
// The preview shows the largest version available: the image the wrapping <a> points to,
// else the widest srcset candidate, else the current source. The figure's caption goes under it.
// Close with ×, a click outside the image, or Escape. Styles: `.lb*` in styles.css.

function client() {
  const IMG = /\.(webp|png|jpe?g|gif|avif|svg)(\?|#|$)/i;
  const SKIP = '.project-card,.post-card,.hl-main,.hl-side,.lead-cta,.topnav,.no-zoom,[data-no-zoom]';

  const largest = (img) => {
    const a = img.closest('a[href]');
    if (a && IMG.test(a.getAttribute('href'))) return a.href;
    const candidates = (img.getAttribute('srcset') || '')
      .split(',')
      .map((c) => c.trim().split(/\s+/))
      .filter((c) => c[0])
      .sort((x, y) => (parseFloat(y[1]) || 0) - (parseFloat(x[1]) || 0));
    return candidates.length ? new URL(candidates[0][0], location.href).href : img.currentSrc || img.src;
  };

  const zoomable = (img) => {
    if (img.hasAttribute('data-zoom')) return true;
    if (!img.closest('main,.article-body') || img.closest(SKIP)) return false;
    const a = img.closest('a[href]');
    return !a || IMG.test(a.getAttribute('href'));
  };

  document.querySelectorAll('img').forEach((img) => {
    if (zoomable(img)) {
      img.classList.add('lb-zoom');
      if (!img.closest('a,button')) img.tabIndex = 0;
    }
  });

  let box = null;
  let opener = null;

  const close = () => {
    if (!box) return;
    box.remove();
    box = null;
    document.documentElement.classList.remove('lb-open');
    if (opener && opener.focus) opener.focus();
  };

  const open = (img) => {
    opener = document.activeElement;
    const caption = img.closest('figure')?.querySelector('figcaption')?.textContent?.trim() || '';
    box = document.createElement('div');
    box.className = 'lb';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', img.alt || caption || 'Image');
    const big = new Image();
    big.src = largest(img);
    big.alt = img.alt || '';
    const x = document.createElement('button');
    x.type = 'button';
    x.className = 'lb-x';
    x.setAttribute('aria-label', document.documentElement.lang === 'vi' ? 'Đóng' : 'Close');
    x.textContent = '×';
    box.append(big, x);
    if (caption) {
      const p = document.createElement('p');
      p.className = 'lb-cap';
      p.textContent = caption;
      box.append(p);
    }
    box.addEventListener('click', (e) => { if (e.target !== big) close(); });
    document.body.append(box);
    document.documentElement.classList.add('lb-open');
    x.focus();
  };

  document.addEventListener('click', (e) => {
    const img = e.target.closest && e.target.closest('img.lb-zoom');
    if (!img) return;
    e.preventDefault();
    open(img);
  });
  document.addEventListener('keydown', (e) => {
    if (box && e.key === 'Escape') return close();
    const img = e.target.closest && e.target.closest('img.lb-zoom');
    if (!box && img && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      open(img);
    }
  });
}

/** The <script> tag to put on a page. */
export const lightbox = () => `<script>(${client.toString()})()</script>`;
