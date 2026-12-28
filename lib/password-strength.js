/** Advisory strength meter shared by the browser bundle and the Node service.
 *  Backups stay compatible with older short passwords; this is a hint only.
 */
export function passwordStrength(password) {
  const value = String(password ?? '').normalize('NFKC').trim();
  const length = value.length;
  const hasLetter = /[A-Za-z\u4e00-\u9fa5]/.test(value);
  const hasDigit = /\d/.test(value);
  const hasSymbol = /[^A-Za-z0-9\u4e00-\u9fa5]/.test(value);
  let score = 0;
  if (length >= 8) score += 1;
  if (hasLetter && hasDigit) score += 1;
  if (length >= 12 || (hasSymbol && length >= 8)) score += 1;
  const labels = ['很弱', '偏弱', '中等', '较强'];
  return {
    score,
    ok: length >= 8,
    label: labels[score],
    hint: length < 8 ? '建议至少 8 位，并混合字母、数字或符号' : score < 2 ? '建议再加入数字或符号，降低被猜出的风险' : '强度可以，密码请另行记牢，忘记无法找回',
  };
}
