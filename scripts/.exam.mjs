import fs from 'node:fs';

const file = 'src/client.js';
let source = fs.readFileSync(file, 'utf8');
const snippet = fs.readFileSync('scripts/.exam.js', 'utf8');

const marker = '    /** Recycle bin: deleted courses wait here for 30 days unless purged. */';
if (!source.includes(marker)) throw new Error('marker missing');
source = source.replace(marker, snippet + marker);

// state
source = source.replace(
  "      const [homeworkMode, setHomeworkMode] = useState(false);",
  "      const [homeworkMode, setHomeworkMode] = useState(false);\n      const [examMode, setExamMode] = useState(false);",
);

// portal visibility
source = source.replace(
  "      const showPortal = Boolean(course && !node && !artifact && !assetsMode && !homeworkMode);",
  "      const showPortal = Boolean(course && !node && !artifact && !assetsMode && !homeworkMode && !examMode);",
);
source = source.replace(
  "                { className: 'lw-col', style: showPortal || node || assetsMode || homeworkMode || (artifact && !node) ? { display: 'none' } : undefined },",
  "                { className: 'lw-col', style: showPortal || node || assetsMode || homeworkMode || examMode || (artifact && !node) ? { display: 'none' } : undefined },",
);
source = source.replace(
  "                { className: 'lw-col lw-col-editor', style: showPortal || assetsMode || homeworkMode || !(node || artifact) ? { display: 'none' } : undefined },",
  "                { className: 'lw-col lw-col-editor', style: showPortal || assetsMode || homeworkMode || examMode || !(node || artifact) ? { display: 'none' } : undefined },",
);

// segment button after 作业库
source = source.replace(
  `                  '作业库',
                ),
              )
            : null,`,
  `                  '作业库',
                ),
                h(
                  'button',
                  {
                    className: \`lw-seg-item \${examMode ? 'lw-seg-on' : ''}\`,
                    title: '考试题库：预留位置，尚未实现',
                    onClick: () => {
                      setAssetsMode(false);
                      setHomeworkMode(false);
                      setNodeId(null);
                      setArtifactId(null);
                      setExamMode(!examMode);
                    },
                  },
                  '考试题库',
                ),
              )
            : null,`,
);

// other segments clear exam mode
source = source.replace(
  "                    onClick: () => {\n                      setHomeworkMode(false);\n                      setAssetsMode(!assetsMode);",
  "                    onClick: () => {\n                      setHomeworkMode(false);\n                      setExamMode(false);\n                      setAssetsMode(!assetsMode);",
);
source = source.replace(
  "                    onClick: () => {\n                      setAssetsMode(false);\n                      setNodeId(null);\n                      setArtifactId(null);\n                      setHomeworkMode(!homeworkMode);",
  "                    onClick: () => {\n                      setAssetsMode(false);\n                      setExamMode(false);\n                      setNodeId(null);\n                      setArtifactId(null);\n                      setHomeworkMode(!homeworkMode);",
);

// render the reserved panel
source = source.replace(
  "              assetsMode && course",
  "              examMode && course ? h(ExamPanel, { course }) : null,\n              assetsMode && course",
);

fs.writeFileSync(file, source, 'utf8');
fs.rmSync('scripts/.exam.js', { force: true });
console.log('exam placeholder wired');
