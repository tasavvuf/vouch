import { Suspense, type ReactNode } from "react";

import { AppShell } from "@/components/workspace/app-shell";
import {
  WorkspaceProvider,
  WorkspaceSplash,
} from "@/components/workspace/workspace-provider";

// The workspace is a client-rendered application shell that resolves the demo
// session and requests after mount, so navigations are intentionally not
// validated as instant static shells.
export const instant = false;

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<WorkspaceSplash />}>
      <WorkspaceProvider>
        <AppShell>{children}</AppShell>
      </WorkspaceProvider>
    </Suspense>
  );
}
