/** Convert the editor's HTML into Markdown, for the "export chapter" path. */

function decode(text) {
  return String(text ?? '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function inline(html) {
  let text = String(html ?? '');
  text = text.replace(/<strong[^>]*>([\s\S]*?)<\/strong>/gi, (_, t) => `**${inline(t)}**`);
  text = text.replace(/<b[^>]*>([\s\S]*?)<\/b>/gi, (_, t) => `**${inline(t)}**`);
  text = text.replace(/<em[^>]*>([\s\S]*?)<\/em>/gi, (_, t) => `*${inline(t)}*`);
  text = text.replace(/<i[^>]*>([\s\S]*?)<\/i>/gi, (_, t) => `*${inline(t)}*`);
  text = text.replace(/<u[^>]*>([\s\S]*?)<\/u>/gi, (_, t) => `<u>${inline(t)}</u>`);
  text = text.replace(/<s[^>]*>([\s\S]*?)<\/s>/gi, (_, t) => `~~${inline(t)}~~`);
  text = text.replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, (_, t) => `\`${inline(t)}\``);
  text = text.replace(/<mark[^>]*>([\s\S]*?)<\/mark>/gi, (_, t) => `==${inline(t)}==`);
  text = text.replace(/<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_, href, t) => `[${inline(t)}](${href})`);
  text = text.replace(/<img[^>]*alt="([^"]*)"[^>]*src="([^"]*)"[^>]*>/gi, (_, alt, src) => `![${alt}](${src})`);
  text = text.replace(/<img[^>]*src="([^"]*)"[^>]*alt="([^"]*)"[^>]*>/gi, (_, src, alt) => `![${alt}](${src})`);
  text = text.replace(/<br\s*\/?>/gi, '\n');
  text = text.replace(/<[^>]+>/g, '');
  return decode(text).replace(/\s+\n/g, '\n').trim();
}

function tableToMarkdown(table) {
  const rows = [];
  const rowRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  let row;
  while ((row = rowRe.exec(table)) !== null) {
    const cells = [];
    const cellRe = /<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi;
    let cell;
    while ((cell = cellRe.exec(row[1])) !== null) {
      cells.push(inline(cell[1]).replace(/\|/g, '\\|').replace(/\n/g, ' '));
    }
    if (cells.length > 0) rows.push(cells);
  }
  if (rows.length === 0) return '';
  const width = Math.max(...rows.map((cells) => cells.length));
  const pad = (cells) => [...cells, ...Array(width - cells.length).fill('')];
  const head = `| ${pad(rows[0]).join(' | ')} |`;
  const divider = `| ${Array(width).fill('---').join(' | ')} |`;
  const body = rows.slice(1).map((cells) => `| ${pad(cells).join(' | ')} |`);
  return `\n${[head, divider, ...body].join('\n')}\n`;
}

export function htmlToMarkdown(html) {
  let text = String(html ?? '');
  text = text.replace(/<table[\s\S]*?<\/table>/gi, (table) => tableToMarkdown(table));
  text = text.replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, level, body) => `\n${'#'.repeat(Number(level))} ${inline(body)}\n`);
  text = text.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, body) => `\n> ${inline(body).replace(/\n/g, '\n> ')}\n`);
  text = text.replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, (_, body) => `\n\`\`\`\n${decode(body).replace(/<[^>]+>/g, '').trim()}\n\`\`\`\n`);
  text = text.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_, body) => `- ${inline(body)}\n`);
  text = text.replace(/<\/?(ul|ol)[^>]*>/gi, '\n');
  text = text.replace(/<hr\s*\/?>/gi, '\n---\n');
  text = text.replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, (_, body) => `\n${inline(body)}\n`);
  text = text.replace(/<[^>]+>/g, '');
  return decode(text)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
