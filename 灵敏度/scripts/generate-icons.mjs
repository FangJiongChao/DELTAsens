#!/usr/bin/env node
/**
 * icons/icon.svg  →  icons/icon-192.png / icon-512.png / icon-maskable-512.png
 *
 * 用法：
 *   npm init -y
 *   npm i -D sharp
 *   node scripts/generate-icons.mjs
 *
 * 可选环境变量：
 *   ICON_BG=#0c1014   自适应图标（maskable）的背景填充色
 */

import { readFile, mkdir, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ICON_DIR = path.join(ROOT, 'icons');
const SRC_SVG = path.join(ICON_DIR, 'icon.svg');

const BG_HEX = process.env.ICON_BG || '#0c1014';

/** hex → { r, g, b, alpha: 1 } */
function hexToRgb(hex) {
  const h = hex.replace('#', '').trim();
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
    alpha: 1
  };
}

async function main() {
  await mkdir(ICON_DIR, { recursive: true });

  const svg = await readFile(SRC_SVG);
  const bg = hexToRgb(BG_HEX);

  /** 普通图标：直接铺满，图形本身已留出安全边距 */
  const plain = async (size) => {
    const out = path.join(ICON_DIR, `icon-${size}.png`);
    await sharp(svg, { density: 384 })
      .resize(size, size, { fit: 'contain', background: bg })
      .flatten({ background: bg })
      .png({ compressionLevel: 9, palette: false })
      .toFile(out);
    return out;
  };

  /**
   * maskable 图标：内容必须落在中心 80% 安全区（圆形遮罩下不被裁切）
   * 512 → 先缩到 404（约 79%），四周各补 54px 背景
   */
  const maskable = async () => {
    const SIZE = 512;
    const INNER = 404;
    const PAD = Math.round((SIZE - INNER) / 2); // 54
    const out = path.join(ICON_DIR, 'icon-maskable-512.png');
    await sharp(svg, { density: 384 })
      .resize(INNER, INNER, { fit: 'contain', background: bg })
      .extend({ top: PAD, bottom: PAD, left: PAD, right: PAD, background: bg })
      .flatten({ background: bg })
      .resize(SIZE, SIZE)
      .png({ compressionLevel: 9, palette: false })
      .toFile(out);
    return out;
  };

  const files = [await plain(192), await plain(512), await maskable()];

  for (const f of files) {
    const s = await stat(f);
    console.log(`✔ ${path.relative(ROOT, f).replace(/\\/g, '/')}  ${(s.size / 1024).toFixed(1)} KB`);
  }
  console.log('\n图标生成完成。请提交 icons/ 目录下的 PNG 后再部署。');
}

main().catch((err) => {
  console.error('✖ 图标生成失败：', err);
  process.exit(1);
});
