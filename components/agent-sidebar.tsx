"use client";

import { X } from "lucide-react";
import { AgentChat } from "@/components/agent-chat";
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  useSidebar,
} from "@/components/ui/sidebar";

export function AgentSidebar() {
  const { toggleSidebar } = useSidebar();
  return (
    <Sidebar side="right" collapsible="offcanvas">
      <SidebarHeader className="flex-row items-center justify-between">
        <div className="px-2 py-1.5 text-sm font-semibold">
          Ship It Shop Agent
        </div>
        <button
          type="button"
          className="grid size-9 place-items-center rounded-md hover:bg-muted"
          aria-label="Close shopping chat"
          onClick={toggleSidebar}
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </SidebarHeader>
      <SidebarContent className="overflow-hidden p-0">
        <AgentChat />
      </SidebarContent>
    </Sidebar>
  );
}
