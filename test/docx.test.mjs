import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlToDocx, officeToHtml } from '../lib/docx.js';
import { mathmlToOmml } from '../lib/omml.js';
import { parseXml, findByTag, findAllByTag, childrenOf, localName } from '../lib/xml.js';
import { renderMathInHtml } from '../lib/math.js';
import { zipEntries, unzipEntries } from '../lib/archive.js';

test('xml: parses MathML with namespaces, entities and self-closing tags', () => {
  const doc = parseXml('<math xmlns="http://www.w3.org/1998/Math/MathML"><mrow><mi>a</mi><mo>&lt;</mo><mfrac><mn>1</mn><mn>2</mn></mfrac><mspace/></mrow></math>');
  const mrow = findByTag(doc, 'mrow');
  assert.ok(mrow);
  assert.equal(childrenOf(mrow, 'mi').length, 1);
  assert.equal(childrenOf(mrow, 'mfrac').length, 1);
  assert.equal(findAllByTag(doc, 'mn').length, 2);
});

test('omml: converts MathML constructs into native OMML', () => {
  const mathml = '<math><mrow><mfrac><mn>1</mn><mn>2</mn></mfrac><msqrt><mi>x</mi></msqrt><msup><mi>v</mi><mn>2</mn></msup></mrow></math>';
  const omml = mathmlToOmml(mathml);
  assert.ok(omml.startsWith('<m:oMath '));
  assert.ok(omml.includes('<m:f>'), 'fraction');
  assert.ok(omml.includes('<m:rad>'), 'sqrt');
  assert.ok(omml.includes('<m:sSup>'), 'superscript');
  assert.ok(omml.includes('xml:space="preserve"'));
  assert.equal(mathmlToOmml('<math><mrow></mrow></math>'), '', 'empty math degrades to nothing');
  assert.equal(mathmlToOmml('not xml'), '');
});

test('omml: scripts carry base and exponent content instead of empty shells', () => {
  const mathml = '<math><mrow><msup><mi>x</mi><mn>2</mn></msup><msubsup><mi>v</mi><mn>0</mn><mn>2</mn></msubsup></mrow></math>';
  const omml = mathmlToOmml(mathml);
  assert.ok(!/<m:s(?:Sup|Sub|SubSup)><\/m:s/.test(omml), 'no empty script shells');
  assert.ok(omml.includes('<m:e><m:r><m:t xml:space="preserve">x</m:t></m:r></m:e>'), 'superscript base present');
  assert.ok(omml.includes('<m:sup><m:r><m:t xml:space="preserve">2</m:t></m:r></m:sup>'), 'superscript exponent present');
  assert.ok(omml.includes('<m:sub><m:r><m:t xml:space="preserve">0</m:t></m:r></m:sub>'), 'subscript present');
});

test('omml: nary operators carry their integrand after the limits', () => {
  const mathml = '<math><mrow><msubsup><mo>∫</mo><mn>0</mn><mn>1</mn></msubsup><msup><mi>x</mi><mn>2</mn></msup><mtext> </mtext><mi>d</mi><mi>x</mi><mo>=</mo></mrow></math>';
  const omml = mathmlToOmml(mathml);
  assert.ok(!/<m:e><\/m:e>/.test(omml), 'no empty nary operand');
  assert.ok(omml.includes('<m:chr m:val="∫"/>'), 'integral sign');
  const operand = omml.match(/<m:nary>[\s\S]*?<m:e>([\s\S]*?)<\/m:e><\/m:nary>/);
  assert.ok(operand, 'nary has an operand element');
  assert.ok(operand[1].includes('>x</m:t>') && operand[1].includes('>d</m:t>'), 'integrand x^2 dx is inside m:e');
  assert.ok(omml.endsWith('<m:r><m:rPr><m:sty m:val="p"/></m:rPr><m:t xml:space="preserve">=</m:t></m:r></m:oMath>'), 'relation stays outside nary');
});

test('docx: htmlToDocx produces a valid zip with OMML equations, styles and tables', async () => {
  const html = [
    '<h2>牛顿第二定律</h2>',
    '<p>由 ' + renderMathInHtml('$F=ma$ 与 $$E_k=\\frac{1}{2}mv^2$$', 'docx') + ' 推导。</p>',
    '<ul><li><p>要点一</p></li></ul>',
    '<blockquote><p>引用内容</p></blockquote>',
    '<table><tbody><tr><td>甲</td><td>乙</td></tr><tr><td>1</td><td>2</td></tr></tbody></table>',
    '<p><strong>加粗</strong> <em>斜体</em> <u>下划线</u></p>',
  ].join('\n');
  const buffer = await htmlToDocx(html, '物理课程');
  assert.ok(Buffer.isBuffer(buffer) && buffer.length > 500);

  const files = unzipEntries(buffer);
  assert.ok(files.has('[Content_Types].xml'));
  assert.ok(files.has('_rels/.rels'));
  assert.ok(files.has('word/document.xml'));
  assert.ok(files.has('word/styles.xml'));
  assert.ok(files.has('word/numbering.xml'));

  const doc = parseXml(files.get('word/document.xml').toString('utf8'));
  const omath = findAllByTag(doc, 'oMath');
  assert.ok(omath.length >= 2, 'native editable equations present');
  assert.ok(files.get('word/document.xml').toString('utf8').includes('<m:f>'), 'fraction equation in OMML');
  assert.ok(files.get('word/document.xml').toString('utf8').includes('牛顿第二定律'));
  assert.ok(files.get('word/document.xml').toString('utf8').includes('<w:tbl>'), 'table present');
  assert.ok(files.get('word/document.xml').toString('utf8').includes('<w:b/>'), 'bold present');
});

test('docx: examLine adds a binding/seal header and page-number footer', async () => {
  const plain = await htmlToDocx('<p>题目</p>', '普通文档');
  const plainFiles = unzipEntries(plain);
  assert.ok(!plainFiles.has('word/header1.xml'), 'plain export has no exam header');

  const exam = await htmlToDocx('<p>1. 题目</p>', '试卷', { examLine: true });
  const files = unzipEntries(exam);
  const header = files.get('word/header1.xml').toString('utf8');
  const footer = files.get('word/footer1.xml').toString('utf8');
  const document = files.get('word/document.xml').toString('utf8');
  const rels = files.get('word/_rels/document.xml.rels').toString('utf8');
  const types = files.get('[Content_Types].xml').toString('utf8');
  assert.ok(header.includes('dashstyle="dash"'), 'dashed binding line');
  assert.ok(header.includes('from="0,0" to="0,790pt"'), 'full-height vertical rule');
  assert.ok(!/<w:drawing|<v:shape|<v:textbox/.test(header), 'no floating text box');
  assert.ok(!header.includes('学校：') && !header.includes('密封线内'), 'no seal text or duplicate student fields');
  assert.ok(footer.includes('PAGE') && footer.includes('NUMPAGES'), 'page number fields');
  assert.ok(document.includes('w:headerReference') && document.includes('w:footerReference'), 'sectPr references header/footer');
  assert.ok(document.includes('w:left="2268"'), 'left margin reserves binding area');
  assert.ok(rels.includes('rIdHeader1') && rels.includes('rIdFooter1'), 'rels registered');
  assert.ok(types.includes('/word/header1.xml') && types.includes('/word/footer1.xml'), 'content types registered');
  assert.ok(parseXml(header) && parseXml(footer), 'header/footer are well-formed XML');
  assert.ok(officeToHtml(exam, 'docx').includes('1. 题目'), 'exam docx still round-trips cleanly');
});

test('docx: omitTitleParagraph and reportStyles avoid duplicate titles and fit school tables', async () => {
  const html = '<h1>课程教学总结</h1><table><tbody><tr><th>班级</th><th>人数</th></tr><tr><td>计科2601</td><td>40</td></tr></tbody></table>';
  const plain = await htmlToDocx(html, '课程教学总结');
  const plainDoc = unzipEntries(plain).get('word/document.xml').toString('utf8');
  assert.equal((plainDoc.match(/<w:t xml:space="preserve">课程教学总结<\/w:t>/g) ?? []).length, 2, 'default keeps legacy Title + h1 behaviour');

  const report = await htmlToDocx(html, '课程教学总结', { omitTitleParagraph: true, reportStyles: true });
  const files = unzipEntries(report);
  const doc = files.get('word/document.xml').toString('utf8');
  const styles = files.get('word/styles.xml').toString('utf8');
  assert.equal((doc.match(/<w:t xml:space="preserve">课程教学总结<\/w:t>/g) ?? []).length, 1, 'only the HTML <h1> title remains');
  assert.ok(files.get('docProps/core.xml').toString('utf8').includes('<dc:title>课程教学总结</dc:title>'), 'document metadata title is kept');
  assert.ok(
    styles.includes('w:fill="EAF1F8"') && styles.includes('w:color="9DBBD9"') && styles.includes('w:val="1E3A5F"'),
    'light-blue school-form styles applied'
  );
  assert.ok(doc.includes('<w:tblW w:w="9026" w:type="dxa"/>') && !doc.includes('w:gridCol w:w="4320"'), 'tables fit A4 text width');
  assert.ok(doc.includes('<w:pStyle w:val="Heading1"/>'), 'the remaining title uses Heading1');
  assert.ok(officeToHtml(report, 'docx').includes('<h1>课程教学总结</h1>'), 'round-trip keeps one heading');
});

test('docx: officeToHtml parses a generated .docx back into HTML', async () => {
  const html = '<h2>第一章</h2><p>正文内容</p><table><tbody><tr><td>A</td><td>B</td></tr></tbody></table>';
  const buffer = await htmlToDocx(html, '测试');
  const parsed = officeToHtml(buffer, 'docx');
  assert.ok(parsed.includes('<h2>第一章</h2>'));
  assert.ok(parsed.includes('<p>正文内容</p>'));
  assert.ok(parsed.includes('<table><tbody><tr><td>A</td><td>B</td></tr></tbody></table>'));
});

test('docx: officeToHtml parses a minimal .pptx into slide headings and paragraphs', () => {
  const pres = '<?xml version="1.0" encoding="UTF-8"?><p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><p:sldIdLst><p:sldId r:id="rId1"/></p:sldIdLst></p:presentation>';
  const rels = '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="x" Target="slides/slide1.xml"/></Relationships>';
  const slide = '<?xml version="1.0" encoding="UTF-8"?><p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>课题标题</a:t></a:r></a:p></p:txBody></p:sp><p:sp><p:txBody><a:p><a:r><a:t>第一行</a:t></a:r></a:p><a:p><a:r><a:t>第二行</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>';
  const buffer = zipEntries([
    { name: 'ppt/presentation.xml', data: pres },
    { name: 'ppt/_rels/presentation.xml.rels', data: rels },
    { name: 'ppt/slides/slide1.xml', data: slide },
  ]);
  const parsed = officeToHtml(buffer, 'pptx');
  assert.ok(parsed.includes('<h2>课题标题</h2>'));
  assert.ok(parsed.includes('<p>第一行</p>'));
  assert.ok(parsed.includes('<p>第二行</p>'));
});
