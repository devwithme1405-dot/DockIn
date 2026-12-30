"use client";

import { ChevronRight, type LucideIcon } from "lucide-react";
import { ConnectApprover, ConnectCamu, ConnectLms } from "@/components/College";
import { cx } from "@/components/ui";
import { useCollege } from "@/lib/college";

export function CollegeCard() {
  const { native } = useCollege();
  if (!native) return null;
  return (
    <section className="space-y-2.5 pb-2" aria-label="College accounts">
      <ConnectCamu compact />
      <ConnectApprover compact />
      <ConnectLms compact />
    </section>
  );
}

export function ordinal(n: number): string {
  return n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : `${n}th`;
}

export function DetailRow({
  icon: Icon,
  label,
  value,
  onAdd,
}: {
  icon: LucideIcon;
  label: string;
  value?: string;
  onAdd?: () => void;
}) {
  return (
    <li className="flex items-center gap-3.5 border-b border-line py-3 last:border-b-0">
      <Icon size={22} className="shrink-0 text-accent" strokeWidth={1.9} />
      <span className="w-[76px] shrink-0 text-[15px] font-semibold">{label}</span>
      {value ? (
        <span className="min-w-0 flex-1 truncate text-right text-[15px]">{value}</span>
      ) : (
        <button onClick={onAdd} className="min-w-0 flex-1 text-right text-[14px] text-muted">
          Add
        </button>
      )}
    </li>
  );
}

export function MenuRow({
  icon: Icon,
  title,
  sub,
  alert,
  onClick,
}: {
  icon: LucideIcon;
  title: string;
  sub: string;
  alert?: boolean;
  onClick: () => void;
}) {
  return (
    <button onClick={onClick} className="lift flex w-full items-center gap-4 rounded-2xl bg-surface px-4 py-3.5 text-left active:scale-[0.99]">
      <span className="relative shrink-0 text-accent">
        <Icon size={26} strokeWidth={1.8} />
        {alert && <span className="absolute -top-0.5 -right-1 size-2.5 rounded-full bg-danger ring-2 ring-[var(--surface)]" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[16.5px] font-bold">{title}</span>
        <span className={cx("block truncate text-[13px]", alert ? "text-danger" : "text-muted")}>{sub}</span>
      </span>
      <ChevronRight size={20} className="shrink-0 text-muted" />
    </button>
  );
}
