"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** What belongs to the public site, and not to /admin. */
export function PublicOnly({ children }: { children: ReactNode }) {
  return usePathname() === "/admin" ? null : children;
}
