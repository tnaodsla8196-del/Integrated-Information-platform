import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  FileSpreadsheet,
  RefreshCcw,
  Search,
  Settings2,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MonthlyRosterRecord } from '../types';
import {
  analyzeRosterDataQuality,
  computeYearlySnapshots,
  downloadRosterTemplateCSV,
  fetchMonthlyRoster,
  getSavedRosterSheetName,
  HQ_DEPARTMENT_ORDER,
  HQ_ORDER,
  MonthlyRosterFetchResult,
  saveRosterSheetName,
  SPREADSHEET_ID,
} from '../services/monthlyRosterService';
import { cn } from '../lib/utils';

type DetailTab = 'hired' | 'resigned' | 'active';
type OrgViewMode = 'tree' | 'table';

const RANK_PRIORITY: Record<string, number> = {
  '대표이사': 1,
  '전무이사': 2,
  '상무이사': 3,
  '이사': 4,
  '부장': 5,
  '센터장': 6,
  '부센터장': 7,
  '수석매니저': 8,
  '책임매니저': 9,
  '선임매니저': 10,
  '대리': 11,
  '매니저': 12,
  '점장(직영)': 13,
  '매니저(직영)': 14,
  '중급사원(직영)': 15,
  '사원(직영)': 16,
  '사원': 17,
};

function sortByRankAndName(a: MonthlyRosterRecord, b: MonthlyRosterRecord): number {
  const pa = RANK_PRIORITY[a.rank] ?? 99;
  const pb = RANK_PRIORITY[b.rank] ?? 99;
  if (pa !== pb) return pa - pb;
  return a.name.localeCompare(b.name, 'ko');
}

function getHqAccent(hq: string) {
  switch (hq) {
    case '임원실':
      return {
        headerBg: 'bg-amber-400 text-slate-900 border-amber-300',
        border: 'border-amber-200',
        badge: 'bg-amber-100 text-amber-800',
      };
    case '경영관리본부':
      return {
        headerBg: 'bg-indigo-600 text-white border-indigo-600',
        border: 'border-indigo-200',
        badge: 'bg-indigo-50 text-indigo-700',
      };
    case 'R&D마케팅센터':
      return {
        headerBg: 'bg-emerald-600 text-white border-emerald-600',
        border: 'border-emerald-200',
        badge: 'bg-emerald-50 text-emerald-700',
      };
    case '영업관리본부':
      return {
        headerBg: 'bg-blue-600 text-white border-blue-600',
        border: 'border-blue-200',
        badge: 'bg-blue-50 text-blue-700',
      };
    case '구매관리본부':
      return {
        headerBg: 'bg-amber-600 text-white border-amber-600',
        border: 'border-amber-200',
        badge: 'bg-amber-50 text-amber-700',
      };
    case '직영점':
      return {
        headerBg: 'bg-orange-500 text-white border-orange-500',
        border: 'border-orange-200',
        badge: 'bg-orange-50 text-orange-700',
      };
    default:
      return {
        headerBg: 'bg-slate-600 text-white border-slate-600',
        border: 'border-slate-200',
        badge: 'bg-slate-100 text-slate-700',
      };
  }
}

export const MonthlyHeadcountView = () => {
  const now = new Date();
  const [rosterResult, setRosterResult] = useState<MonthlyRosterFetchResult | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);

  // 시트 설정
  const [sheetNameInput, setSheetNameInput] = useState<string>(getSavedRosterSheetName());
  const [showSheetConfig, setShowSheetConfig] = useState(false);

  // 연/월 선택 (기본: 2026년 12월 또는 현재 연/월)
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth() + 1);

  // 집계 필터
  const [excludeSystemAccounts, setExcludeSystemAccounts] = useState<boolean>(true);
  const [includeStores, setIncludeStores] = useState<boolean>(true);
  const [includePartTime, setIncludePartTime] = useState<boolean>(false);

  // 조직도 표시 옵션
  const [orgViewMode, setOrgViewMode] = useState<OrgViewMode>('tree');
  const [showMembersInOrg, setShowMembersInOrg] = useState<boolean>(true);
  const [onlyChangedDepts, setOnlyChangedDepts] = useState<boolean>(false);
  const [selectedDepartment, setSelectedDepartment] = useState<string>('all');

  // 하단 상세 명단 상태
  const [detailTab, setDetailTab] = useState<DetailTab>('hired');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // 데이터 정합성 점검 아코디언
  const [showQualityPanel, setShowQualityPanel] = useState<boolean>(false);

  const loadRoster = async (targetSheet?: string) => {
    setIsSyncing(true);
    try {
      const nameToUse = (targetSheet ?? sheetNameInput).trim();
      const result = await fetchMonthlyRoster(nameToUse);
      setRosterResult(result);
    } finally {
      setIsLoading(false);
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    loadRoster();
  }, []);

  const rawRecords = rosterResult?.records ?? [];

  // 데이터에 포함된 연도 목록 추출
  const availableYears = useMemo(() => {
    const years = new Set<number>([2024, 2025, 2026]);
    rawRecords.forEach(r => {
      const hy = parseInt((r.hireDate || '').slice(0, 4), 10);
      if (hy >= 2020 && hy <= 2030) years.add(hy);
      const ry = parseInt((r.resignationDate || '').slice(0, 4), 10);
      if (ry >= 2020 && ry <= 2030) years.add(ry);
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [rawRecords]);

  // 필터링된 레코드
  const filteredRecords = useMemo(() => {
    return rawRecords.filter(r => {
      if (excludeSystemAccounts && r.isSystemAccount) return false;
      if (!includeStores && r.isStore) return false;
      if (!includePartTime && r.isPartTime) return false;
      return true;
    });
  }, [rawRecords, excludeSystemAccounts, includeStores, includePartTime]);

  // 선택 연도 1~12월 스냅샷
  const yearlySnapshots = useMemo(
    () => computeYearlySnapshots(filteredRecords, selectedYear),
    [filteredRecords, selectedYear]
  );

  const currentSnapshot = yearlySnapshots[selectedMonth - 1];

  // 차트 데이터
  const chartData = useMemo(
    () =>
      yearlySnapshots.map(s => ({
        month: s.month,
        label: s.label,
        재직자: s.endActive.length,
        입사자: s.hired.length,
        퇴사자: s.resigned.length,
      })),
    [yearlySnapshots]
  );

  // 고용형태별 집계 (당월말 재직자 기준)
  const workGroupSummary = useMemo(() => {
    const counts: Record<string, number> = {};
    (currentSnapshot?.endActive ?? []).forEach(r => {
      const key = r.workGroup || (r.isPartTime ? '일용직(PT)' : '미지정');
      counts[key] = (counts[key] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [currentSnapshot]);

  // 조직도 그룹핑 (HQ -> Department -> { active, hired, resigned, sameMonthCodes })
  const orgTreeData = useMemo(() => {
    if (!currentSnapshot) return [];

    const hiredSet = new Set<string>(currentSnapshot.hired.map(r => r.empCode));
    const resignedSet = new Set<string>(currentSnapshot.resigned.map(r => r.empCode));
    const sameMonthSet = new Set<string>(currentSnapshot.sameMonthJoinAndLeave.map(r => r.empCode));

    type DeptNode = {
      department: string;
      hq: string;
      active: MonthlyRosterRecord[];
      hired: MonthlyRosterRecord[];
      resigned: MonthlyRosterRecord[];
      sameMonthSet: Set<string>;
      hiredSet: Set<string>;
      resignedSet: Set<string>;
      prevCount: number;
    };

    const deptMap = new Map<string, DeptNode>();
    const ensureDept = (dept: string, hq: string): DeptNode => {
      const key = `${hq}::${dept}`;
      let node = deptMap.get(key);
      if (!node) {
        node = {
          department: dept || '미지정',
          hq,
          active: [],
          hired: [],
          resigned: [],
          sameMonthSet,
          hiredSet,
          resignedSet,
          prevCount: 0,
        };
        deptMap.set(key, node);
      }
      return node;
    };

    currentSnapshot.prevEndActive.forEach(r => {
      ensureDept(r.department, r.hq).prevCount += 1;
    });
    currentSnapshot.endActive.forEach(r => {
      ensureDept(r.department, r.hq).active.push(r);
    });
    currentSnapshot.hired.forEach(r => {
      ensureDept(r.department, r.hq).hired.push(r);
    });
    currentSnapshot.resigned.forEach(r => {
      ensureDept(r.department, r.hq).resigned.push(r);
    });

    // HQ별 정리
    const hqGroups = HQ_ORDER.map(hq => {
      const deptOrder = HQ_DEPARTMENT_ORDER[hq] || [];
      let depts = Array.from(deptMap.values()).filter(d => d.hq === hq);

      // 해당 월에 재직/입사/퇴사 모두 0인 부서는 제외
      depts = depts.filter(d => d.active.length > 0 || d.hired.length > 0 || d.resigned.length > 0);
      if (onlyChangedDepts) {
        depts = depts.filter(d => d.hired.length > 0 || d.resigned.length > 0);
      }

      depts.sort((a, b) => {
        const ia = deptOrder.indexOf(a.department);
        const ib = deptOrder.indexOf(b.department);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return a.department.localeCompare(b.department, 'ko');
      });

      depts.forEach(d => {
        d.active.sort(sortByRankAndName);
        d.hired.sort(sortByRankAndName);
        d.resigned.sort(sortByRankAndName);
      });

      const activeCount = depts.reduce((s, d) => s + d.active.length, 0);
      const hiredCount = depts.reduce((s, d) => s + d.hired.length, 0);
      const resignedCount = depts.reduce((s, d) => s + d.resigned.length, 0);
      const prevCount = depts.reduce((s, d) => s + d.prevCount, 0);

      return {
        hq,
        depts,
        activeCount,
        hiredCount,
        resignedCount,
        prevCount,
      };
    }).filter(g => g.depts.length > 0);

    return hqGroups;
  }, [currentSnapshot, onlyChangedDepts]);

  // 선택 가능한 부서 목록 (상세 테이블 필터용)
  const departmentOptions = useMemo(() => {
    const set = new Set<string>();
    orgTreeData.forEach(g => g.depts.forEach(d => set.add(d.department)));
    return Array.from(set);
  }, [orgTreeData]);

  // 상세 테이블 목록
  const detailRows = useMemo(() => {
    if (!currentSnapshot) return [];
    let base: MonthlyRosterRecord[] = [];
    if (detailTab === 'hired') base = currentSnapshot.hired;
    else if (detailTab === 'resigned') base = currentSnapshot.resigned;
    else base = currentSnapshot.endActive;

    return base
      .filter(r => {
        if (selectedDepartment !== 'all' && r.department !== selectedDepartment) return false;
        if (searchTerm.trim()) {
          const q = searchTerm.trim().toLowerCase();
          return (
            r.name.toLowerCase().includes(q) ||
            r.empCode.toLowerCase().includes(q) ||
            r.department.toLowerCase().includes(q) ||
            r.hq.toLowerCase().includes(q) ||
            r.rank.toLowerCase().includes(q) ||
            r.workGroup.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (detailTab === 'hired') return b.hireDate.localeCompare(a.hireDate);
        if (detailTab === 'resigned') return b.resignationDate.localeCompare(a.resignationDate);
        const hqDiff = HQ_ORDER.indexOf(a.hq as any) - HQ_ORDER.indexOf(b.hq as any);
        if (hqDiff !== 0) return hqDiff;
        if (a.department !== b.department) return a.department.localeCompare(b.department, 'ko');
        return sortByRankAndName(a, b);
      });
  }, [currentSnapshot, detailTab, selectedDepartment, searchTerm]);

  // 데이터 정합성 점검 리포트
  const qualityReport = useMemo(() => analyzeRosterDataQuality(rawRecords), [rawRecords]);
  const totalQualityAlerts =
    qualityReport.systemAccounts.length +
    qualityReport.missingWorkGroup.length +
    qualityReport.invalidDates.length;

  const handleApplySheetName = () => {
    saveRosterSheetName(sheetNameInput);
    loadRoster(sheetNameInput);
    setShowSheetConfig(false);
  };

  if (isLoading || !currentSnapshot) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[360px] text-slate-500">
        <RefreshCcw className="animate-spin text-blue-500 mb-3" size={28} />
        <p className="text-sm font-medium">월별 재직자 현황 데이터를 불러오는 중...</p>
      </div>
    );
  }

  const execGroup = orgTreeData.find(g => g.hq === '임원실');
  const divisionGroups = orgTreeData.filter(g => g.hq !== '임원실');

  return (
    <div className="space-y-6">
      {/* 1. 구글시트 신규 시트 연동 상태 & 액션 바 */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3">
            <div
              className={cn(
                'p-2.5 rounded-xl border shrink-0',
                rosterResult?.source === 'google-sheet'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                  : 'bg-amber-50 border-amber-200 text-amber-600'
              )}
            >
              <FileSpreadsheet size={20} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  월별 재직자 현황 & 입·퇴사 조직도 검증
                </h2>
                <span
                  className={cn(
                    'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border',
                    rosterResult?.source === 'google-sheet'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border-amber-200'
                  )}
                >
                  <span
                    className={cn(
                      'w-1.5 h-1.5 rounded-full',
                      rosterResult?.source === 'google-sheet' ? 'bg-emerald-500' : 'bg-amber-500'
                    )}
                  />
                  {rosterResult?.source === 'google-sheet'
                    ? `구글시트 '${rosterResult.sheetName}' 실시간 연동`
                    : `첨부파일 기본 데이터 (${rawRecords.length}건)`}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {rosterResult?.source === 'google-sheet'
                  ? `구글시트 신규 시트(${rosterResult.sheetName})에서 ${rawRecords.length}건을 불러왔습니다. (동기화: ${rosterResult.syncedAt})`
                  : `구글시트에 신규 시트 '${rosterResult?.sheetName}' 탭을 만들고 첨부파일(또는 우측 CSV 다운로드)을 붙여넣으면 자동 연동됩니다.`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => downloadRosterTemplateCSV(sheetNameInput)}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-colors shadow-sm cursor-pointer"
              title="구글시트 신규 시트에 바로 가져올 수 있는 CSV 파일 다운로드"
            >
              <Download size={14} />
              <span>구글시트용 CSV 받기</span>
            </button>

            <a
              href={`https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold transition-colors"
            >
              <ExternalLink size={14} />
              <span>구글시트 열기</span>
            </a>

            <button
              type="button"
              onClick={() => setShowSheetConfig(v => !v)}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer',
                showSheetConfig
                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                  : 'bg-white hover:bg-slate-50 text-slate-600 border-slate-200'
              )}
            >
              <Settings2 size={14} />
              <span>시트명 설정</span>
            </button>

            <button
              type="button"
              disabled={isSyncing}
              onClick={() => loadRoster()}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCcw size={14} className={isSyncing ? 'animate-spin' : ''} />
              <span>시트 재연동</span>
            </button>
          </div>
        </div>

        {showSheetConfig && (
          <div className="mt-4 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center gap-3 bg-slate-50/70 p-3 rounded-xl">
            <div className="text-xs text-slate-600 font-medium">
              연동할 구글시트 신규 시트(탭) 이름:
            </div>
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <input
                type="text"
                value={sheetNameInput}
                onChange={e => setSheetNameInput(e.target.value)}
                placeholder="예: 월별재직현황"
                className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 outline-blue-500"
              />
              <button
                type="button"
                onClick={handleApplySheetName}
                className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold cursor-pointer"
              >
                저장 및 연동
              </button>
            </div>
            <span className="text-[11px] text-slate-400">
              필수 헤더: 사원코드, 사원명, 부서명, 입사일, 퇴사일
            </span>
          </div>
        )}
      </div>

      {/* 2. 연도 선택 + 집계 필터 + 1~12월 월별 스트립 */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* 연도 버튼 */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-slate-500 flex items-center gap-1 mr-1">
              <Calendar size={14} /> 조회 연도
            </span>
            {availableYears.map(yr => (
              <button
                key={yr}
                type="button"
                onClick={() => setSelectedYear(yr)}
                className={cn(
                  'px-3.5 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer',
                  selectedYear === yr
                    ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                )}
              >
                {yr}년
              </button>
            ))}
          </div>

          {/* 집계 범위 토글 */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-bold text-slate-400 mr-1">집계 범위:</span>
            <button
              type="button"
              onClick={() => setExcludeSystemAccounts(v => !v)}
              className={cn(
                'px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer',
                excludeSystemAccounts
                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                  : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
              )}
            >
              {excludeSystemAccounts ? '✓ ' : ''}공용/관리자 제외 ({qualityReport.systemAccounts.length}건)
            </button>
            <button
              type="button"
              onClick={() => setIncludeStores(v => !v)}
              className={cn(
                'px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer',
                includeStores
                  ? 'bg-orange-50 text-orange-700 border-orange-200'
                  : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
              )}
            >
              {includeStores ? '✓ ' : ''}직영점 포함
            </button>
            <button
              type="button"
              onClick={() => setIncludePartTime(v => !v)}
              className={cn(
                'px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer',
                includePartTime
                  ? 'bg-purple-50 text-purple-700 border-purple-200'
                  : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
              )}
            >
              {includePartTime ? '✓ ' : ''}일용직(PT) 포함
            </button>
          </div>
        </div>

        {/* 1~12월 월별 선택 카드 그리드 */}
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-12 gap-2">
          {yearlySnapshots.map(snap => {
            const isSelected = snap.month === selectedMonth;
            return (
              <button
                key={`${snap.year}-${snap.month}`}
                type="button"
                onClick={() => {
                  setSelectedMonth(snap.month);
                  setSelectedDepartment('all');
                }}
                className={cn(
                  'p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5',
                  isSelected
                    ? 'border-blue-600 bg-blue-50/80 ring-2 ring-blue-500/20 shadow-sm'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/80'
                )}
              >
                <div className="flex items-center justify-between w-full">
                  <span
                    className={cn(
                      'text-xs font-bold',
                      isSelected ? 'text-blue-700' : 'text-slate-600'
                    )}
                  >
                    {snap.month}월
                  </span>
                  <span
                    className={cn(
                      'text-[10px] font-bold tabular-nums',
                      snap.netChange > 0
                        ? 'text-blue-600'
                        : snap.netChange < 0
                        ? 'text-rose-600'
                        : 'text-slate-400'
                    )}
                  >
                    {snap.netChange > 0 ? `+${snap.netChange}` : snap.netChange === 0 ? '0' : snap.netChange}
                  </span>
                </div>

                <div
                  className={cn(
                    'text-base sm:text-lg font-extrabold tabular-nums leading-none',
                    isSelected ? 'text-blue-800' : 'text-slate-900'
                  )}
                >
                  {snap.endActive.length}
                  <span className="text-[10px] font-semibold text-slate-400 ml-0.5">명</span>
                </div>

                <div className="flex items-center gap-1 text-[10px] font-bold tabular-nums">
                  <span className={snap.hired.length > 0 ? 'text-blue-600' : 'text-slate-300'}>
                    +{snap.hired.length}
                  </span>
                  <span className="text-slate-300">/</span>
                  <span className={snap.resigned.length > 0 ? 'text-rose-600' : 'text-slate-300'}>
                    -{snap.resigned.length}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. 핵심 KPI 검산 바 (전월말 + 입사 - 퇴사 = 당월말) */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">전월말 재직</div>
          <div className="mt-1.5 flex items-baseline gap-1">
            <span className="text-2xl font-extrabold text-slate-700 tabular-nums">
              {currentSnapshot.prevEndActive.length}
            </span>
            <span className="text-xs font-semibold text-slate-400">명</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            {selectedMonth === 1 ? `${selectedYear - 1}년 12월 말` : `${selectedYear}년 ${selectedMonth - 1}월 말`}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setDetailTab('hired')}
          className={cn(
            'bg-white rounded-2xl border p-4 shadow-sm text-left transition-all cursor-pointer',
            detailTab === 'hired'
              ? 'border-blue-500 ring-2 ring-blue-500/15'
              : 'border-slate-200/80 hover:border-blue-300'
          )}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-blue-600">
            <span>당월 입사 (+)</span>
            <UserPlus size={15} />
          </div>
          <div className="mt-1.5 flex items-baseline gap-1">
            <span className="text-2xl font-extrabold text-blue-600 tabular-nums">
              +{currentSnapshot.hired.length}
            </span>
            <span className="text-xs font-semibold text-blue-400">명</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">클릭 시 입사자 명단 보기</div>
        </button>

        <button
          type="button"
          onClick={() => setDetailTab('resigned')}
          className={cn(
            'bg-white rounded-2xl border p-4 shadow-sm text-left transition-all cursor-pointer',
            detailTab === 'resigned'
              ? 'border-rose-500 ring-2 ring-rose-500/15'
              : 'border-slate-200/80 hover:border-rose-300'
          )}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-rose-600">
            <span>당월 퇴사 (-)</span>
            <UserMinus size={15} />
          </div>
          <div className="mt-1.5 flex items-baseline gap-1">
            <span className="text-2xl font-extrabold text-rose-600 tabular-nums">
              -{currentSnapshot.resigned.length}
            </span>
            <span className="text-xs font-semibold text-rose-400">명</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">클릭 시 퇴사자 명단 보기</div>
        </button>

        <button
          type="button"
          onClick={() => setDetailTab('active')}
          className={cn(
            'bg-slate-900 text-white rounded-2xl border border-slate-900 p-4 shadow-sm text-left transition-all cursor-pointer',
            detailTab === 'active' && 'ring-2 ring-blue-500/40'
          )}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
            <span>{selectedYear}년 {selectedMonth}월 말 재직</span>
            <Users size={15} className="text-blue-400" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold tabular-nums">
              {currentSnapshot.endActive.length}
            </span>
            <span className="text-xs font-semibold text-slate-400">명</span>
            <span
              className={cn(
                'text-xs font-bold px-1.5 py-0.5 rounded',
                currentSnapshot.netChange > 0
                  ? 'bg-blue-500/20 text-blue-300'
                  : currentSnapshot.netChange < 0
                  ? 'bg-rose-500/20 text-rose-300'
                  : 'bg-slate-700 text-slate-300'
              )}
            >
              {currentSnapshot.netChange > 0
                ? `+${currentSnapshot.netChange}`
                : currentSnapshot.netChange}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
            <CheckCircle2 size={12} />
            <span>
              {currentSnapshot.isFormulaBalanced
                ? `검산 일치 (${currentSnapshot.prevEndActive.length} + ${currentSnapshot.hired.length} - ${currentSnapshot.resigned.length})`
                : '검산 확인 필요'}
            </span>
          </div>
        </button>

        <div className="col-span-2 lg:col-span-1 bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 mb-2">고용형태 구성 (월말)</div>
          <div className="flex flex-wrap gap-1.5">
            {workGroupSummary.map(([group, cnt]) => (
              <span
                key={group}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-bold"
              >
                {group} <span className="text-blue-600 tabular-nums">{cnt}</span>
              </span>
            ))}
          </div>
          {currentSnapshot.sameMonthJoinAndLeave.length > 0 && (
            <div className="mt-2 text-[11px] text-purple-700 bg-purple-50 border border-purple-200 rounded-md px-2 py-1 font-semibold">
              당월 입·퇴사 동시: {currentSnapshot.sameMonthJoinAndLeave.map(r => r.name).join(', ')}
            </div>
          )}
        </div>
      </div>

      {/* 4. 연간 월별 재직자 & 입/퇴사 추이 차트 */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900">
              {selectedYear}년 월별 재직자 및 입·퇴사 추이
            </h3>
            <p className="text-xs text-slate-400">
              막대/지점을 클릭하면 해당 월의 조직도와 입·퇴사 명단으로 즉시 이동합니다.
            </p>
          </div>
        </div>
        <div className="h-[240px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={chartData}
              margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
              onClick={(state: any) => {
                if (state && state.activePayload && state.activePayload.length > 0) {
                  const m = state.activePayload[0].payload?.month;
                  if (typeof m === 'number') {
                    setSelectedMonth(m);
                    setSelectedDepartment('all');
                  }
                }
              }}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B', fontWeight: 600 }} />
              <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: '#94A3B8' }} />
              <Tooltip
                contentStyle={{
                  borderRadius: '10px',
                  border: '1px solid #E2E8F0',
                  boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar yAxisId="right" dataKey="입사자" fill="#3B82F6" radius={[4, 4, 0, 0]} barSize={14} />
              <Bar yAxisId="right" dataKey="퇴사자" fill="#F43F5E" radius={[4, 4, 0, 0]} barSize={14} />
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="재직자"
                stroke="#0F172A"
                strokeWidth={2.5}
                dot={{ r: 4, fill: '#0F172A' }}
                activeDot={{ r: 6, fill: '#2563EB' }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 5. 핵심: 월별 입·퇴사자 검증용 조직도 */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Building2 size={18} className="text-blue-600" />
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                {selectedYear}년 {selectedMonth}월 기준 조직도 (입·퇴사 대조 검증)
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              각 팀별 월말 재직 인원과 당월 <span className="text-blue-600 font-bold">입사자(+파랑)</span> ·{' '}
              <span className="text-rose-600 font-bold">퇴사자(-빨강)</span>를 조직도에서 바로 대조할 수 있습니다. 부서를 클릭하면 아래 명단이 필터링됩니다.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowMembersInOrg(v => !v)}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer',
                showMembersInOrg
                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              )}
            >
              {showMembersInOrg ? '✓ ' : ''}팀원 명단 펼치기
            </button>

            <button
              type="button"
              onClick={() => setOnlyChangedDepts(v => !v)}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer',
                onlyChangedDepts
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              )}
            >
              {onlyChangedDepts ? '✓ ' : ''}입·퇴사 변동 부서만 보기
            </button>

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setOrgViewMode('tree')}
                className={cn(
                  'px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer',
                  orgViewMode === 'tree' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                )}
              >
                조직도 뷰
              </button>
              <button
                type="button"
                onClick={() => setOrgViewMode('table')}
                className={cn(
                  'px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer',
                  orgViewMode === 'table' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                )}
              >
                부서 집계표
              </button>
            </div>
          </div>
        </div>

        {/* 범례 */}
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-500 bg-slate-50/70 px-3 py-2 rounded-xl border border-slate-100">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded bg-slate-200 border border-slate-300" />
            기존 재직
          </span>
          <span className="inline-flex items-center gap-1.5 text-blue-700">
            <span className="w-2.5 h-2.5 rounded bg-blue-100 border border-blue-400" />
            당월 입사 (재직 포함)
          </span>
          <span className="inline-flex items-center gap-1.5 text-rose-700">
            <span className="w-2.5 h-2.5 rounded bg-rose-100 border border-rose-400" />
            당월 퇴사 (월말 재직 제외)
          </span>
          <span className="inline-flex items-center gap-1.5 text-purple-700">
            <span className="w-2.5 h-2.5 rounded bg-purple-100 border border-purple-400" />
            당월 입사 후 당월 퇴사
          </span>
          {selectedDepartment !== 'all' && (
            <button
              type="button"
              onClick={() => setSelectedDepartment('all')}
              className="ml-auto text-blue-600 hover:underline font-bold cursor-pointer"
            >
              선택된 부서 해제 ({selectedDepartment}) ✕
            </button>
          )}
        </div>

        {orgViewMode === 'tree' ? (
          <div className="space-y-6">
            {/* 최상단: 임원실 */}
            {execGroup && (
              <div className="flex flex-col items-center">
                {execGroup.depts.map(dept => {
                  const isSelected = selectedDepartment === dept.department;
                  return (
                    <div
                      key={dept.department}
                      onClick={() =>
                        setSelectedDepartment(isSelected ? 'all' : dept.department)
                      }
                      className={cn(
                        'w-full max-w-2xl rounded-2xl border-2 p-4 cursor-pointer transition-all bg-amber-50/60',
                        isSelected
                          ? 'border-blue-600 ring-2 ring-blue-500/20 shadow-md'
                          : 'border-amber-300 hover:border-amber-400 shadow-sm'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-md bg-amber-400 text-slate-900 text-xs font-extrabold">
                            임원실
                          </span>
                          <span className="text-sm font-extrabold text-slate-900">
                            재직 {dept.active.length}명
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {dept.hired.length > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 text-[11px] font-bold">
                              +{dept.hired.length} 입사
                            </span>
                          )}
                          {dept.resigned.length > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[11px] font-bold">
                              -{dept.resigned.length} 퇴사
                            </span>
                          )}
                        </div>
                      </div>

                      {showMembersInOrg && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {dept.active.map(m => {
                            const isHired = dept.hiredSet.has(m.empCode);
                            return (
                              <span
                                key={m.empCode}
                                className={cn(
                                  'inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold border',
                                  isHired
                                    ? 'bg-blue-50 text-blue-800 border-blue-300'
                                    : 'bg-white text-slate-700 border-amber-200'
                                )}
                              >
                                <span>{m.name}</span>
                                <span className="text-[10px] text-slate-400">{m.rank}</span>
                                {isHired && (
                                  <span className="text-[9px] font-extrabold text-blue-600 bg-blue-100 px-1 rounded">
                                    입사
                                  </span>
                                )}
                              </span>
                            );
                          })}
                          {dept.resigned.map(m => (
                            <span
                              key={`res-${m.empCode}`}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold border bg-rose-50 text-rose-700 border-rose-300"
                            >
                              <span className="line-through">{m.name}</span>
                              <span className="text-[10px] opacity-75">{m.rank}</span>
                              <span className="text-[9px] font-extrabold bg-rose-200/80 px-1 rounded">
                                퇴사 {m.resignationDate.slice(5)}
                              </span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
                <div className="w-px h-6 bg-slate-300" />
              </div>
            )}

            {/* 본부별 조직도 컬럼 그리드 */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4 items-start">
              {divisionGroups.map(group => {
                const accent = getHqAccent(group.hq);
                return (
                  <div
                    key={group.hq}
                    className={cn(
                      'rounded-2xl border bg-slate-50/60 overflow-hidden flex flex-col',
                      accent.border
                    )}
                  >
                    {/* 본부 헤더 */}
                    <div className={cn('px-3.5 py-3 border-b', accent.headerBg)}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-extrabold truncate">{group.hq}</span>
                        <span className="text-xs font-extrabold bg-white/20 px-2 py-0.5 rounded-full tabular-nums">
                          {group.activeCount}명
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-1.5 text-[11px] font-bold opacity-95">
                        <span>전월 {group.prevCount}</span>
                        <span>·</span>
                        <span>입사 +{group.hiredCount}</span>
                        <span>·</span>
                        <span>퇴사 -{group.resignedCount}</span>
                      </div>
                    </div>

                    {/* 하위 팀/센터 카드 목록 */}
                    <div className="p-2.5 space-y-2.5">
                      {group.depts.map(dept => {
                        const isSelected = selectedDepartment === dept.department;
                        const hasChange = dept.hired.length > 0 || dept.resigned.length > 0;

                        return (
                          <div
                            key={dept.department}
                            onClick={() =>
                              setSelectedDepartment(isSelected ? 'all' : dept.department)
                            }
                            className={cn(
                              'rounded-xl border p-3 bg-white transition-all cursor-pointer',
                              isSelected
                                ? 'border-blue-600 ring-2 ring-blue-500/20 shadow-sm'
                                : hasChange
                                ? 'border-blue-200 hover:border-blue-400 shadow-xs'
                                : 'border-slate-200/80 hover:border-slate-300'
                            )}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-xs font-extrabold text-slate-800 truncate">
                                {dept.department}
                              </span>
                              <div className="flex items-center gap-1 shrink-0">
                                <span className="text-xs font-extrabold text-slate-900 tabular-nums">
                                  {dept.active.length}명
                                </span>
                                {dept.hired.length > 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 text-[10px] font-extrabold tabular-nums">
                                    +{dept.hired.length}
                                  </span>
                                )}
                                {dept.resigned.length > 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-extrabold tabular-nums">
                                    -{dept.resigned.length}
                                  </span>
                                )}
                              </div>
                            </div>

                            {showMembersInOrg && (
                              <div className="mt-2 pt-2 border-t border-slate-100 flex flex-wrap gap-1">
                                {/* 당월말 재직자 (당월 입사자는 파란 하이라이트) */}
                                {dept.active.map(m => {
                                  const isHired = dept.hiredSet.has(m.empCode);
                                  return (
                                    <span
                                      key={m.empCode}
                                      title={`${m.name} (${m.rank || '-'}) · 입사 ${m.hireDate}${m.workGroup ? ` · ${m.workGroup}` : ''}`}
                                      className={cn(
                                        'inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[11px] font-medium border',
                                        isHired
                                          ? 'bg-blue-50 text-blue-800 border-blue-300 font-bold'
                                          : 'bg-slate-50 text-slate-700 border-slate-200'
                                      )}
                                    >
                                      <span>{m.name}</span>
                                      {isHired && (
                                        <span className="text-[9px] text-blue-600 font-extrabold">
                                          입
                                        </span>
                                      )}
                                    </span>
                                  );
                                })}

                                {/* 당월 퇴사자 (빨간/보라 하이라이트) */}
                                {dept.resigned.map(m => {
                                  const isSameMonth = dept.sameMonthSet.has(m.empCode);
                                  return (
                                    <span
                                      key={`res-${m.empCode}`}
                                      title={`${m.name} (${m.rank || '-'}) · 입사 ${m.hireDate} / 퇴사 ${m.resignationDate}`}
                                      className={cn(
                                        'inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[11px] font-bold border',
                                        isSameMonth
                                          ? 'bg-purple-50 text-purple-700 border-purple-300'
                                          : 'bg-rose-50 text-rose-700 border-rose-300'
                                      )}
                                    >
                                      <span className="line-through">{m.name}</span>
                                      <span className="text-[9px] font-extrabold">
                                        {isSameMonth ? '입퇴' : '퇴'}
                                      </span>
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* 부서별 집계표 뷰 */
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs sm:text-sm border-collapse bg-white">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="px-4 py-3 text-left font-bold">본부</th>
                  <th className="px-4 py-3 text-left font-bold">부서/팀명</th>
                  <th className="px-4 py-3 text-right font-bold">전월말</th>
                  <th className="px-4 py-3 text-right font-bold text-blue-600">당월 입사</th>
                  <th className="px-4 py-3 text-right font-bold text-rose-600">당월 퇴사</th>
                  <th className="px-4 py-3 text-right font-bold text-slate-900">당월말 재직</th>
                  <th className="px-4 py-3 text-left font-bold">입·퇴사자 내역</th>
                </tr>
              </thead>
              <tbody>
                {orgTreeData.flatMap(g =>
                  g.depts.map(d => (
                    <tr
                      key={`${g.hq}-${d.department}`}
                      onClick={() =>
                        setSelectedDepartment(
                          selectedDepartment === d.department ? 'all' : d.department
                        )
                      }
                      className={cn(
                        'border-b border-slate-100 cursor-pointer transition-colors',
                        selectedDepartment === d.department
                          ? 'bg-blue-50/70'
                          : 'hover:bg-slate-50'
                      )}
                    >
                      <td className="px-4 py-2.5 font-semibold text-slate-500">{g.hq}</td>
                      <td className="px-4 py-2.5 font-bold text-slate-900">{d.department}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-500">
                        {d.prevCount}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums font-bold text-blue-600">
                        {d.hired.length > 0 ? `+${d.hired.length}` : '-'}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums font-bold text-rose-600">
                        {d.resigned.length > 0 ? `-${d.resigned.length}` : '-'}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums font-extrabold text-slate-900">
                        {d.active.length}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap gap-1">
                          {d.hired.map(m => (
                            <span
                              key={`th-${m.empCode}`}
                              className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-semibold"
                            >
                              +{m.name} ({m.hireDate.slice(5)})
                            </span>
                          ))}
                          {d.resigned.map(m => (
                            <span
                              key={`tr-${m.empCode}`}
                              className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-semibold"
                            >
                              -{m.name} ({m.resignationDate.slice(5)})
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 6. 당월 입사 / 퇴사 / 재직 상세 명단 테이블 */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setDetailTab('hired')}
              className={cn(
                'px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer',
                detailTab === 'hired'
                  ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              )}
            >
              당월 입사자 ({currentSnapshot.hired.length}명)
            </button>
            <button
              type="button"
              onClick={() => setDetailTab('resigned')}
              className={cn(
                'px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer',
                detailTab === 'resigned'
                  ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              )}
            >
              당월 퇴사자 ({currentSnapshot.resigned.length}명)
            </button>
            <button
              type="button"
              onClick={() => setDetailTab('active')}
              className={cn(
                'px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer',
                detailTab === 'active'
                  ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              )}
            >
              월말 재직자 전체 ({currentSnapshot.endActive.length}명)
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedDepartment}
              onChange={e => setSelectedDepartment(e.target.value)}
              className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 outline-blue-500 cursor-pointer"
            >
              <option value="all">전체 부서</option>
              {departmentOptions.map(dept => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="사원명, 사번, 부서, 직급 검색"
                className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs w-52 outline-blue-500 focus:bg-white"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm border-collapse bg-white">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 text-left">
                <th className="px-3 py-3 font-semibold whitespace-nowrap">사원코드</th>
                <th className="px-3 py-3 font-semibold whitespace-nowrap">사원명</th>
                <th className="px-3 py-3 font-semibold whitespace-nowrap">본부</th>
                <th className="px-3 py-3 font-semibold whitespace-nowrap">부서명</th>
                <th className="px-3 py-3 font-semibold whitespace-nowrap">직급명</th>
                <th className="px-3 py-3 font-semibold whitespace-nowrap">근무조명</th>
                <th className="px-3 py-3 font-semibold whitespace-nowrap">입사일</th>
                <th className="px-3 py-3 font-semibold whitespace-nowrap">퇴사일</th>
                <th className="px-3 py-3 font-semibold whitespace-nowrap text-center">성별</th>
              </tr>
            </thead>
            <tbody>
              {detailRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400 text-sm">
                    {selectedYear}년 {selectedMonth}월 조건에 해당하는 인원이 없습니다.
                  </td>
                </tr>
              ) : (
                detailRows.map(r => (
                  <tr
                    key={`${detailTab}-${r.empCode}`}
                    className="border-b border-slate-100 hover:bg-slate-50/70"
                  >
                    <td className="px-3 py-2.5 font-mono text-slate-500 whitespace-nowrap">
                      {r.empCode}
                    </td>
                    <td className="px-3 py-2.5 font-bold text-slate-900 whitespace-nowrap">
                      {r.name}
                    </td>
                    <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap">{r.hq}</td>
                    <td className="px-3 py-2.5 font-semibold text-slate-700 whitespace-nowrap">
                      {r.department}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">
                      {r.rank || '-'}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px] font-semibold">
                        {r.workGroup || (r.isPartTime ? '일용직(누락)' : '-')}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-blue-700 font-semibold whitespace-nowrap">
                      {r.hireDate}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-rose-600 font-semibold whitespace-nowrap">
                      {r.resignationDate || '-'}
                    </td>
                    <td className="px-3 py-2.5 text-center text-slate-500 whitespace-nowrap">
                      {r.gender || '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 7. 데이터 정합성 점검 리포트 (조직도 검수용) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <button
          type="button"
          onClick={() => setShowQualityPanel(v => !v)}
          className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-slate-50/70 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle size={18} className="text-amber-500" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                원본 파일 데이터 정합성 점검 리포트
              </h3>
              <p className="text-xs text-slate-500">
                공용/겸직 계정 {qualityReport.systemAccounts.length}건 · 근무조명 누락{' '}
                {qualityReport.missingWorkGroup.length}건 · 날짜 이상치{' '}
                {qualityReport.invalidDates.length}건 · 재입사/전환 이력{' '}
                {qualityReport.rehireOrTransfer.length}명
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-xs font-bold">
              점검 항목 {totalQualityAlerts}건
            </span>
            {showQualityPanel ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </div>
        </button>

        {showQualityPanel && (
          <div className="px-5 pb-5 pt-2 border-t border-slate-100 grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            <div className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/50 space-y-2">
              <div className="font-bold text-slate-800">
                1. 공용 / 겸직 / 관리자 계정 ({qualityReport.systemAccounts.length}건)
              </div>
              <p className="text-slate-500">
                상단 "공용/관리자 제외" 토글이 켜져 있으면 조직도 인원에서 자동 제외됩니다.
              </p>
              <div className="flex flex-wrap gap-1.5">
                {qualityReport.systemAccounts.map(r => (
                  <span
                    key={r.empCode}
                    className="px-2 py-1 rounded bg-white border border-slate-200 text-slate-700 font-medium"
                  >
                    {r.empCode} {r.name} ({r.department})
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-amber-200 p-3.5 bg-amber-50/40 space-y-2">
              <div className="font-bold text-amber-900">
                2. 근무조명 누락 ({qualityReport.missingWorkGroup.length}건) & 날짜 이상치 (
                {qualityReport.invalidDates.length}건)
              </div>
              <ul className="space-y-1 text-slate-700 list-disc pl-4">
                {qualityReport.missingWorkGroup.map(r => (
                  <li key={r.empCode}>
                    <span className="font-bold">{r.name}</span> ({r.empCode}, {r.department}): 근무조명
                    비어있음 (사번 패턴상 일용직 PT로 자동 분류)
                  </li>
                ))}
                {qualityReport.invalidDates.map((item, idx) => (
                  <li key={idx} className="text-rose-700 font-semibold">
                    {item.record.name} ({item.record.empCode}): {item.reason}
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-2 rounded-xl border border-blue-200 p-3.5 bg-blue-50/30 space-y-2">
              <div className="font-bold text-blue-900">
                3. 동일 주민번호 재입사 / 고용형태 전환 이력 ({qualityReport.rehireOrTransfer.length}명)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {qualityReport.rehireOrTransfer.map(group => (
                  <div
                    key={group.residentNumber}
                    className="bg-white border border-blue-100 rounded-lg p-2.5 space-y-1"
                  >
                    <div className="font-bold text-slate-800">{group.name}</div>
                    {group.records.map(r => (
                      <div key={r.empCode} className="text-[11px] text-slate-600 font-mono">
                        · {r.empCode} | {r.department} | {r.workGroup || '미지정'} | {r.hireDate} ~{' '}
                        {r.resignationDate || '재직중'}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
