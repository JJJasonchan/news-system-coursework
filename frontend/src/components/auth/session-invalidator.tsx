"use client";

import { useEffect, useRef } from "react";
import { sessionInvalidationPath } from "@/lib/auth/safe-return";

export function SessionInvalidator({ returnTo }: { returnTo: string }) {
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    void fetch(sessionInvalidationPath(returnTo), {
      method: "GET",
      redirect: "manual",
    }).catch(() => undefined);
  }, [returnTo]);

  return null;
}
