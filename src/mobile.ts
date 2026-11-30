// ==========================================
// スマホ（タッチ端末）専用の画面まわり
// PC（マウス・トラックパッド）では何もしない。
// 判定は CSS と同じメディアクエリ「(hover: none) and (pointer: coarse)」。
// 地図の指ドラッグ移動・2本指ピンチ・ダブルタップ編集は mind-elixir 本体が
// Pointer Events で対応済みなので、ここでは触らない。
// ==========================================

export const TOUCH_UI_QUERY = '(hover: none) and (pointer: coarse)';

export function isTouchUI(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(TOUCH_UI_QUERY).matches;
}

export function openMobileSidebar() {
  document.body.classList.add('mobile-sidebar-open');
}

export function closeMobileSidebar() {
  document.body.classList.remove('mobile-sidebar-open');
}

export function toggleMobileSidebar() {
  if (document.body.classList.contains('mobile-sidebar-open')) {
    closeMobileSidebar();
  } else {
    openMobileSidebar();
  }
}

/** ページ読み込み直後に一度だけ呼ぶ（mind の生成前でもよい） */
export function setupMobileShell() {
  const backdrop = document.getElementById('mobile-backdrop');
  backdrop?.addEventListener('click', closeMobileSidebar);

  // マップを選んだら（削除ボタン以外）サイドバーを自動で閉じる
  document.getElementById('map-list')?.addEventListener('click', (e) => {
    if (!isTouchUI()) return;
    const target = e.target as HTMLElement;
    if (target.closest('.btn-delete')) return;
    if (target.closest('.map-card')) closeMobileSidebar();
  });
  document.getElementById('btn-new-map')?.addEventListener('click', () => {
    if (isTouchUI()) closeMobileSidebar();
  });

  // 画面がPC幅⇔スマホ幅に変わったとき（回転など）に開きっぱなしを残さない
  window.matchMedia?.(TOUCH_UI_QUERY).addEventListener?.('change', (ev) => {
    if (!ev.matches) closeMobileSidebar();
  });

  // iOS で入力欄を触ったときに画面が勝手に拡大されるのを防ぐ（タッチ端末のときだけ）
  if (isTouchUI()) {
    const meta = document.querySelector('meta[name="viewport"]');
    if (meta && !/maximum-scale/.test(meta.getAttribute('content') || '')) {
      meta.setAttribute('content', `${meta.getAttribute('content')}, maximum-scale=1`);
    }
  }
}

/** mind-elixir の初期化後に一度だけ呼ぶ */
export function setupMobileToolbar(mind: any) {
  const bar = document.getElementById('mobile-toolbar');
  if (!bar || !mind) return;

  const btn = (id: string) => document.getElementById(id) as HTMLButtonElement;
  const btnChild = btn('mb-add-child');
  const btnSibling = btn('mb-add-sibling');
  const btnEdit = btn('mb-edit');
  const btnDelete = btn('mb-delete');
  const btnUndo = btn('mb-undo');
  const btnFit = btn('mb-fit');

  const selected = (): any[] => (Array.isArray(mind.currentNodes) ? mind.currentNodes : mind.currentNode ? [mind.currentNode] : []);
  const current = () => selected()[0] || null;

  const refreshState = () => {
    const node = current();
    const has = !!node;
    const isRoot = has && !node.nodeObj?.parent;
    btnChild.disabled = !has;
    btnSibling.disabled = !has;
    btnEdit.disabled = !has;
    btnDelete.disabled = !has || isRoot;
    bar.classList.toggle('has-selection', has);
  };

  // 編集欄が出たらキーボードを出すために明示的にフォーカスする（iOS 対策）
  // 文字が小さいと iOS が画面を拡大するので 16px 以上にそろえる
  const focusInputBox = () => {
    const box = document.getElementById('input-box') as HTMLElement | null;
    if (!box || !isTouchUI()) return;
    const size = parseFloat(box.style.fontSize || '0');
    if (!size || size < 16) box.style.fontSize = '16px';
    box.focus({ preventScroll: true });
    const range = document.createRange();
    range.selectNodeContents(box);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
  };

  mind.bus.addListener('operation', (op: any) => {
    if (op?.name === 'beginEdit') focusInputBox();
    refreshState();
  });
  mind.bus.addListener('selectNodes', refreshState);
  mind.bus.addListener('unselectNodes', refreshState);
  mind.container?.addEventListener('pointerup', () => setTimeout(refreshState, 0));

  // ボタンを押したとき、ノードの選択が外れないよう pointerdown の既定動作を止める
  bar.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('button')) e.preventDefault();
  });

  btnChild.addEventListener('click', () => {
    const node = current();
    if (node) mind.addChild(node);
  });
  btnSibling.addEventListener('click', () => {
    const node = current();
    if (!node) return;
    if (!node.nodeObj?.parent) {
      mind.addChild(node); // 中心ノードには兄弟がないので子を追加
    } else {
      mind.insertSibling('after', node);
    }
  });
  btnEdit.addEventListener('click', () => {
    const node = current();
    if (!node) return;
    mind.beginEdit(node);
    focusInputBox();
  });
  btnDelete.addEventListener('click', () => {
    const nodes = selected().filter((n) => n?.nodeObj?.parent);
    if (nodes.length === 0) return;
    mind.removeNodes(nodes);
    refreshState();
  });
  btnUndo.addEventListener('click', () => {
    if (typeof mind.undo === 'function') mind.undo();
    refreshState();
  });
  btnFit.addEventListener('click', () => {
    if (typeof mind.scaleFit === 'function') mind.scaleFit();
  });

  refreshState();
}

/**
 * スマホで地図を開いたときの最初の見え方。
 * ノードが並んでいる範囲を測り、画面に収まる大きさに縮めて真ん中に置く。
 * ただし文字が読めなくならないよう 60% より小さくはしない。
 */
export function applyMobileInitialView(mind: any) {
  if (!mind || !isTouchUI() || typeof mind.scale !== 'function') return;
  requestAnimationFrame(() => {
    const container: HTMLElement = mind.container;
    const tpcs = container?.querySelectorAll('.me-tpc');
    if (!container || !tpcs || tpcs.length === 0) return;

    const contentBox = () => {
      let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
      tpcs.forEach((el) => {
        const rc = (el as HTMLElement).getBoundingClientRect();
        l = Math.min(l, rc.left); t = Math.min(t, rc.top);
        r = Math.max(r, rc.right); b = Math.max(b, rc.bottom);
      });
      return { l, t, r, b, cx: (l + r) / 2, cy: (t + b) / 2 };
    };

    const cr = container.getBoundingClientRect();
    const box = contentBox();
    const cur = mind.scaleVal || 1;
    const w = (box.r - box.l) / cur;
    const h = (box.b - box.t) / cur;
    const fit = Math.min((cr.width * 0.92) / w, (cr.height * 0.92) / h);
    const target = Math.min(1, Math.max(0.6, fit));
    if (Math.abs(target - cur) > 0.001) mind.scale(target, { x: box.cx, y: box.cy });

    // ノードの範囲の中心を画面の中心へ（はみ出す場合は左端を見せる）
    const after = contentBox();
    let dx = cr.left + cr.width / 2 - after.cx;
    const dy = cr.top + cr.height / 2 - after.cy;
    if (after.r - after.l > cr.width) dx = cr.left + 16 - after.l;
    if (typeof mind.move === 'function') mind.move(dx, dy);
  });
}
