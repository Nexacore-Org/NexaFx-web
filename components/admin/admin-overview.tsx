"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  getAdminOverviewMetric,
  type AdminOverviewMetricKey,
} from "@/lib/api/admin";

interface OverviewCard {
  key: AdminOverviewMetricKey;
  label: string;
  href: string;
}

export const OVERVIEW_CARDS: OverviewCard[] = [
  { key: "users", label: "Users", href: "/admin/users" },
  { key: "transactionsToday", label: "Transactions today", href: "/admin/transactions" },
  { key: "openDisputes", label: "Open disputes", href: "/admin/disputes" },
  { key: "pendingKyc", label: "Pending KYC", href: "/admin/kyc" },
];

const numberFormat = new Intl.NumberFormat("en-NG");

function MetricCard({ card }: { card: OverviewCard }) {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["admin", "overview", card.key],
    queryFn: () => getAdminOverviewMetric(card.key),
  });

  let body: React.ReactNode;
  if (isPending) {
    body = (
      <p role="status" aria-busy="true" className="text-sm text-muted-foreground">
        Loading…
      </p>
    );
  } else if (isError) {
    body = (
      <div role="alert" className="space-y-2 text-sm">
        <p>Could not load {card.label.toLowerCase()}.</p>
        <button
          type="button"
          onClick={() => refetch()}
          className="rounded-md border px-3 py-1.5"
        >
          Retry
        </button>
      </div>
    );
  } else if (data.value === null) {
    body = <p className="text-sm text-muted-foreground">Unavailable</p>;
  } else {
    body = <p className="text-3xl font-semibold">{numberFormat.format(data.value)}</p>;
  }

  return (
    <li className="flex flex-col gap-3 rounded-lg border p-4" data-testid={`overview-${card.key}`}>
      <h2 className="text-sm font-medium text-muted-foreground">{card.label}</h2>
      {body}
      <Link href={card.href} className="mt-auto text-sm underline underline-offset-4">
        View {card.label.toLowerCase()}
        <span className="sr-only"> in admin</span>
      </Link>
    </li>
  );
}

export default function AdminOverview() {
  return (
    <ul className="grid w-full gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Platform overview">
      {OVERVIEW_CARDS.map((card) => (
        <MetricCard key={card.key} card={card} />
      ))}
    </ul>
  );
}
