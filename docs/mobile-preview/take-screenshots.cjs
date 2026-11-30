const { chromium, devices } = require('playwright');
const OUT = '/home/user/mindflow/docs/mobile-preview';
const SP = process.argv[2];
(async () => {
  const browser = await chromium.launch();
  const log = (...a) => console.log(...a);

  // ---------- スマホ（iPhone 14 縦） ----------
  const ctx = await browser.newContext({ ...devices['iPhone 14'] });
  const page = await ctx.newPage();
  page.on('pageerror', e => log('PAGEERROR', e.message));
  await page.goto('http://localhost:4301/');
  await page.waitForSelector('me-tpc, .me-tpc');
  await page.waitForTimeout(600);
  log('touchUI', await page.evaluate(() => matchMedia('(hover: none) and (pointer: coarse)').matches));
  log('viewport meta', await page.evaluate(() => document.querySelector('meta[name=viewport]').content));
  await page.screenshot({ path: `${OUT}/01_スマホ_最初の画面.png` });

  await page.tap('#btn-toggle-sidebar');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/02_スマホ_サイドバーを開いたところ.png` });
  await page.tap('#mobile-backdrop', { position: { x: 370, y: 400 } });
  await page.waitForTimeout(400);
  log('sidebar closed after backdrop tap', !(await page.evaluate(() => document.body.classList.contains('mobile-sidebar-open'))));

  // 指1本のドラッグで地図が動くか（CDP でタッチ操作を送る）
  const cdp = await ctx.newCDPSession(page);
  const tf = () => page.evaluate(() => document.querySelector('.map-canvas').style.transform);
  const t0 = await tf();
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p[0], y: p[1], id: i })) });
  await touch('touchStart', [[60, 600]]);
  for (let i = 1; i <= 8; i++) { await touch('touchMove', [[60 + i * 10, 600 - i * 5]]); await page.waitForTimeout(16); }
  await touch('touchEnd', []);
  const t1 = await tf();
  log('pan: before', t0, 'after', t1, 'moved', t0 !== t1);

  // 2本指ピンチで拡大
  const s0 = await page.evaluate(() => window.__mf_scale = document.querySelector('.map-canvas').style.transform);
  await touch('touchStart', [[150, 500], [240, 500]]);
  for (let i = 1; i <= 8; i++) { await touch('touchMove', [[150 - i * 8, 500], [240 + i * 8, 500]]); await page.waitForTimeout(16); }
  await touch('touchEnd', []);
  const s1 = await tf();
  log('pinch: before', s0, 'after', s1);

  // 全体を表示
  await page.tap('#mb-fit');
  await page.waitForTimeout(300);
  log('after fit', await tf());

  // ノードをタップして選択
  const node = page.locator('.me-main > .me-wrapper > .me-parent > .me-tpc').first();
  await node.tap();
  await page.waitForTimeout(300);
  log('selected count', await page.evaluate(() => document.querySelectorAll('.me-tpc.selected').length));
  log('buttons disabled', await page.evaluate(() => [...document.querySelectorAll('.mb-btn')].map(b => b.id + ':' + b.disabled).join(' ')));
  await page.screenshot({ path: `${OUT}/03_スマホ_ノードを選んだところ.png` });

  // 子を追加 → 編集欄に入力 → 確定
  await page.tap('#mb-add-child');
  await page.waitForTimeout(300);
  const box = await page.evaluate(() => { const b = document.getElementById('input-box'); return b ? { focused: document.activeElement === b, fs: getComputedStyle(b).fontSize } : null; });
  log('input-box after add child', JSON.stringify(box));
  await page.screenshot({ path: `${OUT}/04_スマホ_子を追加して文字を入力中.png` });
  await page.keyboard.type('スマホで追加');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  await page.tap('#mb-add-sibling');
  await page.waitForTimeout(200);
  await page.keyboard.type('兄弟ノード');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/05_スマホ_ノードを足したあと.png` });
  log('topics', await page.evaluate(() => [...document.querySelectorAll('.me-tpc')].map(t => t.textContent).join(' | ')));

  // ダブルタップで編集
  const added = page.locator('.me-tpc', { hasText: 'スマホで追加' }).first();
  await added.tap(); await page.waitForTimeout(80); await added.tap();
  await page.waitForTimeout(300);
  log('double-tap edit opened', await page.evaluate(() => !!document.getElementById('input-box')));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  // 削除と元に戻す
  const n0 = await page.evaluate(() => document.querySelectorAll('.me-tpc').length);
  await page.locator('.me-tpc', { hasText: '兄弟ノード' }).first().tap();
  await page.tap('#mb-delete'); await page.waitForTimeout(300);
  const n1 = await page.evaluate(() => document.querySelectorAll('.me-tpc').length);
  await page.tap('#mb-undo'); await page.waitForTimeout(300);
  const n2 = await page.evaluate(() => document.querySelectorAll('.me-tpc').length);
  log('delete/undo node counts', n0, n1, n2);

  // サイズ確認（44px 以上か・横スクロールがないか）
  log('toolbar btn sizes', await page.evaluate(() => [...document.querySelectorAll('.mb-btn')].map(b => { const r = b.getBoundingClientRect(); return Math.round(r.width) + 'x' + Math.round(r.height); }).join(' ')));
  log('page horizontal overflow', await page.evaluate(() => document.documentElement.scrollWidth > innerWidth));

  // 表示形式ポップオーバー
  await page.tap('#btn-layout-picker'); await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/06_スマホ_表示形式の切り替え.png` });
  await page.tap('.layout-card[data-mode="list"]'); await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/07_スマホ_リスト表示.png` });
  await page.tap('#btn-layout-picker'); await page.waitForTimeout(200);
  await page.tap('.layout-card[data-mode="mindmap"]'); await page.waitForTimeout(500);
  await ctx.close();

  // ---------- スマホ（横向き） ----------
  const ctxL = await browser.newContext({ ...devices['iPhone 14 landscape'] });
  const pl = await ctxL.newPage();
  await pl.goto('http://localhost:4301/');
  await pl.waitForSelector('.me-tpc'); await pl.waitForTimeout(600);
  await pl.locator('.me-root .me-tpc, .me-tpc').first().tap(); await pl.waitForTimeout(200);
  await pl.screenshot({ path: `${OUT}/08_スマホ_横向き.png` });
  log('landscape overflow', await pl.evaluate(() => document.documentElement.scrollWidth > innerWidth));
  await ctxL.close();

  // ---------- PC（1440x900）: 変更前と変更後 ----------
  for (const [port, name] of [[4301, `${OUT}/09_PC_最初の画面.png`], [4302, `${SP}/pc_before.png`]]) {
    const c = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const p = await c.newPage();
    await p.goto(`http://localhost:${port}/`);
    await p.waitForSelector('.me-tpc'); await p.waitForTimeout(800);
    log('PC touchUI', port, await p.evaluate(() => matchMedia('(hover: none) and (pointer: coarse)').matches),
      'toolbar display', await p.evaluate(() => { const t = document.getElementById('mobile-toolbar'); return t ? getComputedStyle(t).display : 'none(absent)'; }));
    await p.screenshot({ path: name });
    // PC のキー操作: Tab で子ノード作成
    await p.locator('.me-root .me-tpc').click();
    await p.keyboard.press('Tab'); await p.waitForTimeout(200);
    await p.keyboard.type('PC追加'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
    log('PC Tab add', port, await p.evaluate(() => [...document.querySelectorAll('.me-tpc')].some(t => t.textContent === 'PC追加')));
    // ☰ でサイドバーが横に閉じる（従来動作）
    await p.click('#btn-toggle-sidebar'); await p.waitForTimeout(400);
    log('PC sidebar collapsed', port, await p.evaluate(() => document.getElementById('sidebar').classList.contains('collapsed')));
    await c.close();
  }
  await browser.close();
})();
