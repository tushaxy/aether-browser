import { ArrowDownLeft, ArrowUpRight, QrCode, Send } from "lucide-react";
import { type ReactNode } from "react";
import { BalanceReveal } from "./balance-reveal";
import { QuickActions, type QuickAction } from "./quick-actions";
import { SavingsGoal } from "./savings-goal";
import { TransactionFeed, type Transaction } from "./transaction-feed";

export interface WalletHomeProps {
  /** Shown as "Good evening, {name}". */
  name: string;
  balance: number;
  /** Newest first. Add to the start and the new row slides in. */
  transactions: Transaction[];
  /** Optional savings goal card. */
  goal?: { label: string; saved: number; goal: number };
  /** Replace the default actions (Add money, Send, Request, Scan). */
  actions?: QuickAction[];
  /** Called by the default actions with "add", "send", "request" or "scan". */
  onAction?: (id: string) => void | Promise<unknown>;
  /** Shown next to the greeting, e.g. an avatar or a bell. */
  trailing?: ReactNode;
  currency?: string;
  locale?: string;
  className?: string;
}

function greeting(d = new Date()) {
  const h = d.getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/**
 * A wallet's home screen assembled from Hop parts: a balance that stays
 * hidden until asked, the four things people do most, a savings goal and
 * recent activity where new payments slide in.
 */
export function WalletHome({ name, balance, transactions, goal, actions, onAction, trailing, currency = "₹", locale = "en-IN", className = "" }: WalletHomeProps) {
  const run = (id: string) => () => onAction?.(id);
  const defaults: QuickAction[] = [
    { id: "add", label: "Add money", icon: <ArrowDownLeft />, done: "Added", onSelect: run("add") },
    { id: "send", label: "Send", icon: <Send />, done: "Opening", onSelect: run("send") },
    { id: "request", label: "Request", icon: <ArrowUpRight />, done: "Opening", onSelect: run("request") },
    { id: "scan", label: "Scan", icon: <QrCode />, done: "Opening", onSelect: run("scan") },
  ];
  return (
    <div className={`flex flex-col gap-5 ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <p className="truncate text-[15px] font-medium text-[var(--hop-ink)]">
          {greeting()}, {name}
        </p>
        {trailing}
      </div>

      <div className="rounded-2xl bg-[var(--hop-mist)] p-4">
        <BalanceReveal amount={balance} currency={currency} locale={locale} label="Wallet balance" />
        <QuickActions className="mt-4 w-full justify-between" actions={actions ?? defaults} label="Wallet actions" />
      </div>

      {goal && (
        <div className="flex justify-center rounded-2xl p-4 ring-1 ring-[var(--hop-line)]">
          <SavingsGoal saved={goal.saved} goal={goal.goal} label={goal.label} size={136} currency={currency} locale={locale} />
        </div>
      )}

      <div>
        <p className="mb-1 text-[13px] font-medium text-[var(--hop-muted)]">Recent activity</p>
        <TransactionFeed items={transactions} max={4} currency={currency} locale={locale} />
      </div>
    </div>
  );
}
