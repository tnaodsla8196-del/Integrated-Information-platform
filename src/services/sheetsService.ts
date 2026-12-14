import { Employee, EmploymentStatus, EmploymentType, LeaveRecord } from '../types';
import { supabase } from '../lib/supabaseClient';

const SPREADSHEET_ID = '1kHoQPjudplszOtD39wnZHMHGAaEghTNkVuqNjNQf37o';

const MOCK_EMPLOYEES: Employee[] = [
  { id: 'NF210101', name: '류인호', hq: '구매관리본부', team: '임원실', rank: '전무이사', hireDate: '2021/01/01', status: '재직', gender: '남', employmentType: '계약직', totalLeave: 17, usedLeave: 2, remainingLeave: 15, duration: '05년04개월', residentNumber: '750221-1535321', yearsInRank: '임원', remarksType: '선택 없음', remarksMemo: '' },
  { id: 'NF211002', name: '김우석', hq: 'R&D마케팅센터', team: '임원실', rank: '이사', hireDate: '2021/10/01', status: '재직', gender: '남', employmentType: '계약직', totalLeave: 16, usedLeave: 4.5, remainingLeave: 11.5, duration: '04년07개월', residentNumber: '800919-1065934', yearsInRank: '임원', remarksType: '선택 없음', remarksMemo: '' },
  { id: 'NF220301', name: '지수형', hq: '영업관리본부', team: '임원실', rank: '전무이사', hireDate: '2022/03/02', status: '재직', gender: '남', employmentType: '계약직', totalLeave: 16, usedLeave: 0, remainingLeave: 16, duration: '04년02개월', residentNumber: '700127-1634918', yearsInRank: '임원', remarksType: '선택 없음', remarksMemo: '' },
  { id: 'NF230701', name: '이관형', hq: '대표실', team: '임원실', rank: '대표이사', hireDate: '2023/07/03', status: '재직', gender: '남', employmentType: '계약직', totalLeave: 15, usedLeave: 0, remainingLeave: 15, duration: '02년10개월', residentNumber: '680903-1047811', yearsInRank: '임원', remarksType: '선택 없음', remarksMemo: '' }
];

function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      inQuotes = !inQuotes;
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

const mapDbToEmployee = (db: any): Employee => ({
  id: db.id,
  name: db.name || '',
  hq: db.hq || '',
  team: db.team || '',
  rank: db.rank || '',
  hireDate: db.hire_date || '',
  resignationDate: db.resignation_date || '',
  status: db.status || '재직',
  gender: db.gender || '남',
  employmentType: db.employment_type || '상용직',
  totalLeave: typeof db.total_leave === 'number' ? db.total_leave : parseFloat(db.total_leave || 0),
  usedLeave: typeof db.used_leave === 'number' ? db.used_leave : parseFloat(db.used_leave || 0),
  remainingLeave: typeof db.remaining_leave === 'number' ? db.remaining_leave : parseFloat(db.remaining_leave || 0),
  duration: db.duration || '',
  residentNumber: db.resident_number || '',
  probationStatus: db.probation_status || undefined,
  promotionStatus: db.promotion_status || '미대상',
  yearsInRank: db.years_in_rank || '',
  remarksType: db.remarks_type || '선택 없음',
  remarksMemo: db.remarks_memo || '',
});

const mapEmployeeToDb = (emp: Employee): any => ({
  id: emp.id,
  name: emp.name,
  hq: emp.hq,
  team: emp.team,
  rank: emp.rank,
  hire_date: emp.hireDate,
  resignation_date: emp.resignationDate || null,
  status: emp.status,
  gender: emp.gender,
  employment_type: emp.employmentType,
  total_leave: emp.totalLeave || 0,
  used_leave: emp.usedLeave || 0,
  remaining_leave: emp.remainingLeave || 0,
  duration: emp.duration || '',
  resident_number: emp.residentNumber || '',
  probation_status: emp.probationStatus || null,
  promotion_status: emp.promotionStatus || '미대상',
  years_in_rank: emp.yearsInRank || '',
  remarks_type: emp.remarksType || '선택 없음',
  remarks_memo: emp.remarksMemo || '',
});

// 2025년 입사자별 2026년 부여 연차 (1년 미만 11일 + 2026년 회계연도 비례연차 - 2025년 기사용 연차)
// 고범희(NF230702) 등 퇴직자는 구글 시트 원본 데이터 유지
const LEAVE_GENERATED_2025: Record<string, number> = {
  'NF250101': 17,    // 김종민: 26 - 9 = 17
  'NF250102': 19.5,  // 민경기: 26 - 6.5 = 19.5
  'NF250201': 15.5,  // 전지민: 25 - 9.5 = 15.5
  'NF250303': 14,    // 조영도: 23 - 9 = 14
  'NF250401': 16,    // 이재웅: 23 - 7 = 16
  'NF250501': 14,    // 정경화: 21 - 7 = 14
  'NT250501': 21,    // 박선후: 21 - 0 = 21
  'NF250601': 19,    // 김성국: 20 - 1 = 19
  'NF250602': 15,    // 장명훈: 20 - 5 = 15
  'NF250701': 15.5,  // 박상율: 19 - 3.5 = 15.5
  'NF250801': 14.5,  // 김성진: (11 - 2.5) + 6 = 14.5 (2025년 사용 2.5, 이월 1.5)
  'NF251001': 13,    // 김선현: 15 - 2 = 13 (기존 9 -> 13 정정)
  'NF251003': 14,    // 김지우: 15 - 1 = 14 (기존 9 -> 14 정정)
};

export const calculateGeneratedLeave = (
  hireDateStr: string,
  sheetTotalLeave: number,
  empId?: string,
  resignationDateStr?: string,
  status?: string
): number => {
  if (!hireDateStr) return sheetTotalLeave;
  
  const normalizedDateStr = hireDateStr.replace(/\./g, '/');
  const hireDate = new Date(normalizedDateStr);
  if (isNaN(hireDate.getTime())) return sheetTotalLeave;

  let referenceDate = new Date();
  if (status === '퇴직' && resignationDateStr) {
    const resignDate = new Date(resignationDateStr.replace(/\./g, '/'));
    if (!isNaN(resignDate.getTime()) && resignDate < referenceDate) {
      referenceDate = resignDate;
    }
  }

  const hireYear = hireDate.getFullYear();

  const diffYears = referenceDate.getFullYear() - hireDate.getFullYear();
  const diffMonths = diffYears * 12 + referenceDate.getMonth() - hireDate.getMonth();
  const dayAdjust = referenceDate.getDate() < hireDate.getDate() ? -1 : 0;
  const completedMonths = Math.max(0, diffMonths + dayAdjust);

  // 1. 2026년도 입사자: 1개월 만근 시마다 +1일 (최대 11일, 퇴직자는 퇴사일 기준 산정)
  if (hireYear === 2026) {
    return Math.min(11, completedMonths);
  }

  // 2. 2025년도 입사자: (1년 미만 11일 + 2026년 회계연도 비례연차) - 2025년 기사용 연차
  if (hireYear === 2025 && empId) {
    const customLeave = LEAVE_GENERATED_2025[empId.toUpperCase()];
    if (customLeave !== undefined) {
      return customLeave;
    }
  }

  // 2024년도 및 그 전 입사자 (또는 매핑 외 인원): 구글 시트 값 그대로 사용
  return sheetTotalLeave;
};

const calculateDuration = (hireDateStr: string, resignationDateStr?: string, status?: string): string => {
  if (!hireDateStr) return '';
  const hireDate = new Date(hireDateStr.replace(/\./g, '/'));
  if (isNaN(hireDate.getTime())) return '';

  let endDate = new Date();
  if (status === '퇴직' && resignationDateStr) {
    const resignationDate = new Date(resignationDateStr.replace(/\./g, '/'));
    if (!isNaN(resignationDate.getTime())) {
      endDate = resignationDate;
    }
  }

  let years = endDate.getFullYear() - hireDate.getFullYear();
  let months = endDate.getMonth() - hireDate.getMonth();
  let days = endDate.getDate() - hireDate.getDate();

  if (days < 0) {
    months -= 1;
  }

  if (months < 0) {
    years -= 1;
    months += 12;
  }

  if (years < 0) {
    years = 0;
    months = 0;
  }

  const yyyy = String(years).padStart(2, '0');
  const mm = String(months).padStart(2, '0');
  return `${yyyy}년 ${mm}개월`;
};

const normalizeDateKey = (dateStr: string): string => {
  return dateStr.trim().replace(/[.\-]/g, '/');
};

const getYearsInRankMap = async (): Promise<Map<string, string>> => {
  const yearsMap = new Map<string, string>();
  const sheetName = encodeURIComponent('승진연한 확인');

  try {
    const targetUrl = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?tqx=out:csv&sheet=${sheetName}&t=${Date.now()}`;
    const res = await fetch(targetUrl);
    if (!res.ok) throw new Error(`HTTP error fetching promotion tenure sheet: ${res.status}`);

    const text = await res.text();
    const lines = text.split(/\r?\n/);
    if (lines.length <= 1) return yearsMap;

    const header = parseCSVLine(lines[0]);
    const nameIdx = header.findIndex(h => h.includes('이름'));
    const hireDateIdx = header.findIndex(h => h.includes('입사일'));

    const currentShortYear = String(new Date().getFullYear()).slice(-2);
    let yearColIdx = header.findIndex(h => h.includes(`${currentShortYear}년연차`));
    if (yearColIdx === -1) {
      yearColIdx = header.findIndex(h => /^\d{2}년연차$/.test(h.trim()));
    }

    const resolvedNameIdx = nameIdx !== -1 ? nameIdx : 0;
    const resolvedHireDateIdx = hireDateIdx !== -1 ? hireDateIdx : 1;
    const resolvedYearColIdx = yearColIdx !== -1 ? yearColIdx : 2;

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      const row = parseCSVLine(line);
      if (row.length <= Math.max(resolvedNameIdx, resolvedHireDateIdx, resolvedYearColIdx)) continue;

      const name = (row[resolvedNameIdx] || '').trim();
      const hireDate = normalizeDateKey(row[resolvedHireDateIdx] || '');
      const yearVal = (row[resolvedYearColIdx] || '').trim();

      if (name && yearVal) {
        if (hireDate) {
          yearsMap.set(`${name}|${hireDate}`, yearVal);
        }
        if (!yearsMap.has(name)) {
          yearsMap.set(name, yearVal);
        }
      }
    }
  } catch (err) {
    console.error('Failed to fetch and parse 승진연한 확인 sheet from Google CSV:', err);
  }

  return yearsMap;
};

export interface LeaveSyncMeta {
  latestDate: string;
  totalApprovedRecords: number;
}

let cachedLeaveMeta: LeaveSyncMeta = {
  latestDate: '',
  totalApprovedRecords: 0,
};

export const getLeaveSyncMeta = (): LeaveSyncMeta => cachedLeaveMeta;

interface LeaveDataResult {
  leaveUsageMap: Map<string, number>;
  leaveRecordsMap: Map<string, LeaveRecord[]>;
  latestDate: string;
  totalApprovedRecords: number;
}

const getLeaveData = async (): Promise<LeaveDataResult> => {
  const leaveUsageMap = new Map<string, number>();
  const leaveRecordsMap = new Map<string, LeaveRecord[]>();
  const LEAVE_SHEET_ID = '1fsypp6-z5wZ73GhzVNu8FE8EtmVYgv7LVuRzHIaSUUA';
  let latestDate = '';
  let totalApprovedRecords = 0;
  
  try {
    const targetUrl = `https://docs.google.com/spreadsheets/d/${LEAVE_SHEET_ID}/export?format=csv&t=${Date.now()}`;
    const res = await fetch(targetUrl);
    if (!res.ok) throw new Error(`HTTP error fetching leave sheet: ${res.status}`);
    
    const text = await res.text();
    const lines = text.split(/\r?\n/);
    if (lines.length <= 1) return { leaveUsageMap, leaveRecordsMap, latestDate, totalApprovedRecords };

    // 동적으로 헤더 컬럼 인덱스 탐색 (시트 열 순서 변경에 안전하게 대응)
    const header = parseCSVLine(lines[0]);
    let periodIdx = header.findIndex(h => h.includes('기간'));
    let useDaysIdx = header.findIndex(h => h.includes('사용일수'));
    let sapIdIdx = header.findIndex(h => h.includes('사번'));
    let categoryIdx = header.findIndex(h => h.includes('근태항목'));
    let typeIdx = header.findIndex(h => h.includes('근태구분'));
    let statusIdx = header.findIndex(h => h.includes('상태'));
    let detailIdx = header.findIndex(h => h.includes('신청내역'));
    let memoIdx = header.findIndex(h => h.includes('비고'));

    // 탐색 실패 시 기본 인덱스 폴백
    if (periodIdx === -1) periodIdx = 2;
    if (useDaysIdx === -1) useDaysIdx = 5;
    if (sapIdIdx === -1) sapIdIdx = 9;
    if (categoryIdx === -1) categoryIdx = 10;
    if (typeIdx === -1) typeIdx = 11;
    if (statusIdx === -1) statusIdx = 12;

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      
      const row = parseCSVLine(line);
      if (row.length <= Math.max(useDaysIdx, sapIdIdx, categoryIdx, typeIdx, statusIdx)) continue;

      const period = (row[periodIdx] || '').trim();
      const useDaysStr = row[useDaysIdx];
      const sapId = (row[sapIdIdx] || '').trim().toLowerCase();
      const category = (row[categoryIdx] || '').trim();
      const type = (row[typeIdx] || '').trim();
      const status = (row[statusIdx] || '').trim();
      const detail = detailIdx !== -1 ? (row[detailIdx] || '').trim() : '';
      const memo = memoIdx !== -1 ? (row[memoIdx] || '').trim() : '';

      const dateMatch = period.match(/(\d{4}-\d{2}-\d{2})(?:\s*~\s*(\d{4}-\d{2}-\d{2}))?/);
      const startDate = dateMatch ? dateMatch[1] : '';
      const endDate = dateMatch ? (dateMatch[2] || dateMatch[1]) : '';

      if (startDate && (!latestDate || startDate > latestDate)) {
        latestDate = startDate;
      }

      if (
        sapId &&
        category === '법정휴가' &&
        (type === '연차' || type === '오전반차' || type === '오후반차') &&
        status === '결재종결'
      ) {
        const useDays = parseFloat(useDaysStr);
        if (!isNaN(useDays)) {
          totalApprovedRecords += 1;
          const currentSum = leaveUsageMap.get(sapId) || 0;
          leaveUsageMap.set(sapId, Number((currentSum + useDays).toFixed(2)));

          const existingRecords = leaveRecordsMap.get(sapId) || [];
          existingRecords.push({
            period: period || startDate,
            startDate,
            endDate,
            days: useDays,
            category,
            type,
            status,
            reason: memo || detail || '',
          });
          leaveRecordsMap.set(sapId, existingRecords);
        }
      }
    }

    // 최신순 정렬
    for (const [key, records] of leaveRecordsMap.entries()) {
      records.sort((a, b) => b.startDate.localeCompare(a.startDate));
      leaveRecordsMap.set(key, records);
    }

    cachedLeaveMeta = { latestDate, totalApprovedRecords };
    try {
      localStorage.setItem('hr_leave_meta', JSON.stringify(cachedLeaveMeta));
    } catch {
      // ignore storage errors
    }
  } catch (err) {
    console.error('Failed to fetch and parse attendance sheet from Google CSV:', err);
  }
  return { leaveUsageMap, leaveRecordsMap, latestDate, totalApprovedRecords };
};

const mergeLeaveUsage = async (employees: Employee[]): Promise<Employee[]> => {
  const { leaveUsageMap, leaveRecordsMap } = await getLeaveData();
  return employees.map(emp => {
    // 사번 대소문자 미스매칭 매핑 보강
    const key = emp.id?.toLowerCase() || '';
    const realUsedLeave = leaveUsageMap.get(key) || 0;
    const leaveRecords = leaveRecordsMap.get(key) || [];
    const calculatedTotal = calculateGeneratedLeave(
      emp.hireDate,
      emp.totalLeave || 0,
      emp.id,
      emp.resignationDate,
      emp.status
    );
    const remainingLeave = Number((calculatedTotal - realUsedLeave).toFixed(2));
    return {
      ...emp,
      totalLeave: calculatedTotal,
      usedLeave: realUsedLeave,
      remainingLeave: remainingLeave,
      leaveRecords,
    };
  });
};

const syncGoogleSheetsToSupabase = async (): Promise<Employee[]> => {
  try {
    const targetUrl = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/export?format=csv&t=${Date.now()}`;
    const res = await fetch(targetUrl);
    if (!res.ok) throw new Error('Failed to fetch CSV from Google Sheets');
    
    const text = await res.text();
    const lines = text.split(/\r?\n/);
    if (lines.length <= 1) return [];

    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
    const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

    // Fetch existing records from Supabase and localStorage to preserve manual edits
    const existingMap = new Map<string, any>();
    if (supabaseUrl && supabaseAnonKey) {
      try {
        const { data: existingRows, error } = await supabase
          .from('employees')
          .select('*');
        if (!error && existingRows) {
          existingRows.forEach(row => {
            existingMap.set(row.id, row);
          });
        }
      } catch (err) {
        console.warn('Failed to fetch existing records from Supabase:', err);
      }
    }

    // Merge with localStorage edits to ensure no client edits are lost
    try {
      const local = localStorage.getItem('hr_employees');
      if (local) {
        const list = JSON.parse(local) as Employee[];
        list.forEach(emp => {
          const prev = existingMap.get(emp.id) || {};
          existingMap.set(emp.id, {
            ...prev,
            remarks_type: emp.remarksType !== undefined ? emp.remarksType : prev.remarks_type,
            remarks_memo: emp.remarksMemo !== undefined ? emp.remarksMemo : prev.remarks_memo,
            promotion_status: emp.promotionStatus !== undefined ? emp.promotionStatus : prev.promotion_status,
            probation_status: emp.probationStatus !== undefined ? emp.probationStatus : prev.probation_status,
            status: emp.status !== undefined ? emp.status : prev.status,
            employment_type: emp.employmentType !== undefined ? emp.employmentType : prev.employment_type,
          });
        });
      }
    } catch (err) {
      console.warn('Failed to load local storage for merge:', err);
    }

    const [leaveData, yearsInRankMap] = await Promise.all([
      getLeaveData(),
      getYearsInRankMap(),
    ]);
    const { leaveUsageMap, leaveRecordsMap } = leaveData;

    const header = parseCSVLine(lines[0]);
    const residentIdx = header.findIndex(h => h.includes('주민') || h.includes('생년'));
    const empTypeIdx = header.findIndex(h => h.includes('고용형태') || h.includes('근무형태') || h === '형태');

    const employeesToUpsert: any[] = [];
    const employeesList: Employee[] = [];

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      
      const row = parseCSVLine(line);
      if (row.length < 8) continue;
      
      const id = row[0] || `EMP-${i}`;
      const nameVal = (row[1] || '').trim();
      const hireDateVal = (row[5] || '').trim();
      const genderVal = (row[9] || '남').trim();
      const empTypeVal = (empTypeIdx !== -1 ? (row[empTypeIdx] || '상용직') : (row[14] || '상용직')).trim();
      const residentNumberVal = residentIdx !== -1
        ? (row[residentIdx] || '').trim()
        : (/^\d{6}/.test((row[14] || '').trim()) ? (row[14] || '').trim() : '');
      const sheetYearsInRank = (row[15] || '').trim();
      const normalizedHireDate = normalizeDateKey(hireDateVal);
      const yearsInRankVal =
        yearsInRankMap.get(`${nameVal}|${normalizedHireDate}`) ||
        yearsInRankMap.get(nameVal) ||
        sheetYearsInRank;

      const existing = existingMap.get(id);
      const remarksType = existing ? existing.remarks_type : '선택 없음';
      const remarksMemo = existing ? existing.remarks_memo : '';
      const promotionStatus = existing ? existing.promotion_status : undefined;
      const probationStatus = existing ? existing.probation_status : undefined;
      const resignationDateStr = (row[6] || '').trim();
      let status: EmploymentStatus = '재직';
      
      if (resignationDateStr) {
        const normalizedDateStr = resignationDateStr.replace(/\./g, '/');
        const resignationDate = new Date(normalizedDateStr);
        if (!isNaN(resignationDate.getTime())) {
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          resignationDate.setHours(0, 0, 0, 0);
          if (today >= resignationDate) {
            status = '퇴직';
          } else {
            status = '재직';
          }
        } else {
          status = existing ? existing.status : (((row[7] || '').trim() as EmploymentStatus) || '재직');
        }
      } else {
        status = existing ? existing.status : (((row[7] || '').trim() as EmploymentStatus) || '재직');
      }

      let employmentType: EmploymentType = '상용직';
      if (existing?.employment_type) {
        employmentType = existing.employment_type;
      } else if (empTypeVal.includes('파견직')) {
        employmentType = '파견직';
      } else if (empTypeVal.includes('계약직')) {
        employmentType = '계약직';
      } else {
        employmentType = '상용직';
      }
      
      const usedLeave = leaveUsageMap.get(id.toLowerCase()) || 0;
      const leaveRecords = leaveRecordsMap.get(id.toLowerCase()) || [];
      const sheetTotalLeave = isNaN(parseFloat(row[10])) ? 0 : parseFloat(row[10]);
      const totalLeave = calculateGeneratedLeave(row[5] || '', sheetTotalLeave, id, resignationDateStr, status);

      const baseEmployee: Employee = {
        id: id,
        name: row[1] || '',
        hq: row[2] || '',
        team: row[3] || '',
        rank: row[4] || '',
        hireDate: row[5] || '',
        resignationDate: row[6] || '',
        status: status,
        duration: calculateDuration(row[5] || '', row[6] || '', status),
        gender: (genderVal === '여' ? '여' : '남') as any,
        totalLeave: totalLeave,
        usedLeave: usedLeave,
        remainingLeave: Number((totalLeave - usedLeave).toFixed(2)),
        leaveRecords,
        residentNumber: residentNumberVal || (existing?.resident_number && /^\d{6}/.test(existing.resident_number) ? existing.resident_number : ''),
        employmentType: employmentType,
        yearsInRank: yearsInRankVal,
        remarksType: remarksType,
        remarksMemo: remarksMemo,
        promotionStatus: promotionStatus,
        probationStatus: probationStatus,
      };

      employeesList.push(baseEmployee);
      employeesToUpsert.push(mapEmployeeToDb(baseEmployee));
    }

    if (supabaseUrl && supabaseAnonKey && employeesToUpsert.length > 0) {
      try {
        const { error } = await supabase
          .from('employees')
          .upsert(employeesToUpsert, { onConflict: 'id' });
        
        if (error) {
          console.warn('Error upserting synced data to Supabase:', error);
        } else {
          console.log('Successfully synced Sheets data to Supabase!');
        }
      } catch (upsertErr) {
        console.warn('Supabase upsert failed during sync (paused or network down):', upsertErr);
      }
    }

    return employeesList;
  } catch (error) {
    console.error('Failed to sync from Google Sheets:', error);
    throw error;
  }
};

export const fetchEmployeesFromSheets = async (
  accessToken: string,
  forceSync: boolean = false
): Promise<Employee[]> => {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    console.warn('Supabase credentials not set. Fetching directly from Google Sheets with localStorage fallback.');
    try {
      const list = await syncGoogleSheetsToSupabase();
      localStorage.setItem('hr_employees', JSON.stringify(list));
      return list;
    } catch (error) {
      console.error('Failed direct Sheets fetch fallback:', error);
      const local = localStorage.getItem('hr_employees');
      if (local) return JSON.parse(local);
      return MOCK_EMPLOYEES;
    }
  }

  try {
    const list = await syncGoogleSheetsToSupabase();
    localStorage.setItem('hr_employees', JSON.stringify(list));
    return list;
  } catch (error) {
    console.error('Error auto-syncing from Sheets, falling back to cached Supabase data:', error);
    try {
      const { data, error: dbError } = await supabase
        .from('employees')
        .select('*')
        .order('name');

      if (dbError) throw dbError;

      const list = data.map(mapDbToEmployee);
      const mergedList = await mergeLeaveUsage(list);
      localStorage.setItem('hr_employees', JSON.stringify(mergedList));
      return mergedList;
    } catch (fallbackError) {
      console.error('Fallback fetch from Supabase failed:', fallbackError);
      const local = localStorage.getItem('hr_employees');
      if (local) return JSON.parse(local);
      return MOCK_EMPLOYEES;
    }
  }
};

export const updateEmployeeInSheets = async (
  accessToken: string,
  employee: Employee,
  index: number
): Promise<void> => {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

  // Always update local storage first so changes are immediate and never lost
  try {
    const local = localStorage.getItem('hr_employees');
    if (local) {
      const list = JSON.parse(local) as Employee[];
      const idx = list.findIndex(e => e.id === employee.id);
      if (idx !== -1) {
        list[idx] = employee;
        localStorage.setItem('hr_employees', JSON.stringify(list));
      }
    }
  } catch (localErr) {
    console.error('Failed to update localStorage:', localErr);
  }

  if (!supabaseUrl || !supabaseAnonKey) return;

  try {
    const dbData = mapEmployeeToDb(employee);
    const { error } = await supabase
      .from('employees')
      .upsert(dbData, { onConflict: 'id' });

    if (error) {
      console.warn('Supabase update returned warning/error:', error);
    }
  } catch (error) {
    console.warn('Supabase network error (data saved locally):', error);
  }
};

export const bulkUpdateEmployeesInSheets = async (
  accessToken: string,
  employees: Employee[]
): Promise<void> => {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

  try {
    localStorage.setItem('hr_employees', JSON.stringify(employees));
  } catch (localErr) {
    console.error('Failed to update localStorage in bulkUpdate:', localErr);
  }

  if (!supabaseUrl || !supabaseAnonKey) return;

  try {
    const dbData = employees.map(mapEmployeeToDb);
    const { error } = await supabase
      .from('employees')
      .upsert(dbData, { onConflict: 'id' });

    if (error) {
      console.warn('Supabase bulk update warning/error:', error);
    }
  } catch (error) {
    console.warn('Supabase bulk update network error (data saved locally):', error);
  }
};
