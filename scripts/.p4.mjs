import fs from 'node:fs';

const file = 'lib/service.js';
let source = fs.readFileSync(file, 'utf8');
const steps = [];

// native save dialog helper, inserted before #exportResult
if (!source.includes('#pickSavePath')) {
  const anchor = '  /** Export one assignment (or a whole assigned copy) as md / html / docx. */';
  if (!source.includes(anchor)) throw new Error('helper anchor missing');
  const helper = [
    '  /** Ask Windows where to put the file. Returns an empty string when cancelled. */',
    '  async #pickSavePath({ fileName, filter }) {',
    "    const parts = [",
    "      'Add-Type -AssemblyName System.Windows.Forms | Out-Null',",
    "      '$d = New-Object System.Windows.Forms.SaveFileDialog',",
    "      '$d.Title = \"导出到\"',",
    "      `$d.FileName = ${JSON.stringify(fileName)}`,", 
    "      `$d.Filter = ${JSON.stringify(filter)}`,",
    "      '$d.OverwritePrompt = $true',",
    "      'if ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Out.Write($d.FileName) }',",
    "    ];",
    "    const script = parts.join('; ');",
    "    const { stdout } = await execFileAsync(",
    "      'powershell.exe',",
    "      ['-NoProfile', '-STA', '-NonInteractive', '-Command', script],",
    "      { windowsHide: true, timeout: 300000, maxBuffer: 1024 * 1024, encoding: 'utf8' },",
    "    );",
    "    return String(stdout ?? '').trim();",
    "  }",
    '',
    '',
  ].join('\n');
  source = source.replace(anchor, helper + anchor);
  steps.push('helper');
}

// pick branch inside #exportResult
if (!source.includes('#exportResult(target, format, withBytes, pick = false) {')) {
  const signature = '  async #exportResult(target, format, withBytes) {';
  if (!source.includes(signature)) throw new Error('signature missing');
  const branch = [
    '    if (pick) {',
    '      const filters = {',
    "        docx: 'Word 文档 (*.docx)|*.docx',",
    "        md: 'Markdown (*.md)|*.md',",
    "        html: '网页 (*.html)|*.html',",
    '      };',
    '      const chosen = await this.#pickSavePath({',
    '        fileName: path.basename(target),',
    "        filter: filters[format] ?? '所有文件 (*.*)|*.*',",
    '      });',
    '      const staging = path.dirname(target);',
    '      if (!chosen) {',
    '        await fs.rm(staging, { recursive: true, force: true }).catch(() => {});',
    '        return ok({ cancelled: true });',
    '      }',
    '      await fs.mkdir(path.dirname(chosen), { recursive: true });',
    '      try {',
    '        await fs.rename(target, chosen);',
    '      } catch {',
    '        await fs.copyFile(target, chosen);',
    '      }',
    '      const info = await fs.stat(chosen);',
    '      await fs.rm(staging, { recursive: true, force: true }).catch(() => {});',
    '      return ok({ path: chosen, format, bytes: info.size });',
    '    }',
    '',
  ].join('\n');
  source = source.replace(signature, '  async #exportResult(target, format, withBytes, pick = false) {' + '\n' + branch.replace(/\n$/, ''));
  steps.push('pick branch');
}

if (!steps.length) throw new Error('nothing applied');
fs.writeFileSync(file, source, 'utf8');
console.log('applied:', steps.join(', '));
