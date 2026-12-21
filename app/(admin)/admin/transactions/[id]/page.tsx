import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdminTransaction, type AdminTransaction } from "@/lib/api/admin";
import { formatMoney } from "@/lib/currencies";
import { explorerUrl } from "@/lib/api/horizon";
import AdminDate from "@/components/admin/admin-date";
import type { ReactNode } from "react";

const PILL: Record<string, string> = {
  completed: "bg-green-100 text-green-800",
  pending: "bg-amber-100 text-amber-800",
  failed: "bg-red-100 text-red-800",
};

export default async function AdminTransactionDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { id } = await params;
  const filters = await searchParams;
  const tx = await getAdminTransaction(id);
  if (!tx) notFound();

  const back = new URLSearchParams(
    Object.entries(filters).filter((e): e is [string, string] => !!e[1]),
  ).toString();
  // #1396: the backend may include the on-chain hash.
  const hash = (tx as AdminTransaction & { hash?: string }).hash;
  const rows: [string, ReactNode][] = [
    ["Reference", tx.reference],
    ["Type", tx.type],
    ["Amount", formatMoney(tx.amount, tx.currency)],
    ["Status", <span key="s" className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${PILL[tx.status] ?? "bg-zinc-100 text-zinc-800"}`}>{tx.status}</span>],
    ["Counterparty", tx.counterparty ?? "-"],
    ["Created", <AdminDate key="c" value={tx.createdAt} withTime />],
    ["ID", tx.id],
    ...(hash ? [["On-chain", <a key="h" href={explorerUrl(hash)} target="_blank" rel="noopener noreferrer" className="underline">View on Stellar Expert</a>] as [string, ReactNode]] : []),
  ];

  return (
    <div className="space-y-6">
      <Link href={`/admin/transactions${back ? `?${back}` : ""}`} className="text-sm hover:underline">
        ← Back to transactions
      </Link>
      <h1 className="text-2xl font-semibold">Transaction {tx.reference}</h1>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-[10rem_1fr]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="font-medium text-muted-foreground">{label}</dt>
            <dd className="break-all">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
