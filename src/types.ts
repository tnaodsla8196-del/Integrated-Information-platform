export type Rank = 'CEO' | '이사' | '리드' | '매니저' | '시니어' | '주니어';
export type EmploymentStatus = '재직' | '휴직' | '퇴직';
export type Gender = '남' | '여';
export type EmploymentType = '상용직' | '계약직' | '파견직';
export type ProbationStatus = '수습' | '수습종료' | '수습없음';

export interface LeaveRecord {
  period: string;
  startDate: string;
  endDate: string;
  days: number;
  category: string;
  type: string;
  status: string;
  reason?: string;
}

export interface Employee {
  id: string;
  name: string;
  hq: string; // 본부
  team: string; // 팀명
  rank: string; // 직급 (flexible string for different ranks)
  hireDate: string;
  resignationDate?: string;
  status: EmploymentStatus;
  gender: Gender;
  employmentType: EmploymentType;
  totalLeave?: number;
  usedLeave?: number;
  remainingLeave?: number;
  leaveRecords?: LeaveRecord[];
  duration?: string;
  residentNumber?: string;
  probationStatus?: ProbationStatus;
  promotionStatus?: '대상' | '제외' | '완료' | '미대상' | '승진' | string;
  yearsInRank?: string;
  remarksType?: '선택 없음' | '출산휴가' | '육아휴직' | '기타';
  remarksMemo?: string;
}

export interface HRKPI {
  month: string;
  turnoverRate: number;
  retentionRate: number;
  hiringSatisfaction: number;
}

export interface MonthlyRosterRecord {
  empCode: string;          // 사원코드
  name: string;             // 사원명
  residentNumber: string;   // 주민등록번호
  department: string;       // 부서명
  hq: string;               // 매핑된 본부명
  rank: string;             // 직급명
  hireDate: string;         // 입사일 (YYYY/MM/DD)
  resignationDate: string;  // 퇴사일 (YYYY/MM/DD 또는 빈값)
  duration: string;         // 재직기간
  groupHireDate: string;    // 그룹입사일
  workGroup: string;        // 근무조명 (상용직, 계약직, 파견직, 일용직(PT), 등)
  gender: string;           // 성별 (남, 여, 빈값)
  isSystemAccount: boolean; // 공용/겸직/관리자 계정 여부
  isStore: boolean;         // 직영점 여부
  isPartTime: boolean;      // 일용직(PT) 여부
}
