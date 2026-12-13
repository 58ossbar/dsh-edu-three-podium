import fs from 'node:fs';

const file = 'lib/service.js';
let source = fs.readFileSync(file, 'utf8');
const before = source;
const steps = [];

// 1) native save dialog helper
if (!source.includes('#pickSavePath')) {
  const anchor = '  async #exportResult(target, format, withBytes) {';
  if (!source.includes(anchor)) throw new Error('exportResult anchor missing');
  source = source.replace(
    anchor,
    `  /** Ask Windows where to put the file. Returns '' when the teacher cancels. */
  async #pickSavePath({ fileName, filter }) {
    const script = [
      'Add-Type -AssemblyName System.Windows.Forms | Out-Null',
      '$d = New-Object System.Windows.Forms.SaveFileDialog',
      '$d.Title = "导出到"',
      '$d.FileName = ' + JSON.stringify(fileName),
      '$d.Filter = ' + JSON.stringify(filter),
      '$d.OverwritePrompt = $true',
      'if ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Out.Write($d.FileName) }',
    ].join('; ');
    const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-STA', '-NonInteractive', '-Command', script], {
      windowsHide: true,
      timeout: 300000,
      maxBuffer: 1024 * 1024,
      encoding: 'utf8',
    });
    return String(stdout ?? '').trim();
  }

  async #exportResult(target, format, withBytes) {`,
  );
  steps.push('helper');
}

// 2) signature
if (!source.includes('withBytes = false, pick = false } = {}')) {
  source = source.replace(
    "  async exportHomework({ courseId, libraryId, homeworkId, mode = 'student', format = 'docx', targetDir, withBytes = false } = {}) {",
    "  async exportHomework({ courseId, libraryId, homeworkId, mode = 'student', format = 'docx', targetDir, withBytes = false, pick = false } = {}) {",
  );
  steps.push('signature');
}

// 3) staging
if (source.includes("const staging = withBytes ? await fs.mkdtemp")) {
  source = source.replace(
    "const staging = withBytes ? await fs.mkdtemp(path.join(os.tmpdir(), 'lw-export-')) : null;",
    "const staging = withBytes || pick ? await fs.mkdtemp(path.join(os.tmpdir(), 'lw-export-')) : null;",
  );
  steps.push('staging');
}

// 4) pick branch inside #exportResult
if (!source.includes('async #exportResult(target, format, withBytes, pick = false) {')) {
  const anchor = `  async #exportResult(target, format, withBytes) {
    const stat = await fs.stat(target);`;
  if (!source.includes(anchor)) throw new Error('exportResult body anchor missing');
  source = source.replace(
    anchor,
    `  async #exportResult(target, format, withBytes, pick = false) {
    if (pick) {
      const filters = {
        docx: 'Word 文档 (*.docx)|*.docx',
        md: 'Markdown (*.md)|*.md',
        html: '网页 (*.html)|*.html',
      };
      const chosen = await this.#pickSavePath({
        fileName: path.basename(target),
        filter: filters[format] ?? '所有文件 (*.*)|*.*',
      });
      const staging = path.dirname(target);
      if (!chosen) {
        await fs.rm(staging, { recursive: true, force: true }).catch(() => {});
        return ok({ cancelled: true });
      }
      await fs.mkdir(path.dirname(chosen), { recursive: true });
      try {
        await fs.rename(target, chosen);
      } catch {
        await fs.copyFile(target, chosen);
      }
      const info = await fs.stat(chosen);
      await fs.rm(staging, { recursive: true, force: true }).catch(() => {});
      return ok({ path: chosen, format, bytes: info.size });
    }
    const stat = await fs.stat(target);`,
  );
  steps.push('pick branch');
}

// 5) pass pick at every call site
const beforeCalls = source;
source = source.split('return this.#exportResult(target, format, withBytes);').join('return this.#exportResult(target, format, withBytes, pick);');
if (source !== beforeCalls) steps.push('call sites');

if (source === before) throw new Error('nothing changed');
fs.writeFileSync(file, source, 'utf8');
console.log('applied:', steps.join(', '));
