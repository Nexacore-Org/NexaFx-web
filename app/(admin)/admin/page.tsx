import type { Metadata } from "next";
import AdminOverview from "@/components/admin/admin-overview";

export const metadata: Metadata = {
  title: "Admin overview",
};

export default function AdminHomePage() {
  return (
    <div className="w-full space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">Admin overview</h1>
        <p className="text-sm text-muted-foreground">
          Platform health and pending work at a glance.
        </p>
      </div>
      <AdminOverview />
    </div>
  );
}
