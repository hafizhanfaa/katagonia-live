"use client";

import { useEffect } from "react";
import { logError } from "@/lib/log-error";

/** Tombol yang macet tidak menampilkan halaman galat, jadi galatnya ditangkap di sini. */
export function ErrorWatch() {
  useEffect(() => {
    const failed = (e: ErrorEvent) => logError("script_error", e.error);
    const rejected = (e: PromiseRejectionEvent) => logError("script_error", e.reason);
    window.addEventListener("error", failed);
    window.addEventListener("unhandledrejection", rejected);
    return () => {
      window.removeEventListener("error", failed);
      window.removeEventListener("unhandledrejection", rejected);
    };
  }, []);
  return null;
}
