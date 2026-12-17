"use client";

import { useSidebarStore } from "@/hooks/use-sidebar-store";
import { SidebarShell } from "@/components/shared/sidebar-shell";
import { dashboardNavItems } from "@/lib/navigation";

interface SidebarProps {
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export function Sidebar({ isCollapsed = false, onToggleCollapse }: SidebarProps) {
  const close = useSidebarStore((state) => state.close);

  return (
    <SidebarShell
      navItems={dashboardNavItems}
      isCollapsed={isCollapsed}
      onToggleCollapse={onToggleCollapse ?? (() => {})}
      onNavClick={close}
      variant="dashboard"
    />
  );
}
