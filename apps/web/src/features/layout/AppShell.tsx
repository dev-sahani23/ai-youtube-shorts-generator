import { Outlet, NavLink, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Video,
  LayoutDashboard,
  PlusCircle,
  Film,
  Settings,
  LogOut,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import { YoutubeIcon } from "../../components/icons/YoutubeIcon.js";
import { useAuth } from "../auth/auth-context.js";
import { apiClient } from "../../lib/api-client.js";
import { queryKeys } from "../../lib/query-keys.js";
import { Button } from "../../components/ui/button.js";
import { Badge } from "../../components/ui/badge.js";
import { cn } from "../../lib/utils.js";
import type { YouTubeAccountDTO } from "@youtube-short/shared";

export function AppShell() {
  const { user, logout } = useAuth();

  const { data: ytData } = useQuery<{ account: YouTubeAccountDTO | null }>({
    queryKey: queryKeys.youtube.account(),
    queryFn: () => apiClient.get<{ account: YouTubeAccountDTO | null }>("/api/youtube/account"),
    staleTime: 1000 * 60,
  });

  const navItems = [
    { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { to: "/submit", label: "New Video", icon: PlusCircle },
    { to: "/videos", label: "Videos Library", icon: Film },
    { to: "/youtube", label: "YouTube Channel", icon: YoutubeIcon },
    { to: "/settings", label: "Settings", icon: Settings },
  ];

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-zinc-950 text-zinc-100">
      {/* Sidebar */}
      <aside className="w-64 border-r border-zinc-800 bg-zinc-900/60 flex flex-col justify-between shrink-0">
        <div>
          {/* Logo */}
          <div className="h-16 px-6 border-b border-zinc-800/80 flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-600 text-white shadow-md shadow-red-600/30">
              <Video className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-white leading-none">ShortsGen</div>
              <div className="text-[10px] text-zinc-400 font-mono mt-0.5">AI STUDIO</div>
            </div>
          </div>

          {/* Navigation */}
          <nav className="p-3 space-y-1">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors",
                    isActive
                      ? "bg-red-600/10 text-red-400 border border-red-600/20"
                      : "text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/50"
                  )
                }
              >
                <item.icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        {/* User Card */}
        <div className="p-3 border-t border-zinc-800/80">
          <div className="flex items-center justify-between p-2 rounded-lg bg-zinc-900 border border-zinc-800">
            <div className="min-w-0 pr-2">
              <div className="text-xs font-medium text-white truncate">{user?.email}</div>
              <div className="text-[11px] text-zinc-400 truncate">Role: {user?.role || "USER"}</div>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-zinc-400 hover:text-red-400 shrink-0"
              onClick={() => logout()}
              title="Sign Out"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Header */}
        <header className="h-16 border-b border-zinc-800 bg-zinc-900/40 backdrop-blur-sm px-6 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <span className="text-xs text-zinc-400 font-medium">Workspace</span>
            <span className="text-zinc-600">/</span>
            <span className="text-xs font-semibold text-zinc-200">Default Project</span>
          </div>

          <div className="flex items-center gap-4">
            {/* YouTube Account Status Pill */}
            {ytData?.account ? (
              ytData.account.needsReauth ? (
                <Link to="/youtube">
                  <Badge variant="warning" className="flex items-center gap-1.5 py-1 px-2.5 cursor-pointer">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                    <span>YouTube Reauth Required</span>
                  </Badge>
                </Link>
              ) : (
                <Link to="/youtube">
                  <Badge variant="success" className="flex items-center gap-1.5 py-1 px-2.5 cursor-pointer">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="max-w-[140px] truncate">{ytData.account.channelTitle || "YouTube Connected"}</span>
                  </Badge>
                </Link>
              )
            ) : (
              <Link to="/youtube">
                <Badge variant="outline" className="flex items-center gap-1.5 py-1 px-2.5 text-zinc-400 hover:text-zinc-200 cursor-pointer">
                  <YoutubeIcon className="h-3.5 w-3.5 text-zinc-400" />
                  <span>Connect Channel</span>
                </Badge>
              </Link>
            )}

            <Link to="/submit">
              <Button size="sm" className="bg-red-600 hover:bg-red-700 text-white gap-1.5">
                <PlusCircle className="h-3.5 w-3.5" />
                <span>New Short</span>
              </Button>
            </Link>
          </div>
        </header>

        {/* Scrollable Page Body */}
        <main className="flex-1 overflow-y-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
