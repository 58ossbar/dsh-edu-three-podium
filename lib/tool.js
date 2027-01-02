import { runLessonAction } from './actions.js';

export const LESSON_TOOL_NAME = 'lesson_workbench';

export const LESSON_TOOL_DESCRIPTION = [
  '备课工作台：读写课程、章节/项目骨架与产出物（教学实施方案、任务书、教案、案例）。',
  '用法：先用 action=list 取课程列表，action=get 取某门课的完整数据（含 pack 与 revision）。',
  '任何写入都必须带 baseRevision —— 用你刚 get 到的 course.revision，写入成功后它会 +1。',
  '写入被 revision-conflict 拒绝时，说明有人在别处改过：重新 get 拿到最新数据再改，不要盲目重试。',
  'action 取值：paths|list|get|create|update|delete|packs|pack|progress|packsave|mediaimport|docimport|export|',
  'reveal|assets|library|libraryfolderadd|libraryfolderrename|libraryfoldericon|libraryfolderdelete|libraryfoldermove|libraryrename|librarymove|librarycopy|assetdelete|assetsaveas|pdfsave|templates|templateimport|templatefolderadd|templatefolderrename|templatefolderdelete|templatefoldermove|templaterename|templatemove|templatedelete|templateuse|artifactfile|homeworkexport|chaoxingexport|exam|trash|restore|purge|outlineimport|outlinedraft|',
  'versions|versionsave|versionrestore|versiondelete|backup|backupdir|backupcourse|restorebackup|security|securitylog|repair|',
  'gradebookimport|gradebooklist|gradebookrecalc|gradebookdelete|gradebookreport|gradebookconclusion|templateexport|reporttemplates，',
  'node（op:add = 新增节点，在 parentId 下新增下一级子节点（最多三档编号：1 → 1.1 → 1.1.1）；op:append = 追加节点，用 nodeId 指定同级节点，紧挨着它后面追加一个平级节点；op:update 改名/改内容；op:hours 传 nodeId,hours 设置学时，章这类汇总节点会把学时按比例分到子节点，使子节点合计等于章学时；op:remove；op:move 用 direction:"up"|"down" 与相邻同级交换并重排；编号只按当前位置显示，不写进名称）、artifact（op:upsert|delete）、',
  'classes（各班授课进度，独立于骨架：op:add 传 name 添加班级，可选 nodeId 同时标为当前讲到这里；op:rename 传 classId,name；op:remove 传 classId；op:progress 传 nodeId 与 classIds[]，把所列班级标为讲到该节点；原在该节点但未列入的班级会清除进度，其他班不动。进度按稳定节点 ID 保存）、',
  'assignment（op:upsert|delete，作业库题目）、homework（op:assign|update|delete，把作业布置到课时）、patch、status。',
  'artifactfile 给课程文档位关联文件：{ courseId, kind, path, baseRevision }，path 必须是本课 media 目录里的文件；path: null 取消关联（没有 artifact 记录时会自动建一条）。',
  'assetsaveas 把资料库里的文件另存一份到本机指定目录：{ path, targetDir }；省略 targetDir 时在 Windows 上弹出另存为窗口，源路径必须在本机 media 目录内；assetread 读取资料库里的 .md/.txt 文本供打印预览：{ path }，上限 5 MB；pdfsave 把打印预览 HTML 直接渲染成带指定文件名的 PDF：{ html, fileName }，返回 base64/fileName 供下载。',
  'library 取 { courseId } 的资料库（文件夹+文件，file 含 label/folderId）；mediaimport { courseId, fileName, base64, folderId? } 上传课程资料（folderId 指定资料库目录，省略则进「全部」）；libraryfolderadd { courseId, name } 新建分类；libraryfolderrename/folderdelete { courseId, folderId, name } 改分类名/删除分类（分类里的文件不删，回到「全部」）；libraryfoldericon { courseId, folderId, icon } 改分类图标（folder/book/file/image/video/audio/code/data/calendar/task/star/heart/tag/grid）；libraryfoldermove { courseId, folderId, direction:"up"|"down" } 调整分类顺序。libraryrename { path, name } 改显示名（不改名磁盘文件，避免破坏课程里的引用）；librarymove { paths, folderId } 与 librarycopy { paths, folderId } 批量整理，folderId 为空表示「全部」。',
  '模板库是全局的（跨课程共用，只放本校的 Word 模板）：templates 取 { folders, files }；templateimport { fileName, base64, folderId? } 上传模板（folderId 指定分类，省略则进「全部」）；templatefolderadd/rename/delete/move { folderId?, name?, direction? } 管理分类；templaterename { path, name }、templatemove { paths, folderId }、templatedelete { path } 整理模板；templateuse { path, courseId } 把模板复制进某课 media 目录以便据此新建文档。',
  'outlineimport 接受 { courseId, text }（粘贴的教材目录）或 { courseId, outline: [{title, children}] }（已解析好的树），',
  'replace 为 true 时覆盖现有骨架。节/任务/单元是教学单元，学时是它的属性；其下还可有第三档子节点（知识点/子任务/实训任务），最多三档编号。',
  'backup 打包整个数据目录（includeMedia 控制是否带附件，可选 password 加密成 .dshbak/AES-256-GCM，空白密码视为无密码不加密，无密码不能解压查看），backupdir 管理本地备份目录（op:get|set|list|open|quick，可指向云盘客户端同步文件夹，只写加密文件不联网不存账号，op:quick 需 password 并自动只清理本插件生成的最多 keep 份旧备份），restorebackup 接受 { archivePath, mode, password }，加密备份必须给正确 password 否则回 password-required/password-wrong，旧明文 zip 照常可读，',
  'mode 为 copy（新建课程）/ replace（按课程名覆盖同名课并先存快照，即使备份 id 不同）/ assets（只合并附件）。',
  'backupcourse 导出一门课的加密 course-package/v1 标准包（.dshbak，内部 manifest.json + course.json + attachments/ + changelog.md + changes.json）：必须给 password，否则回 password-required；用密码以 AES-256-GCM 封装，恢复/导入时必须给同一 password（错密码回 password-wrong）；每次导出 version +1，并与上次导出 diff（changelog 累积，返回 version 与 changes: from/to/added/updated/removed）；withBytes 为 true 时带 base64/fileName 供另存为下载；studentEdition 为 true 时导出「学生版」：写 course.json 前递归剥离 assignmentLibrary 每题的 answer/answers/points/explain/knowledge，manifest 标 audience:student、course.json 标 studentEdition:true，文件名带「学生版」，并使用独立的 package-state（教师版版本链不受影响）；学生版导入/采用后课程带 studentEdition:true，界面隐藏教师版切换与导出教师版入口；不含班级进度、作业布置与考试安排；restorebackup 也能读。 importedlist / importedget / importedimport / importeddelete / importedassets / importedadopt 管理「共享课程」里的课程包：importedimport 接受 { archivePath } 或 { fileName, archiveBase64, password? }（password 仅加密包需要，明文 .zip 留空直接导入），按 magic 识别加密的 .dshbak 并用 password 解密，加密包无/错密码回 password-required/password-wrong，明文包照常导入；附件一并复制并改写路径，作为参考包保存到 imported/，不进入 index.json，工作台内不直接编辑；v1 包按 manifest 的 files 逐个校验 sha256/bytes，损坏回 package-corrupt；返回额外带 packages: [{name,version,added,updated,removed}]；importedlist 的项带 version 与 changes；importedassets 列出随包附件；importedadopt 接受 { importedId, name? }，把课程包复制成我自己的课（题库与试卷原样保留，对方的布置与考试记录清空，课程里记 origin，采用后即可自由编辑），返回新的 courseId；同一课程包同一学期重复采用是幂等的，会返回已采用的 courseId 并带 alreadyAdopted:true，不会生成重复课程。',
  'security 只读查询本机安全设置（op:get，返回掩码后的模型地址与开关状态），securitylog 只读查看最近 100 条敏感操作审计（op:list）；Agent 不能修改安全设置或清空安全日志。',
  'versions 列出快照，versionsave 存一份，versionrestore 恢复（会先给当前状态留快照），versiondelete 删除。',
  'repair 重新核对课时与学时（去重、重编号、补齐），幂等，可用于修复历史数据。安全边界：courseId 与 pack.id 只接受单段路径标识（拒绝斜杠与 ..），导入/恢复课程包时清洗节点正文 HTML（去脚本/事件/危险链接）并校验 manifest.course.id，学时上限 2000，zip 解包限条目 5000 与解压总量 512MB。',
  'export 接受 { courseId, scope: "node"|"course", nodeId?, format: "docx"|"md"|"html" }，',
  '把教材正文导出到数据目录的 exports/ 下（单章或整本）。',
  'homeworkexport 接受 { courseId, libraryId, homeworkId?, mode: "student"|"teacher", format: "docx"|"md"|"html" }，',
  '学生版不含答案与评分点；截止时间按课程的 startDate + 周次 + 星期 + 附加天数计算。',
  'chaoxingexport 把作业／试卷／题库导出为超星学习通「智能导入」格式：接受 { courseId, libraryId?, scope: "assignment"|"bank"|"homework"|"exam", format: "docx"|"txt"|"text", withBytes?, pick? }；',
  '文本按 docs/chaoxing/recommendedFormat.docx 生成题号、【题型】、选项、答案、难易程度、答案解析、知识点、分值与 {{}} 复合题，docx/txt 可在超星「智能导入」直接上传，text 返回纯文本供粘贴；单次上限 1000 题，超出会返回 warnings。',
  'gradebookconclusion 按已导入成绩生成《课程综合测试试卷分析报告》模板的 5 项结论（difficulty/coverage/quantity/mastery/measures），mode=ai 调用 DSH 已配置模型并在失败时回退本地成绩结论，mode=local 仅本地生成；',
  'gradebookimport 导入成绩表 .xls/.xlsx/.csv（base64）并统计班级分数段、平均分、及格率、优秀率与逐题难度/区分度，自动识别列或传 mapping 覆盖；gradebooklist 列出成绩表与统计；gradebookrecalc 可修正列映射与满分重算；gradebookdelete 删除成绩表；gradebookreport 按一次考核汇总所选班级的多条成绩生成三份学校材料：kind=exam-analysis（课程考核试卷分析表）、kind=comprehensive-test（课程综合测试试卷分析报告）或 kind=teaching-summary（课程教学总结），可用 examTitle / gradeBookIds 指定考核和班级，remarks.summarySections 可覆盖教学总结三段正文，templateId 可选已保存的学校报告模板；format=html 或 docx。reporttemplates 只读列出学校报告模板配置与字段字典；Agent 不能修改或导出报告模板。',
].join(' ');

/**
 * The agent-facing tool. It is a plain object definition: this bundle cannot
 * import `@deepseek-ai/dsh-tools`, so it satisfies the registry contract
 * (`output.schema` + `output.render`) by hand.
 */
export function createLessonTool({ service }) {
  return {
    name: LESSON_TOOL_NAME,
    description: LESSON_TOOL_DESCRIPTION,
    parameters: {
      action: {
        type: 'string',
        required: true,
        description: '要执行的动作，见工具描述中的 action 列表。',
      },
      payload: {
        type: 'object',
        additionalProperties: true,
        description: '动作参数，例如 {"courseId":"c-1","baseRevision":3}。',
      },
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
    },
    execute: async (args) => runLessonAction(service, args?.action, args?.payload ?? {}, { allowSecurityWrite: false }),
  };
}
