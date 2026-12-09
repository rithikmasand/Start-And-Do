import { RankBadge } from "@/components/RankBadge";
import { workdayLabel, type RankState } from "@/lib/ranks";
import type { DailyProgress } from "@/lib/progress";

const STATUS = {
  open: "Today’s workday credit is still open",
  credited: "Today’s workday credit is secured",
  effort: "Today is protected by a Grace Pass",
};

export function RankHud({ rank, status }: { rank: RankState; status: DailyProgress["status"] }) {
  const workdays = workdayLabel(rank.workdays);
  return (
    <div className="rank-hud" aria-label={`${rank.name}, ${workdays}. ${STATUS[status]}.`} role="group">
      <RankBadge id={rank.id} size="sm" />
      <div className="rank-hud__text">
        <strong>{rank.name}</strong>
        <span>{workdays}</span>
      </div>
      <span className="rank-hud__status" data-status={status} title={STATUS[status]} aria-hidden="true" />
    </div>
  );
}
