#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT, 'dist');
const OUT_FILE = path.join(DIST_DIR, '周易六十四卦-手机单页版.html');

function readUtf8(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function escapeInlineScript(jsCode) {
  return jsCode.replace(/<\/script>/gi, '<\\/script>');
}

function buildSingleHtml() {
  let html = readUtf8('index.html');
  const css = readUtf8('css/styles.css');

  const scriptFiles = [
    'data/hexagrams.js',
    'js/iching-engine.js',
    'js/storage.js',
    'js/sound.js',
    'js/app.js'
  ];

  // 1. 移除外部 Google Fonts 与外部 manifest 引用，确保手机离线秒开零外链
  html = html.replace(/^[ \t]*<link[^>]+fonts\.googleapis\.com[^>]*>\r?\n/gm, '');
  html = html.replace(/^[ \t]*<link[^>]+fonts\.gstatic\.com[^>]*>\r?\n/gm, '');
  html = html.replace(/^[ \t]*<link[^>]+rel="manifest"[^>]*>\r?\n/gm, '');

  // 2. 内联全部样式（补充离线移动端中文字体回退栈）
  const offlineCss = css.replace(
    "--font-serif: 'Noto Serif SC', 'Songti SC', 'STSong', 'Source Han Serif SC', Georgia, serif;",
    "--font-serif: 'Songti SC', 'STSong', 'Noto Serif CJK SC', 'Source Han Serif CN', 'SimSun', Georgia, serif;"
  ).replace(
    "--font-sans: 'Noto Sans SC', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif;",
    "--font-sans: 'PingFang SC', 'Hiragino Sans GB', 'HarmonyOS Sans SC', 'MiSans', 'Noto Sans CJK SC', 'Microsoft YaHei', sans-serif;"
  );

  html = html.replace(
    /<link\s+rel="stylesheet"\s+href="css\/styles\.css"\s*>/,
    '<style>\n' + offlineCss + '\n  </style>'
  );

  // 3. 按顺序内联全部脚本
  const inlinedScripts = scriptFiles.map(function (rel) {
    const code = escapeInlineScript(readUtf8(rel));
    return '  <!-- Inlined: ' + rel + ' -->\n  <script>\n' + code + '\n  </script>';
  }).join('\n');

  const scriptBlockRegex = /[ \t]*<!-- 顺序加载[\s\S]*?<script src="js\/app\.js"><\/script>/;
  if (!scriptBlockRegex.test(html)) {
    throw new Error('未在 index.html 中找到预期的脚本引用块');
  }
  html = html.replace(scriptBlockRegex, inlinedScripts);

  // 4. 写入 dist 目录
  fs.mkdirSync(DIST_DIR, { recursive: true });
  fs.writeFileSync(OUT_FILE, html, 'utf8');

  // 5. 自检：零外部资源链接 + 内联脚本语法校验
  const externalTags = [...html.matchAll(/<(?:script|link)\b[^>]+(?:src|href)="([^"]+)"/gi)]
    .map(function (m) { return m[1]; })
    .filter(function (u) { return !u.startsWith('data:'); });
  if (externalTags.length > 0) {
    throw new Error('单页产物仍残留外部引用：' + externalTags.join(', '));
  }

  const inlineScriptBodies = [...html.matchAll(/<script>\r?\n([\s\S]*?)\r?\n[ \t]*<\/script>/g)]
    .map(function (m) { return m[1]; });
  if (inlineScriptBodies.length !== scriptFiles.length) {
    throw new Error('内联脚本数量不匹配：期望 ' + scriptFiles.length + '，实际 ' + inlineScriptBodies.length);
  }
  inlineScriptBodies.forEach(function (body, idx) {
    // 校验每段内联脚本可被 JS 引擎无错解析
    new Function(body);
    if (body.length < 50) {
      throw new Error('第 ' + (idx + 1) + ' 段内联脚本内容异常偏短');
    }
  });

  const sizeKB = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
  console.log('单页离线版生成成功：' + OUT_FILE + ' (' + sizeKB + ' KB)');
  console.log('已验证：0 个外部依赖链接，' + inlineScriptBodies.length + ' 段内联脚本语法全部通过！');
}

buildSingleHtml();
