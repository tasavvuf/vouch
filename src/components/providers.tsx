"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Toaster } from "sonner";

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
          mutations: {
            retry: 0,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <Toaster
        position="bottom-right"
        closeButton
        toastOptions={{
          style: {
            background: "#15181b",
            border: "1px solid rgba(255,255,255,0.12)",
            color: "#f2f0ea",
            borderRadius: "14px",
            boxShadow: "0 20px 50px rgba(0,0,0,0.45)",
            fontFamily: "var(--font-instrument-sans), sans-serif",
            fontSize: "13.5px",
            padding: "12px 14px",
          },
          classNames: {
            description: "text-[#8f9298]",
            actionButton: "!bg-[#d6f26b] !text-[#10130a]",
            cancelButton: "!bg-white/10 !text-[#f2f0ea]",
            closeButton:
              "!bg-[#15181b] !border-white/10 !text-[#8f9298] hover:!text-[#f2f0ea]",
          },
        }}
      />
    </QueryClientProvider>
  );
}
