import fs from 'node:fs';

const file = 'src/client.js';
let source = fs.readFileSync(file, 'utf8');
const next = fs.readFileSync('scripts/.dlg.js', 'utf8');

const startMarker = '    /** Backup and restore are different directions: two tabs, not two steps. */';
const endMarker = '    /** Recycle bin: deleted courses wait here for 30 days unless purged. */';
const start = source.indexOf(startMarker);
const end = source.indexOf(endMarker);
if (start < 0 || end < 0 || end <= start) {
  console.error('markers not found', { start, end });
  process.exit(1);
}
source = `${source.slice(0, start)}${next}${source.slice(end)}`;

// pass the course list in
source = source.replace(
  "          ? h(ImportDialog, {\n              busy,",
  "          ? h(ImportDialog, {\n              busy,\n              courses: visibleCourses,",
);

// doBackup now takes an options object
const doStart = source.indexOf('      const doBackup = useCallback(');
const doEnd = source.indexOf('      const doImport = useCallback(');
if (doStart < 0 || doEnd < 0) throw new Error('doBackup block missing');
const replacement = `      const doBackup = useCallback(
        async ({ includeMedia, courseIds }) => {
          setBusy(true);
          try {
            const result = await call('backup', { includeMedia, includeExports: false, withBytes: true, courseIds });
            if (!result.ok) {
              setError(result.message ?? '打包失败');
              return;
            }
            const data = result.data;
            if (data.base64 && data.fileName) {
              const binary = atob(data.base64);
              const buffer = new Uint8Array(binary.length);
              for (let index = 0; index < binary.length; index += 1) buffer[index] = binary.charCodeAt(index);
              const url = URL.createObjectURL(new Blob([buffer], { type: 'application/zip' }));
              const link = document.createElement('a');
              link.href = url;
              link.download = data.fileName;
              document.body.appendChild(link);
              link.click();
              link.remove();
              setTimeout(() => URL.revokeObjectURL(url), 4000);
              setNotice({
                text: \`已打包 \${data.files} 个文件（\${Math.round(data.bytes / 1024)} KB）\${data.fileName}，请在「另存为」里选择保存位置\`,
                path: data.path,
              });
            } else {
              setNotice({
                text: \`已打包 \${data.files} 个文件（\${Math.round(data.bytes / 1024)} KB）：\${data.path}\`,
                path: data.path,
              });
            }
          } finally {
            setBusy(false);
          }
        },
        [call],
      );

`;
source = `${source.slice(0, doStart)}${replacement}${source.slice(doEnd)}`;

// dialog call site passes the new payload shape
source = source.replace(
  "              onBackup: (includeMedia) => void doBackup(includeMedia),",
  "              onBackup: (options) => void doBackup(options),",
);

fs.writeFileSync(file, source, 'utf8');
fs.rmSync('scripts/.dlg.js', { force: true });
console.log('backup dialog rebuilt');
