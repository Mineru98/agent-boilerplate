import type { SpotlightStep } from './types';

export const TOUR_STORAGE_KEY = 'flowerp_spotlight_done_v1';

export const SPOTLIGHT_STEPS: readonly SpotlightStep[] = [
  {
    selector: '#tour-account-menu',
    title: '회사 및 계정 전환',
    description:
      '현재 로그인한 회사와 권한을 확인합니다. 메뉴를 열어 다른 회사나 역할 계정으로 전환하면 화면과 AI 명령어가 즉시 바뀝니다.',
  },
  {
    selector: '#tour-kpi-strip',
    title: '실시간 재고·주문 요약',
    description:
      '현재 회사의 관리 품목 수, 총 보유 재고, 재고 부족 주의 품목, 주문 건수를 한눈에 파악할 수 있습니다.',
  },
  {
    selector: '#tour-items-card',
    title: '품목 관리와 안전한 삭제',
    description:
      '품목 검색, 주문 생성, 재고 수정을 바로 처리합니다. 데이터 삭제는 안전을 위해 화면의 삭제 버튼에서만 직접 실행할 수 있습니다.',
  },
  {
    selector: '#tour-orders-card',
    title: '주문 현황 실시간 반영',
    description:
      '화면이나 AI 어시스턴트를 통해 접수된 주문이 기록되며 품목 재고도 자동으로 차감됩니다.',
  },
  {
    selector: '#tds-agent-fab-host',
    title: 'AI 어시스턴트와 / 슬래시 명령',
    description:
      '우측 하단 AI 어시스턴트를 열고 / 를 입력하면 현재 계정의 권한으로 실행 가능한 업무 명령만 자동으로 추천됩니다.',
  },
];
