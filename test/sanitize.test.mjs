import test from 'node:test';
import assert from 'node:assert/strict';
import { isSafeId, safeId, sanitizeRichHtml } from '../lib/sanitize.js';

test('isSafeId accepts single path segments and rejects traversal', () => {
  assert.equal(isSafeId('crs-abc123'), true);
  assert.equal(isSafeId('课程-2026'), true);
  assert.equal(isSafeId('a.b_c'), true);
  for (const bad of ['', '.', '..', '../evil', 'a/b', 'a\\b', 'C:evil', 'a:b', 'a\x00b', ' x', 'x ', null, 42]) {
    assert.equal(isSafeId(bad), false, `should reject ${String(bad)}`);
  }
  assert.equal(safeId('../evil', 'fallback'), 'fallback');
  assert.equal(safeId('ok-id', 'fallback'), 'ok-id');
});

test('sanitizeRichHtml removes script/iframe/svg and event handlers', () => {
  const dirty = [
    '<p>正常正文</p>',
    '<script>alert(1)</script>',
    '<img src=x onerror="alert(1)">',
    '<svg/onload=alert(1)>',
    '<iframe srcdoc="<script>alert(1)</script>"></iframe>',
    '<a href="javascript:alert(1)">点我</a>',
    '<a href="&#106;avascript:alert(1)">编码</a>',
    '<p style="background:url(javascript:alert(1))">样式</p>',
    '<p onmouseover=alert(1) onclick="x()">事件</p>',
  ].join('');
  const clean = sanitizeRichHtml(dirty);
  assert.match(clean, /<p>正常正文<\/p>/);
  assert.doesNotMatch(clean, /<script|<iframe|<svg|onerror|onload|onmouseover|onclick|javascript:/i);
  assert.doesNotMatch(clean, /alert\(/);
});

test('sanitizeRichHtml keeps Tiptap prose, attributes and safe URLs', () => {
  const html = '<p data-anim="fly" style="color:#333;text-align:center">段落 <strong>加粗</strong></p>'
    + '<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><label><input type="checkbox" checked="true">完成</label></li></ul>'
    + '<img src="m1-abc.png" alt="配图">'
    + '<a href="https://example.com" target="_blank" rel="noopener">外链</a>'
    + '<pre data-language="js"><code>const x = 1;</code></pre>'
    + '<section style="margin:24px 0"><span style="display:inline-block">装饰</span></section>';
  const clean = sanitizeRichHtml(html);
  assert.equal(clean, html);
});

test('sanitizeRichHtml strips comment payloads and dangerous styles', () => {
  const clean = sanitizeRichHtml('<!--[if IE]><script>x()</script><![endif]--><p style="behavior:url(x);color:red">文本</p>');
  assert.equal(clean, '<p>文本</p>');
});
