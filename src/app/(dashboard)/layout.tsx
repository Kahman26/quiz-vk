import { AppBar } from "@/components/app-bar";

// Группа (dashboard) не добавляет сегмент в URL, поэтому для типизации это "/"
export default function DashboardLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <AppBar />
      {children}
    </div>
  );
}
