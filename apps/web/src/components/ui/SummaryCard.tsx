import type { ReactNode } from "react";

type SummaryTone = "sleep" | "feeding" | "diaper" | "activity" | "neutral";

interface SummaryCardProps {
  tone: SummaryTone;
  icon: ReactNode;
  label: string;
  value: string;
  helper?: string;
}

const TONE_CLASSES: Record<
  SummaryTone,
  { card: string; iconBg: string; iconText: string }
> = {
  sleep: {
    card: "border-[#DDD6FE] bg-[#F5F3FF]",
    iconBg: "bg-[#EDE9FE]",
    iconText: "text-[#7C3AED]",
  },
  feeding: {
    card: "border-[#FECDD3] bg-[#FFF1F2]",
    iconBg: "bg-[#FFE4E6]",
    iconText: "text-[#E11D48]",
  },
  diaper: {
    card: "border-[#BAE6FD] bg-[#F0F9FF]",
    iconBg: "bg-[#E0F2FE]",
    iconText: "text-[#0284C7]",
  },
  activity: {
    card: "border-[#FEF08A] bg-[#FEFCE8]",
    iconBg: "bg-[#FEF9C3]",
    iconText: "text-[#A16207]",
  },
  neutral: {
    card: "border-[#E2E8F0] bg-[#F8FAFC]",
    iconBg: "bg-white",
    iconText: "text-[#172554]",
  },
};

export function SummaryCard({
  tone,
  icon,
  label,
  value,
  helper,
}: SummaryCardProps) {
  const style = TONE_CLASSES[tone];
  return (
    <div className={`min-w-0 rounded-[20px] border p-3.5 ${style.card}`}>
      <div className="flex items-center gap-2">
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${style.iconBg} ${style.iconText}`}
        >
          {icon}
        </span>
        <dt className="min-w-0 truncate text-[11px] font-bold uppercase tracking-wide text-[#64748B]">
          {label}
        </dt>
      </div>
      <dd className="mt-2 text-base font-extrabold leading-tight tabular-nums text-[#172554]">
        {value}
      </dd>
      {helper && (
        <p className="mt-1 line-clamp-2 text-[11px] leading-snug font-medium text-[#64748B]">
          {helper}
        </p>
      )}
    </div>
  );
}
