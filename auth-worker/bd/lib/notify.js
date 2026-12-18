// 단계별 알림 설정 (토스 미니앱 전용). 실제 발송은 서버(auth-worker)가 매일 아침 한 번 한다.
// 설정은 이 기기에 두고, 로그인하면 bd_private.notify로 함께 백업된다(서버가 이걸 읽어 보낸다).
const KEY = 'modu.notify.v1';
export const STEPS = [
  [30, '한 달 전'],
  [7, '일주일 전'],
  [3, '3일 전'],
  [1, '하루 전'],
  [0, '당일'],
];
export const DEFAULT = { on: false, steps: [7, 1, 0], custom: null };

const listeners = new Set();
export const onChange = (f) => { listeners.add(f); return () => listeners.delete(f); };

export function get() {
  try { return { ...DEFAULT, ...(JSON.parse(localStorage.getItem(KEY)) || {}) }; } catch { return { ...DEFAULT }; }
}
export function set(patch, silent = false) {
  const v = { ...get(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {}
  if (!silent) listeners.forEach((f) => f());
  return v;
}
export const hasLocal = () => { try { return localStorage.getItem(KEY) != null; } catch { return false; } };

/** 며칠 전에 알릴지(중복 없이, 큰 것부터). 항목별 설정(b.remind)이 있으면 그걸 쓴다. []면 받지 않기 */
export function stepsFor(b, s = get()) {
  const base = Array.isArray(b?.remind) ? b.remind : [...s.steps, ...(Number.isInteger(s.custom) ? [s.custom] : [])];
  return [...new Set(base.filter((n) => Number.isInteger(n) && n >= 0 && n <= 365))].sort((x, y) => y - x);
}

export function stepLabel(n) {
  const hit = STEPS.find(([d]) => d === n);
  return hit ? hit[1] : `${n}일 전`;
}

export const summary = (steps) => (steps.length ? steps.map(stepLabel).join(' · ') : '받지 않기');

/** 콘솔 스마트발송 템플릿 코드. 승인 전이면 비어 있어 알림 기능을 '준비 중'으로 보여 준다 */
export const templateCode = () => window.TOSS_NOTIFY_TEMPLATE || '';
export const available = () => !!(window.TOSS_BUILD && window.TOSS?.inToss && templateCode());
