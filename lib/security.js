export { passwordStrength } from './password-strength.js';

export const SECURITY_CONFIG_NAME = 'security-config.json';
export const SECURITY_LOG_NAME = 'security-log.json';
export const SECURITY_LOG_MAX = 100;

export const DEFAULT_SECURITY_CONFIG = {
  aiNetwork: true,
  httpsOnly: true,
  omitTeacher: false,
  privacyPreview: false,
  maskDisplay: false,
  maskExport: false,
  maskAi: false,
  encryptGradeRows: false,
  statsOnly: false,
};

const bool = (value, fallback) => (value === undefined ? fallback : Boolean(value));
const clean = (value, max = 120) => String(value ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max);

export function sanitizeSecurityConfig(raw = {}) {
  return {
    aiNetwork: bool(raw?.aiNetwork, DEFAULT_SECURITY_CONFIG.aiNetwork),
    httpsOnly: bool(raw?.httpsOnly, DEFAULT_SECURITY_CONFIG.httpsOnly),
    omitTeacher: bool(raw?.omitTeacher, DEFAULT_SECURITY_CONFIG.omitTeacher),
    privacyPreview: bool(raw?.privacyPreview, DEFAULT_SECURITY_CONFIG.privacyPreview),
    maskDisplay: bool(raw?.maskDisplay, DEFAULT_SECURITY_CONFIG.maskDisplay),
    maskExport: bool(raw?.maskExport, DEFAULT_SECURITY_CONFIG.maskExport),
    maskAi: bool(raw?.maskAi, DEFAULT_SECURITY_CONFIG.maskAi),
    encryptGradeRows: bool(raw?.encryptGradeRows, DEFAULT_SECURITY_CONFIG.encryptGradeRows),
    statsOnly: bool(raw?.statsOnly, DEFAULT_SECURITY_CONFIG.statsOnly),
  };
}

export function publicSecurityConfig(config = {}) {
  return sanitizeSecurityConfig(config);
}

/** Only HTTPS (or a local loopback endpoint) may receive grade statistics. */
export function isAllowedModelUrl(baseUrl, httpsOnly = true) {
  try {
    const url = new URL(String(baseUrl ?? '').trim());
    const local = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(url.hostname);
    if (url.protocol === 'https:' || local) return { ok: true };
    if (!httpsOnly) return { ok: true };
    return { ok: false, reason: '模型地址不是 HTTPS，且不是本机地址；已阻止发送成绩统计' };
  } catch {
    return { ok: false, reason: '模型地址格式不正确；已阻止发送成绩统计' };
  }
}

export function appendSecurityLog(events = [], event = {}, max = SECURITY_LOG_MAX) {
  const entry = {
    at: new Date().toISOString(),
    action: clean(event.action, 40),
    target: clean(event.target, 120),
    result: clean(event.result, 24),
    detail: clean(event.detail, 160),
  };
  return [entry, ...(Array.isArray(events) ? events : [])].slice(0, max);
}
