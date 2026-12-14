import { MonthlyRosterRecord } from '../types';
import {
  DEFAULT_MONTHLY_ROSTER_SHEET_NAME,
  FALLBACK_MONTHLY_ROSTER_CSV,
} from '../data/monthlyRosterFallback';

export const SPREADSHEET_ID = '1kHoQPjudplszOtD39wnZHMHGAaEghTNkVuqNjNQf37o';
const SHEET_NAME_STORAGE_KEY = 'hr_monthly_roster_sheet_name';

export const HQ_ORDER = [
  '임원실',
  '경영관리본부',
  'R&D마케팅센터',
  '영업관리본부',
  '구매관리본부',
  '직영점',
  '기타/시스템',
] as const;

export const DEPARTMENT_TO_HQ: Record<string, string> = {
  // 임원실
  '임원실': '임원실',

  // 경영관리본부
  '기획법무팀': '경영관리본부',
  '회계세무팀': '경영관리본부',
  '인사자금팀': '경영관리본부',
  '인사총무자금팀': '경영관리본부',
  '총무팀': '경영관리본부',
  '해외사업팀': '경영관리본부',

  // R&D마케팅센터
  '마케팅팀': 'R&D마케팅센터',
  '연구개발팀': 'R&D마케팅센터',
  '직영팀': 'R&D마케팅센터',
  '신사업개발팀': 'R&D마케팅센터',

  // 영업관리본부
  '창업지원팀': '영업관리본부',
  '운영지원팀': '영업관리본부',
  '교육팀': '영업관리본부',
  '영업관리팀': '영업관리본부',
  '서울경기1센터': '영업관리본부',
  '서울경기2센터': '영업관리본부',
  '서울경기센터': '영업관리본부',
  '부산경남센터': '영업관리본부',
  '충청센터': '영업관리본부',
  '경북센터': '영업관리본부',
  '경남센터': '영업관리본부',
  '호남센터': '영업관리본부',
  '제주사무소': '영업관리본부',

  // 구매관리본부
  '원자재팀': '구매관리본부',
  '부자재팀': '구매관리본부',
  '품질팀': '구매관리본부',
  '전환관리파트': '구매관리본부',

  // 직영점
  '노랑통닭 강남구청점': '직영점',
  '노랑통닭 선릉점': '직영점',

  // 기타/시스템
  '구축': '기타/시스템',
};

export const HQ_DEPARTMENT_ORDER: Record<string, string[]> = {
  '임원실': ['임원실'],
  '경영관리본부': ['기획법무팀', '회계세무팀', '인사자금팀', '인사총무자금팀', '총무팀', '해외사업팀'],
  'R&D마케팅센터': ['마케팅팀', '연구개발팀', '직영팀', '신사업개발팀'],
  '영업관리본부': [
    '창업지원팀', '운영지원팀', '교육팀', '영업관리팀',
    '서울경기1센터', '서울경기2센터', '서울경기센터',
    '부산경남센터', '충청센터', '경북센터', '경남센터', '호남센터', '제주사무소',
  ],
  '구매관리본부': ['원자재팀', '부자재팀', '품질팀', '전환관리파트'],
  '직영점': ['노랑통닭 강남구청점', '노랑통닭 선릉점'],
  '기타/시스템': ['구축'],
};

export function mapDepartmentToHq(department: string): string {
  const trimmed = (department || '').trim();
  if (!trimmed) return '기타/시스템';
  if (DEPARTMENT_TO_HQ[trimmed]) return DEPARTMENT_TO_HQ[trimmed];
  if (trimmed.includes('노랑통닭') || trimmed.includes('직영점')) return '직영점';
  if (trimmed.includes('센터')) return '영업관리본부';
  return '기타/시스템';
}

export function getSavedRosterSheetName(): string {
  try {
    return localStorage.getItem(SHEET_NAME_STORAGE_KEY) || DEFAULT_MONTHLY_ROSTER_SHEET_NAME;
  } catch {
    return DEFAULT_MONTHLY_ROSTER_SHEET_NAME;
  }
}

export function saveRosterSheetName(name: string): void {
  try {
    const cleaned = name.trim() || DEFAULT_MONTHLY_ROSTER_SHEET_NAME;
    localStorage.setItem(SHEET_NAME_STORAGE_KEY, cleaned);
  } catch {
    // ignore storage errors
  }
}

function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

export function normalizeDateStr(dateStr?: string): string {
  if (!dateStr) return '';
  const cleaned = dateStr.trim().replace(/[.\-]/g, '/');
  const m = cleaned.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})/);
  if (!m) return cleaned;
  return `${m[1]}/${m[2].padStart(2, '0')}/${m[3].padStart(2, '0')}`;
}

export function dateToYmdNumber(dateStr?: string): number | null {
  if (!dateStr) return null;
  const cleaned = dateStr.trim().replace(/[.\-]/g, '/');
  const m = cleaned.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})/);
  if (!m) return null;
  const y = parseInt(m[1], 10);
  const mo = parseInt(m[2], 10);
  const d = parseInt(m[3], 10);
  if (isNaN(y) || isNaN(mo) || isNaN(d)) return null;
  return y * 10000 + mo * 100 + d;
}

export function parseRosterCSV(csvText: string): { valid: boolean; records: MonthlyRosterRecord[] } {
  const lines = csvText.split(/\r?\n/).filter(l => l.trim().length > 0);
  if (lines.length <= 1) return { valid: false, records: [] };

  const header = parseCSVLine(lines[0]).map(h => h.replace(/^\uFEFF/, '').trim());
  const codeIdx = header.findIndex(h => h.includes('사원코드') || h.includes('사번'));
  const nameIdx = header.findIndex(h => h.includes('사원명') || h === '성명' || h === '이름');
  const residentIdx = header.findIndex(h => h.includes('주민'));
  const deptIdx = header.findIndex(h => h.includes('부서명') || h === '부서' || h === '팀명');
  const rankIdx = header.findIndex(h => h.includes('직급'));
  const hireIdx = header.findIndex(h => h === '입사일' || (h.includes('입사일') && !h.includes('그룹')));
  const resignIdx = header.findIndex(h => h.includes('퇴사일'));
  const durationIdx = header.findIndex(h => h.includes('재직기간'));
  const groupHireIdx = header.findIndex(h => h.includes('그룹입사일'));
  const workGroupIdx = header.findIndex(h => h.includes('근무조') || h.includes('고용형태'));
  const genderIdx = header.findIndex(h => h.includes('성별'));

  // 신규 시트 포맷(사원코드 + 부서명 + 입사일) 검증
  if (codeIdx === -1 || nameIdx === -1 || deptIdx === -1 || hireIdx === -1) {
    return { valid: false, records: [] };
  }

  const records: MonthlyRosterRecord[] = [];
  for (let i = 1; i < lines.length; i++) {
    const row = parseCSVLine(lines[i]);
    const empCode = (row[codeIdx] || '').trim();
    const name = (row[nameIdx] || '').trim();
    if (!empCode && !name) continue;

    const residentNumber = residentIdx !== -1 ? (row[residentIdx] || '').trim() : '';
    const department = (row[deptIdx] || '').trim();
    const rank = rankIdx !== -1 ? (row[rankIdx] || '').trim() : '';
    const hireDate = normalizeDateStr(row[hireIdx] || '');
    const resignationDate = resignIdx !== -1 ? normalizeDateStr(row[resignIdx] || '') : '';
    const duration = durationIdx !== -1 ? (row[durationIdx] || '').trim() : '';
    const groupHireDate = groupHireIdx !== -1 ? normalizeDateStr(row[groupHireIdx] || '') : '';
    const workGroup = workGroupIdx !== -1 ? (row[workGroupIdx] || '').trim() : '';
    const gender = genderIdx !== -1 ? (row[genderIdx] || '').trim() : '';

    const hq = mapDepartmentToHq(department);
    const isStore = hq === '직영점';
    const isSystemAccount =
      !residentNumber ||
      empCode === '999998' ||
      empCode === '999999' ||
      /^NF22201\d$/i.test(empCode) ||
      department === '구축' ||
      name === '관리자' ||
      name === department ||
      /\([^)]+\)$/.test(name);

    const isPartTime =
      workGroup.includes('일용직') ||
      workGroup.toUpperCase().includes('PT') ||
      (!workGroup && /^\d{7}N$/i.test(empCode));

    records.push({
      empCode,
      name,
      residentNumber,
      department,
      hq,
      rank,
      hireDate,
      resignationDate,
      duration,
      groupHireDate,
      workGroup,
      gender,
      isSystemAccount,
      isStore,
      isPartTime,
    });
  }

  return { valid: records.length > 0, records };
}

export interface MonthlyRosterFetchResult {
  records: MonthlyRosterRecord[];
  source: 'google-sheet' | 'fallback';
  sheetName: string;
  syncedAt: string;
  notice?: string;
}

export async function fetchMonthlyRoster(
  sheetName: string = getSavedRosterSheetName()
): Promise<MonthlyRosterFetchResult> {
  const syncedAt = new Date().toLocaleTimeString('ko-KR', { hour12: false });
  const targetSheet = sheetName.trim() || DEFAULT_MONTHLY_ROSTER_SHEET_NAME;

  try {
    const targetUrl = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(targetSheet)}&t=${Date.now()}`;
    const res = await fetch(targetUrl);
    if (res.ok) {
      const csvText = await res.text();
      const parsed = parseRosterCSV(csvText);
      if (parsed.valid) {
        return {
          records: parsed.records,
          source: 'google-sheet',
          sheetName: targetSheet,
          syncedAt,
        };
      }
    }
  } catch (err) {
    console.warn(`Failed to fetch '${targetSheet}' from Google Sheets, using attached file data:`, err);
  }

  const fallbackParsed = parseRosterCSV(FALLBACK_MONTHLY_ROSTER_CSV);
  return {
    records: fallbackParsed.records,
    source: 'fallback',
    sheetName: targetSheet,
    syncedAt,
    notice: `구글시트에 '${targetSheet}' 시트가 아직 없거나 형식이 달라 첨부파일 원본(221건)으로 표시 중입니다.`,
  };
}

export interface MonthlySnapshot {
  year: number;
  month: number;
  label: string;
  prevEndActive: MonthlyRosterRecord[];
  endActive: MonthlyRosterRecord[];
  hired: MonthlyRosterRecord[];
  resigned: MonthlyRosterRecord[];
  sameMonthJoinAndLeave: MonthlyRosterRecord[];
  netChange: number;
  isFormulaBalanced: boolean;
}

export function computeMonthlySnapshot(
  records: MonthlyRosterRecord[],
  year: number,
  month: number
): MonthlySnapshot {
  const monthStart = year * 10000 + month * 100 + 1;
  const lastDay = new Date(year, month, 0).getDate();
  const monthEnd = year * 10000 + month * 100 + lastDay;

  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  const prevLastDay = new Date(prevYear, prevMonth, 0).getDate();
  const prevMonthEnd = prevYear * 10000 + prevMonth * 100 + prevLastDay;

  const prevEndActive: MonthlyRosterRecord[] = [];
  const endActive: MonthlyRosterRecord[] = [];
  const hired: MonthlyRosterRecord[] = [];
  const resigned: MonthlyRosterRecord[] = [];
  const sameMonthJoinAndLeave: MonthlyRosterRecord[] = [];

  for (const r of records) {
    const hireNum = dateToYmdNumber(r.hireDate);
    if (!hireNum) continue;
    const resignNum = dateToYmdNumber(r.resignationDate);

    // 전월말 재직: 전월말 이전(당일 포함) 입사 & (퇴사일 없거나 전월말 이후 퇴사)
    if (hireNum <= prevMonthEnd && (!resignNum || resignNum > prevMonthEnd)) {
      prevEndActive.push(r);
    }

    // 당월말 재직: 당월말 이전(당일 포함) 입사 & (퇴사일 없거나 당월말 이후 퇴사)
    if (hireNum <= monthEnd && (!resignNum || resignNum > monthEnd)) {
      endActive.push(r);
    }

    const isHiredThisMonth = hireNum >= monthStart && hireNum <= monthEnd;
    const isResignedThisMonth = resignNum !== null && resignNum >= monthStart && resignNum <= monthEnd;

    if (isHiredThisMonth) hired.push(r);
    if (isResignedThisMonth) resigned.push(r);
    if (isHiredThisMonth && isResignedThisMonth) sameMonthJoinAndLeave.push(r);
  }

  const netChange = endActive.length - prevEndActive.length;
  const isFormulaBalanced = prevEndActive.length + hired.length - resigned.length === endActive.length;

  return {
    year,
    month,
    label: `${month}월`,
    prevEndActive,
    endActive,
    hired,
    resigned,
    sameMonthJoinAndLeave,
    netChange,
    isFormulaBalanced,
  };
}

export function computeYearlySnapshots(
  records: MonthlyRosterRecord[],
  year: number
): MonthlySnapshot[] {
  return Array.from({ length: 12 }, (_, idx) => computeMonthlySnapshot(records, year, idx + 1));
}

export interface RosterQualityReport {
  systemAccounts: MonthlyRosterRecord[];
  missingWorkGroup: MonthlyRosterRecord[];
  invalidDates: { record: MonthlyRosterRecord; reason: string }[];
  rehireOrTransfer: { residentNumber: string; name: string; records: MonthlyRosterRecord[] }[];
}

export function analyzeRosterDataQuality(records: MonthlyRosterRecord[]): RosterQualityReport {
  const systemAccounts = records.filter(r => r.isSystemAccount);
  const missingWorkGroup = records.filter(r => !r.isSystemAccount && !r.workGroup);

  const invalidDates: { record: MonthlyRosterRecord; reason: string }[] = [];
  for (const r of records) {
    const hireNum = dateToYmdNumber(r.hireDate);
    const resignNum = dateToYmdNumber(r.resignationDate);
    const groupNum = dateToYmdNumber(r.groupHireDate);

    if (hireNum && resignNum && resignNum < hireNum) {
      invalidDates.push({ record: r, reason: `퇴사일(${r.resignationDate})이 입사일(${r.hireDate})보다 빠름` });
    }
    if (groupNum && (groupNum > 20300101 || groupNum < 19900101)) {
      invalidDates.push({ record: r, reason: `그룹입사일 오타 의심 (${r.groupHireDate})` });
    }
  }

  const byResident = new Map<string, MonthlyRosterRecord[]>();
  for (const r of records) {
    if (!r.residentNumber) continue;
    const list = byResident.get(r.residentNumber) || [];
    list.push(r);
    byResident.set(r.residentNumber, list);
  }

  const rehireOrTransfer: { residentNumber: string; name: string; records: MonthlyRosterRecord[] }[] = [];
  for (const [rrn, list] of byResident.entries()) {
    if (list.length > 1) {
      rehireOrTransfer.push({
        residentNumber: rrn,
        name: list[0].name,
        records: list.sort((a, b) => (a.hireDate || '').localeCompare(b.hireDate || '')),
      });
    }
  }

  return {
    systemAccounts,
    missingWorkGroup,
    invalidDates,
    rehireOrTransfer,
  };
}

export function downloadRosterTemplateCSV(sheetName: string = DEFAULT_MONTHLY_ROSTER_SHEET_NAME): void {
  const bom = '\uFEFF';
  const blob = new Blob([bom + FALLBACK_MONTHLY_ROSTER_CSV], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${sheetName}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
