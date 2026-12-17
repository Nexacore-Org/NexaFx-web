import {
  Home,
  Mail,
  CircleUserRound,
  TrendingUp,
  FileText,
  Code2,
  Download,
} from "lucide-react";
import type { NavItem } from "@/components/shared/sidebar-shell";

export const dashboardNavItems: NavItem[] = [
  { icon: Home, label: "Dashboard", href: "/dashboard" },
  { icon: Download, label: "Deposit", href: "/deposit" },
  { icon: Mail, label: "Transactions", href: "/transactions" },
  { icon: FileText, label: "Invoices", href: "/invoices" },
  { icon: TrendingUp, label: "Insights", href: "/insights" },
  { icon: Code2, label: "Developer API", href: "/developer" },
  { icon: CircleUserRound, label: "Settings", href: "/settings" },
];

export const dashboardRoutes = dashboardNavItems.map((item) => item.href);
import { DEVELOPER_ENABLED } from "@/lib/api/api-keys";
import { BENEFICIARIES_ENABLED } from "@/lib/api/beneficiaries";
import { SCHEDULES_ENABLED } from "@/lib/api/schedules";

export type NavIconKey =
  | "dashboard"
  | "convert"
  | "withdraw"
  | "transactions"
  | "notifications"
  | "beneficiaries"
  | "alerts"
  | "schedules"
  | "kyc"
  | "settings"
  | "developer";

export interface NavItem {
  key: NavIconKey;
  href: string;
  label: string;
  title: string;
  /** When set, the entry is only rendered while this resolves truthy. */
  enabled?: boolean;
}

/**
 * Single source of truth for the dashboard sidebar, the mobile bottom bar and
 * the topbar title. Every `href` must resolve to a real route; this is enforced
 * by `scripts/check-nav-routes.mjs`.
 *
 * Entries with `enabled === false` are filtered out of `navItems`, so a
 * feature-gated route (e.g. `/developer`) stays hidden until its flag is on.
 */
const allNavItems: NavItem[] = [
  {
    key: "dashboard",
    href: "/dashboard",
    label: "Dashboard",
    title: "Dashboard",
  },
  { key: "convert", href: "/convert", label: "Convert", title: "Convert" },
  {
    key: "withdraw",
    href: "/withdraw",
    label: "Withdraw",
    title: "Withdraw",
  },
  {
    key: "transactions",
    href: "/transactions",
    label: "Transactions",
    title: "Transactions",
  },
  {
    key: "notifications",
    href: "/notifications",
    label: "Notifications",
    title: "Notifications",
  },
  {
    key: "beneficiaries",
    href: "/beneficiaries",
    label: "Beneficiaries",
    title: "Beneficiaries",
    enabled: BENEFICIARIES_ENABLED,
  },
  {
    key: "alerts",
    href: "/alerts",
    label: "Alerts",
    title: "Alerts",
  },
  {
    key: "schedules",
    href: "/schedules",
    label: "Schedules",
    title: "Schedules",
    enabled: SCHEDULES_ENABLED,
  },
  {
    key: "kyc",
    href: "/kyc",
    label: "KYC",
    title: "KYC",
  },
  {
    key: "developer",
    href: "/developer",
    label: "Developer",
    title: "Developer",
    enabled: DEVELOPER_ENABLED,
  },
  { key: "settings", href: "/settings", label: "Settings", title: "Settings" },
];

export const navItems: NavItem[] = allNavItems.filter(
  (item) => item.enabled !== false,
);

/**
 * Returns true when `href` is the active route for `pathname`. Nested routes
 * stay active (e.g. `/transactions/123` keeps Transactions selected).
 */
export function isActivePath(pathname: string, href: string): boolean {
  if (pathname === href) return true;
  return pathname.startsWith(`${href}/`);
}

/**
 * Derives the topbar title from the current path, matching nested routes too.
 * Falls back to the app name when nothing matches.
 */
export function deriveTitle(pathname: string): string {
  const match = [...navItems]
    .sort((a, b) => b.href.length - a.href.length)
    .find((item) => isActivePath(pathname, item.href));
  return match?.title ?? "NexaFx";
}
