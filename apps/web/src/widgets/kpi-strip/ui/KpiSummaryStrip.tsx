import { type InventoryMetrics, LOW_STOCK_THRESHOLD } from '@/entities/item';
import { KpiCard } from '@/shared/ui';
import './kpi-strip.css';

export interface KpiSummaryStripProps {
  companyName: string;
  metrics: InventoryMetrics;
  orderCount: number;
}

export function KpiSummaryStrip({ companyName, metrics, orderCount }: KpiSummaryStripProps) {
  return (
    <section className="kpi-grid" id="tour-kpi-strip" aria-label="핵심 지표 요약">
      <KpiCard label="관리 품목" value={`${metrics.itemCount}종`} subText={`${companyName} 전용`} />
      <KpiCard
        label="총 보유 재고"
        value={`${metrics.totalStock.toLocaleString('ko-KR')}개`}
        subText={`자산 약 ${Math.round(metrics.totalAssetValue / 10000).toLocaleString('ko-KR')}만원`}
      />
      <KpiCard
        label="재고 부족 주의"
        value={`${metrics.lowStockCount}건`}
        subText={`재고 ${LOW_STOCK_THRESHOLD}개 이하 품목`}
        warning={metrics.lowStockCount > 0}
      />
      <KpiCard label="진행 중인 주문" value={`${orderCount}건`} subText="실시간 재고 연동" />
    </section>
  );
}
