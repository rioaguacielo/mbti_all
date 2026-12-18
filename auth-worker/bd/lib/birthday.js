// 날짜 계산: 음력→양력 변환, 다가오는 생일·기념일·기일, D-day, 몇 번째인지
import KoreanLunarCalendar from '../vendor/korean-lunar-calendar.mjs';

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** 날짜에서 시간을 버리고 자정으로 맞춘다. */
export function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInSolarMonth(year, month) {
  return new Date(year, month, 0).getDate();
}

/** 입력한 월·일이 올바른지 검사한다. 틀리면 이유를, 맞으면 null. */
export function validateDate(calendar, month, day) {
  if (!Number.isInteger(month) || month < 1 || month > 12) return '월은 1~12 사이로 입력해 주세요.';
  const maxDay = calendar === 'lunar' ? 30 : daysInSolarMonth(2000, month); // 2000년은 윤년이라 2월 29일 허용
  if (!Number.isInteger(day) || day < 1 || day > maxDay) return `일은 1~${maxDay} 사이로 입력해 주세요.`;
  return null;
}

/**
 * 음력 (lunarYear, month, day)를 양력 날짜로 바꾼다.
 * 윤달 생일은 관례대로 평달 같은 날짜에 챙긴다.
 * 그해 그 달에 30일이 없으면 29일로 당긴다.
 */
export function lunarToSolar(lunarYear, month, day) {
  const cal = new KoreanLunarCalendar();
  for (let d = day; d >= Math.max(1, day - 1); d--) {
    if (cal.setLunarDate(lunarYear, month, d, false)) {
      const s = cal.getSolarCalendar();
      return new Date(s.year, s.month - 1, s.day);
    }
  }
  return null;
}

/** 양력 날짜를 음력으로 바꾼다. */
export function solarToLunar(date) {
  const cal = new KoreanLunarCalendar();
  if (!cal.setSolarDate(date.getFullYear(), date.getMonth() + 1, date.getDate())) return null;
  const l = cal.getLunarCalendar();
  return { year: l.year, month: l.month, day: l.day, leap: l.intercalation ?? false };
}

/** 양력 생일의 해당 연도 날짜. 평년의 2월 29일생은 2월 28일로 챙긴다. */
function solarForYear(year, month, day) {
  if (month === 2 && day === 29 && !isLeapYear(year)) return new Date(year, 1, 28);
  return new Date(year, month - 1, day);
}

/**
 * 오늘 또는 그 뒤로 가장 가까운 생일.
 * @returns {{date: Date, daysLeft: number, age?: number} | null}
 */
export function nextOccurrence(b, today = new Date()) {
  const base = startOfDay(today);
  const candidates = [];
  const y = base.getFullYear();
  // 음력 12월생은 양력으로 다음 해 1~2월이 될 수 있어 앞뒤 해를 함께 본다.
  for (const year of [y - 1, y, y + 1]) {
    const date = b.calendar === 'lunar' ? lunarToSolar(year, b.month, b.day) : solarForYear(year, b.month, b.day);
    if (date && date >= base) candidates.push({ date, birthdayYear: year });
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, c) => a.date - c.date);
  const { date, birthdayYear } = candidates[0];
  const daysLeft = Math.round((date - base) / DAY_MS);
  const age = b.year ? birthdayYear - b.year : undefined;
  return { date, daysLeft, age: age !== undefined && age >= 0 ? age : undefined };
}

/**
 * 날짜 종류. 예전에 저장한 항목은 kind가 없으니 생일로 본다.
 * count: 해마다 돌아오는 날의 '몇 번째' 표시, yearLabel: 연도 칸 이름
 */
export const KINDS = {
  birthday: { label: '생일', short: '생일', emoji: '🎂', yearLabel: '출생 연도', yearHint: '나이 계산용', count: (n) => `${n}번째 생일`, small: (n) => `${n}번째`, placeholder: '예: 엄마, 김민수' },
  wedding: { label: '결혼기념일', short: '결혼기념일', emoji: '💍', yearLabel: '결혼한 해', yearHint: '몇 주년인지 계산용', count: (n) => `${n}주년`, small: (n) => `${n}주년`, placeholder: '예: 우리 결혼기념일, 언니네' },
  couple: { label: '연애·만난 날', short: '만난 날', emoji: '💕', yearLabel: '처음 만난 해', yearHint: '넣으면 100일·200일도 알려 드려요', count: (n) => `${n}주년`, small: (n) => `${n}주년`, placeholder: '예: 우리 처음 만난 날' },
  memorial: { label: '기일·제사', short: '기일', emoji: '🕯️', yearLabel: '돌아가신 해', yearHint: '몇 주기인지 계산용', count: (n) => `${n}주기`, small: (n) => `${n}주기`, placeholder: '예: 할아버지, 외할머니', calm: true },
  etc: { label: '기타 기념일', short: '기념일', emoji: '📌', yearLabel: '시작한 해', yearHint: '몇 주년인지 계산용', count: (n) => `${n}주년`, small: (n) => `${n}주년`, placeholder: '예: 강아지 입양일, 창립일' },
};
export const KIND_KEYS = Object.keys(KINDS);
export const kindOf = (b) => (b && KINDS[b.kind] ? b.kind : 'birthday');
export const kindInfo = (b) => KINDS[kindOf(b)];

/** 그 날이 처음 시작된 양력 날짜 (연도가 있어야 알 수 있음) */
export function startDate(b) {
  if (!b.year) return null;
  return b.calendar === 'lunar' ? lunarToSolar(b.year, b.month, b.day) : solarForYear(b.year, b.month, b.day);
}

/** 만난 날부터 오늘이 며칠째인지 (만난 날이 1일째) */
export function daysTogether(b, today = new Date()) {
  const s = startDate(b);
  if (!s) return null;
  const n = Math.round((startOfDay(today) - s) / DAY_MS) + 1;
  return n >= 1 ? n : null;
}

/**
 * 다가오는 날과 표시할 말.
 * 연애·만난 날은 해마다 돌아오는 날과 100일 단위 날 중 더 가까운 날을 고른다.
 * @returns {{date: Date, daysLeft: number, age?: number, n?: number, label: string, small: string} | null}
 */
export function nextEvent(b, today = new Date()) {
  const occ = nextOccurrence(b, today);
  if (!occ) return null;
  const k = kindInfo(b);
  const n = occ.age; // 해마다 돌아오는 날의 몇 번째 (연도가 있을 때)
  let ev = { ...occ, n, label: n ? k.count(n) : k.short, small: n ? k.small(n) : '' };
  if (kindOf(b) === 'couple') {
    const s = startDate(b);
    if (s) {
      const base = startOfDay(today);
      const passed = Math.round((base - s) / DAY_MS) + 1; // 오늘이 며칠째
      const next100 = Math.max(100, Math.ceil(Math.max(passed, 1) / 100) * 100);
      const date = new Date(s.getFullYear(), s.getMonth(), s.getDate() + next100 - 1);
      const daysLeft = Math.round((date - base) / DAY_MS);
      if (daysLeft >= 0 && daysLeft < ev.daysLeft) ev = { date, daysLeft, n: next100, label: `${next100.toLocaleString('ko-KR')}일`, small: `${next100.toLocaleString('ko-KR')}일` };
    }
  }
  return ev;
}

export function dDayLabel(daysLeft) {
  return daysLeft === 0 ? 'D-DAY' : `D-${daysLeft}`;
}

export function formatBirthday(b) {
  const prefix = b.calendar === 'lunar' ? '음력' : '양력';
  const yearPart = b.year ? `${b.year}년 ` : '';
  return `${prefix} ${yearPart}${b.month}월 ${b.day}일`;
}

export function formatSolarDate(date) {
  return `${date.getMonth() + 1}월 ${date.getDate()}일 (${WEEKDAYS[date.getDay()]})`;
}

/** 다가오는 순서로 정렬한다. */
export function sortByUpcoming(list, today = new Date()) {
  return list
    .map((birthday) => ({ birthday, occurrence: nextEvent(birthday, today) }))
    .filter((x) => x.occurrence !== null)
    .sort((a, b) => a.occurrence.daysLeft - b.occurrence.daysLeft || a.birthday.name.localeCompare(b.birthday.name, 'ko'));
}
