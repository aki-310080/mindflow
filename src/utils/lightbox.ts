// ノード内の画像をクリック／タップしたときに、画面いっぱい近くで拡大表示するポップアップ
// 閉じ方: 背景クリック・× ボタン・Esc キー

let overlay: HTMLDivElement | null = null;
let overlayImg: HTMLImageElement | null = null;

function ensureOverlay(): HTMLDivElement {
  if (overlay) return overlay;
  overlay = document.createElement('div');
  overlay.id = 'image-lightbox';
  overlay.className = 'image-lightbox';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', '画像の拡大表示');

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'image-lightbox-close';
  closeBtn.setAttribute('aria-label', '閉じる');
  closeBtn.textContent = '✕';

  overlayImg = document.createElement('img');
  overlayImg.className = 'image-lightbox-img';
  overlayImg.alt = '拡大画像';

  overlay.append(overlayImg, closeBtn);

  // 背景 or × で閉じる（画像そのもののクリックでは閉じない）
  overlay.addEventListener('click', (e) => {
    if (e.target !== overlayImg) closeImageLightbox();
  });
  // 下のキャンバスへポインター操作を伝えない（誤ってパン・選択が起きないように）
  overlay.addEventListener('pointerdown', (e) => e.stopPropagation());

  document.body.appendChild(overlay);
  return overlay;
}

// 小さい画像も画面いっぱい近くまで拡大する（縦横比は保つ）
function fitToViewport() {
  if (!overlayImg || !overlayImg.naturalWidth) return;
  const margin = 48;
  const vw = window.innerWidth - margin;
  const vh = window.innerHeight - margin;
  const scale = Math.min(vw / overlayImg.naturalWidth, vh / overlayImg.naturalHeight);
  overlayImg.style.width = `${Math.round(overlayImg.naturalWidth * scale)}px`;
  overlayImg.style.height = `${Math.round(overlayImg.naturalHeight * scale)}px`;
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    closeImageLightbox();
  }
}

export function openImageLightbox(src: string) {
  const el = ensureOverlay();
  overlayImg!.style.width = '';
  overlayImg!.style.height = '';
  overlayImg!.onload = fitToViewport;
  overlayImg!.src = src;
  if (overlayImg!.complete) fitToViewport();
  el.classList.add('open');
  window.addEventListener('resize', fitToViewport);
  // capture で先に受け取り、mind-elixir 側のキー操作（Esc 等）に流さない
  window.addEventListener('keydown', onKeydown, true);
}

export function closeImageLightbox() {
  if (!overlay || !overlay.classList.contains('open')) return;
  overlay.classList.remove('open');
  window.removeEventListener('keydown', onKeydown, true);
  window.removeEventListener('resize', fitToViewport);
}

export function isImageLightboxOpen() {
  return !!overlay && overlay.classList.contains('open');
}

/** 点 (x, y) が要素の表示範囲に入っているか */
function hitImage(img: HTMLImageElement | null, x: number, y: number): HTMLImageElement | null {
  if (!img) return null;
  const r = img.getBoundingClientRect();
  return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom ? img : null;
}

/**
 * root 配下の画像をクリック／タップで拡大表示にする。
 * findImage は「押された要素」から対象の img を探す（mind-elixir のノード画像は pointer-events: none で
 * イベントがノード側に届くため、ノード内の img を座標で判定する）。
 * ドラッグ（パン・ノード移動）と区別するため、押してから離すまでの移動が小さいときだけ開く。
 */
export function enableImageLightbox(
  root: HTMLElement,
  findImage: (target: HTMLElement) => HTMLImageElement | null
) {
  const MOVE_TOLERANCE = 6; // px
  let down: { x: number; y: number; img: HTMLImageElement } | null = null;
  const pick = (e: MouseEvent) => hitImage(findImage(e.target as HTMLElement), e.clientX, e.clientY);

  root.addEventListener(
    'pointerdown',
    (e) => {
      const img = e.isPrimary && (e.pointerType !== 'mouse' || e.button === 0) ? pick(e) : null;
      down = img ? { x: e.clientX, y: e.clientY, img } : null;
    },
    true
  );

  root.addEventListener(
    'click',
    (e) => {
      const start = down;
      down = null;
      if (!start || pick(e) !== start.img) return;
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > MOVE_TOLERANCE) return;
      if (e.shiftKey || e.ctrlKey || e.metaKey) return; // 修飾キー付きは既存の操作（複数選択など）に任せる
      e.preventDefault();
      e.stopPropagation();
      openImageLightbox(start.img.currentSrc || start.img.src);
    },
    true
  );
}
