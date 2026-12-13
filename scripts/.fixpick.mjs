import fs from 'node:fs';

const file = 'lib/service.js';
let source = fs.readFileSync(file, 'utf8');
const steps = [];

// 1) track paths we produced ourselves, so reveal may open them
if (!source.includes('const exportedPaths = new Set()')) {
  const anchor = 'export class';
  const at = source.indexOf(anchor);
  if (at < 0) throw new Error('class anchor missing');
  const lineEnd = source.indexOf('\n', at);
  source = source.slice(0, lineEnd + 1) + '\n/** Files this session exported; reveal may open them outside the data root. */\nconst exportedPaths = new Set();\n' + source.slice(lineEnd + 1);
  steps.push('allowlist');
}

// 2) reveal accepts those paths
source = source.replace(
  `      if (resolved !== root && !resolved.startsWith(root + path.sep)) {
        return fail('outside-data-root', '只能打开课程数据目录里的文件');
      }`,
  `      const insideRoot = resolved === root || resolved.startsWith(root + path.sep);
      if (!insideRoot && !exportedPaths.has(resolved)) {
        return fail('outside-data-root', '只能打开课程数据目录里的文件，或本次刚导出的文件');
      }`,
);
steps.push('reveal');

// 3) PowerShell must receive UTF-16LE: the command line eats Chinese otherwise
const pickStart = source.indexOf('  async #pickSavePath({ fileName, filter }) {');
if (pickStart < 0) throw new Error('pickSavePath missing');
const pickEnd = source.indexOf('\n  }\n', pickStart);
const nextPick = `  async #pickSavePath({ fileName, filter }) {
    const script = [
      'Add-Type -AssemblyName System.Windows.Forms | Out-Null',
      '$d = New-Object System.Windows.Forms.SaveFileDialog',
      '$d.Title = "导出到"',
      '$d.FileName = ' + JSON.stringify(fileName),
      '$d.Filter = ' + JSON.stringify(filter),
      '$d.OverwritePrompt = $true',
      'if ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Out.Write($d.FileName) }',
    ].join('; ');

    // -EncodedCommand keeps Chinese file names intact (the plain command line
    // round-trips through the ANSI code page and mangles them).
    const encoded = Buffer.from(script, 'utf16le').toString('base64');
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-STA', '-NonInteractive', '-EncodedCommand', encoded],
      { windowsHide: true, timeout: 300000, maxBuffer: 1024 * 1024, encoding: 'utf8' },
    );
    return String(stdout ?? '').trim();
  }`;
source = source.slice(0, pickStart) + nextPick + source.slice(pickEnd + 4);
steps.push('encoded-command');

// 4) remember every exported file
source = source.split('      const info = await fs.stat(chosen);').join(
  '      exportedPaths.add(path.resolve(chosen));\n      const info = await fs.stat(chosen);',
);
source = source.replace(
  "    if (!withBytes) return ok({ path: target, format, bytes: stat.size });",
  "    if (!withBytes) {\n      exportedPaths.add(path.resolve(target));\n      return ok({ path: target, format, bytes: stat.size });\n    }",
);
steps.push('remember');

fs.writeFileSync(file, source, 'utf8');
console.log('applied:', steps.join(', '));
