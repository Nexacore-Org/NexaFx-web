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
