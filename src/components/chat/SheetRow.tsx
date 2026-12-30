"use client";

import { Copy } from "lucide-react";
import { cx } from "@/components/ui";

export function SheetRow({
  icon: Icon,
  label,
  onClick,
  danger,
}: {
  icon: typeof Copy;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={cx(
        "flex w-full items-center gap-3.5 border-b border-card-edge/40 px-4 py-3.5 text-left text-[15px] font-semibold last:border-b-0 active:bg-card",
        danger && "text-danger",
      )}
    >
      <Icon size={19} className={danger ? "" : "text-mess"} /> {label}
    </button>
  );
}
