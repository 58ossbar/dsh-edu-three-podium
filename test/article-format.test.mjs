import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARTICLE_ANIMS,
  ARTICLE_PRESETS,
  articleAnimCss,
  articlePlainText,
  articleTemplateCss,
  formatArticleHtml,
  getArticlePreset,
  isArticleAnimLoop,
  normalizeArticleAnim,
  normalizeArticlePreset,
} from '../lib/article-format.js';

test('article presets offer multiple readable templates', () => {
  assert.ok(ARTICLE_PRESETS.length >= 5);
  for (const preset of ARTICLE_PRESETS) {
    assert.ok(preset.id && preset.label && preset.description);
    assert.equal(getArticlePreset(preset.id).id, preset.id);
  }
  assert.equal(getArticlePreset('missing').id, ARTICLE_PRESETS[0].id);
});

test('formatArticleHtml adds inline styles, clean tables, callouts and decorated dividers', () => {
  const source = [
    '<p>第一段作为导语，应该变成一张醒目的卡片。</p>',
    '<h1>为什么你的文章总被划走</h1>',
    '<h2>这个工具做了什么</h2>',
    '<p>同样一篇干货，<strong>阅读量</strong>却差很多。</p>',
    '<blockquote><p>排版不是花架子。</p></blockquote>',
    '<h2>怎么用</h2>',
    '<ul><li>第一步</li><li>第二步</li></ul>',
    '<ol><li><p>第一步</p></li><li><p>第二步</p></li></ol>',
    '<hr>',
    '<pre><code>const a = 1;</code></pre>',
    '<table><thead><tr><th>项目</th></tr></thead><tbody><tr><td>说明</td></tr></tbody></table>',
    '<p><a href="https://example.com">链接</a> 与 <img src="https://example.com/a.png" alt="图"></p>',
  ].join('');
  const html = formatArticleHtml(source, 'campus');
  assert.match(html, /^<section style="/);
  assert.match(html, /第一段作为导语/);
  assert.match(html, /border-left:4px solid #2563eb/);
  assert.match(html, /font-size:24px/);
  assert.doesNotMatch(html, />01<\/span>/);
  assert.match(html, />1<\/span>/);
  assert.match(html, />2<\/span>/);
  assert.match(html, /background:#f97316;/);
  assert.match(html, /background:#eab308;/);
  assert.match(html, />•<\/span>/);
  assert.match(html, /background:linear-gradient\(transparent 60%, #dbeafe 60%\)/);
  assert.match(html, /background:#f5f9ff/);
  assert.match(html, /border:1px solid #dbeafe/);
  assert.match(html, /✦/);
  assert.match(html, /width:36px/);
  assert.match(html, /background:#0f172a/);
  assert.match(html, />TEXT<\/span>/);
  assert.match(html, /<th style="background:#f8fafc;color:#0f172a;border:1px solid #e2e8f0;/);
  assert.match(html, /<td style="border:1px solid #e2e8f0;/);
  assert.match(html, /href="https:\/\/example.com"/);
  assert.match(html, /src="https:\/\/example.com\/a.png"/);
  assert.match(html, /alt="图"/);
  assert.doesNotMatch(html, /<hr/);
});

test('formatArticleHtml respects preset-specific decorations and works in every preset', () => {
  const source = '<h1>标题</h1><p>正文 <strong>重点</strong></p><h2>小节</h2><blockquote>引用</blockquote><hr>';
  const vivid = formatArticleHtml(source, 'vivid');
  assert.match(vivid, /◆/);
  assert.match(vivid, />01<\/span>/);
  assert.match(vivid, /border-bottom:2px solid #c4b5fd/);
  assert.match(vivid, /background:#faf5ff/);
  const paper = formatArticleHtml(source, 'paper');
  assert.match(paper, /❖/);
  assert.doesNotMatch(paper, />01<\/span>/);
  assert.match(paper, /border-bottom:1px solid #e7d3ae/);
  for (const preset of ARTICLE_PRESETS) {
    const html = formatArticleHtml(source, preset.id);
    assert.match(html, /^<section style="/);
    assert.match(html, /<h1 style="/);
    assert.match(html, /<h2 style="/);
    assert.match(html, /<blockquote style="/);
  }
});

test('formatArticleHtml renders colored list badges, code labels and callout cards', () => {
  const source = [
    '<ol><li><p>第一步</p></li><li><p>第二步</p></li></ol>',
    '<ul><li><p>要点</p></li></ul>',
    '<pre data-language="javascript"><code>const a = 1;</code></pre>',
    '<blockquote><p>提示内容</p></blockquote>',
  ].join('');
  const campus = formatArticleHtml(source, 'campus');
  assert.match(campus, /padding-left:30px;text-indent:-30px/);
  assert.match(campus, /padding-left:18px;text-indent:-18px/);
  assert.match(campus, />JAVASCRIPT<\/span>/);
  assert.match(campus, /background:#f5f9ff/);

  const tech = formatArticleHtml('<h2>标题</h2>', 'tech');
  assert.match(tech, /background:linear-gradient\(90deg,#ecfeff/);
  assert.match(tech, /border-left:4px solid #0891b2/);

  const paper = formatArticleHtml('<ol><li>一</li><li>二</li></ol>', 'paper');
  assert.match(paper, />1\.<\/span>/);
  assert.match(paper, />2\.<\/span>/);
  assert.match(paper, /color:#b45309;/);
  assert.match(paper, /color:#9a3412;/);

  const task = formatArticleHtml(
    '<ul data-type="taskList"><li data-checked="false"><label><input type="checkbox"><span></span></label><div><p>待办</p></div></li></ul>',
    'campus',
  );
  assert.doesNotMatch(task, />•<\/span>/);
});

test('formatArticleHtml leaves spans intact for user font settings', () => {
  const html = formatArticleHtml('<p><span style="font-size: 18px">自定义字号</span></p>', 'tech');
  assert.match(html, /<span style="font-size: 18px">自定义字号<\/span>/);
});

test('normalizeArticlePreset keeps only known template ids', () => {
  assert.equal(normalizeArticlePreset('campus'), 'campus');
  assert.equal(normalizeArticlePreset('paper'), 'paper');
  assert.equal(normalizeArticlePreset('unknown'), '');
  assert.equal(normalizeArticlePreset(null), '');
});

test('each template carries its own four-colour number palette', () => {
  for (const preset of ARTICLE_PRESETS) {
    assert.equal(preset.badgeColors.length, 4, `${preset.id} should define four badge colours`);
    const html = formatArticleHtml('<ol><li>一</li><li>二</li><li>三</li><li>四</li></ol>', preset.id);
    for (const color of preset.badgeColors) {
      if (preset.orderedStyle === 'plain') {
        assert.ok(html.includes(`color:${color};`), `${preset.id} list number should use ${color}`);
      } else {
        assert.ok(html.includes(`background:${color};`), `${preset.id} list badge should use ${color}`);
      }
    }
  }
});

test('articleTemplateCss exposes live editor styles for every preset', () => {
  const css = articleTemplateCss();
  for (const preset of ARTICLE_PRESETS) {
    assert.ok(css.includes(`.lw-rich-body[data-article-preset="${preset.id}"]`));
    assert.ok(css.includes(preset.accent));
    for (const color of preset.badgeColors) {
      assert.ok(css.includes(color), `${preset.id} CSS should include badge colour ${color}`);
    }
  }
  assert.doesNotMatch(css, /data-badge-theme/);
  assert.match(css, /counter-increment:lw-article-h2/);
  assert.match(css, /h2:nth-of-type\(4n\+1\)::before/);
  assert.match(css, /ol > li:nth-child\(4n\+1\)::before/);
  assert.match(css, /ul > li::before/);
  assert.match(css, /blockquote\s*\{/);
  assert.match(css, /strong, .* b/);
  assert.match(css, /hr::after/);
  assert.match(css, /border-radius:var\(--ap-badge-radius\)/);
  assert.match(css, /min-width:24px/);
  assert.match(css, /--ap-th-bg:/);
  assert.match(css, /\.lw-code-tag/);
  assert.match(css, /ul\[data-type="taskList"\] > li::before/);
});

test('article animations expose script-free CSS keyframes and validate anim ids', () => {
  assert.ok(ARTICLE_ANIMS.length >= 10);
  const groups = new Set(['enter', 'emphasis']);
  const ids = new Set(ARTICLE_ANIMS.map((item) => item.id));
  for (const item of ARTICLE_ANIMS) {
    assert.ok(item.id && item.label && item.description);
    assert.ok(groups.has(item.group), `bad group for ${item.id}`);
    assert.equal(normalizeArticleAnim(item.id), item.id);
  }
  for (const id of ['fly', 'wipe', 'bounce', 'spin', 'throb', 'swing']) {
    assert.ok(ids.has(id), `missing PowerPoint-style effect ${id}`);
  }
  assert.equal(normalizeArticleAnim('unknown'), '');
  assert.equal(normalizeArticleAnim(null), '');
  assert.equal(isArticleAnimLoop('pulse'), true);
  assert.equal(isArticleAnimLoop('throb'), true);
  assert.equal(isArticleAnimLoop('fly'), false);
  assert.equal(isArticleAnimLoop('unknown'), false);

  const css = articleAnimCss();
  for (const item of ARTICLE_ANIMS) {
    assert.ok(css.includes(`@keyframes lw-anim-${item.id}`), `missing keyframes for ${item.id}`);
    assert.ok(css.includes(`[data-anim="${item.id}"]`), `missing selector for ${item.id}`);
  }
  assert.match(css, /\[data-anim-preview=/);
  assert.match(css, /prefers-reduced-motion/);
  assert.doesNotMatch(css, /<script|javascript:/);
  assert.match(css, /\.lw-pv-doc \.lw-rich-body/);
  assert.match(css, /\.lw-pack-content/);
});

test('formatArticleHtml preserves data-anim on blocks so effects travel with exported HTML', () => {
  const html = formatArticleHtml('<p data-anim="fade">淡入段落</p><h2 data-anim="shine">标题</h2>', 'campus');
  assert.match(html, /<p[^>]*data-anim="fade"/);
  assert.match(html, /<h2[^>]*data-anim="shine"/);
});

test('articlePlainText strips markup and keeps readable paragraphs', () => {
  const text = articlePlainText('<h2>小节</h2><p>第一段<br>换行</p><p>第二段 &amp; 说明</p><hr><ul><li>条目</li></ul>');
  assert.equal(text, '小节\n第一段\n换行\n第二段 & 说明\n\n条目');
});
