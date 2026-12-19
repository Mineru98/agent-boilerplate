import { Badge } from '@repo/ui';

export interface AskUserResolvedCardProps {
  status: 'confirmed' | 'cancelled';
  title: string;
  confirmedSummary?: string;
}

export function AskUserResolvedCard({
  status,
  title,
  confirmedSummary,
}: AskUserResolvedCardProps) {
  if (status === 'cancelled') {
    return (
      <div className="tds-ask-card tds-ask-card--resolved">
        <div className="tds-ask-card__head">
          <Badge tone="neutral">취소됨</Badge>
          <span className="tds-caption">작업을 실행하지 않고 취소했습니다.</span>
        </div>
      </div>
    );
  }

  return (
    <div className="tds-ask-card tds-ask-card--resolved">
      <div className="tds-ask-card__head">
        <Badge tone="success">입력 확정됨</Badge>
        <span className="tds-caption">{title}</span>
      </div>
      {confirmedSummary ? <div className="tds-ask-card__summary">{confirmedSummary}</div> : null}
    </div>
  );
}
