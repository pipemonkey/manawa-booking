"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLiffAuth } from "./LiffAuthProvider";

export function AppHeader() {
  const pathname = usePathname();
  const { admin, status } = useLiffAuth();

  const navItems = [
    { href: "/calculator", label: "คำนวณราคา & เช็ควันว่าง" },
    { href: "/admin", label: "ปฏิทิน & รายการจอง" },
    { href: "/templates", label: "Template ข้อความ" },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-[#C2A66E]/25 bg-[#132E25]/95 text-[#F5F3EE] shadow-md backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link
          href="/"
          className="group flex items-center gap-3 transition-opacity hover:opacity-90"
        >
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#C2A66E]/45 bg-gradient-to-br from-[#6B7A3B] to-[#4f5c29] font-display text-lg font-bold text-[#F5F3EE] shadow-inner">
            M
          </span>
          <div className="leading-tight">
            <div className="font-display text-xl font-semibold tracking-wide text-[#F5F3EE]">
              Manawa Lakeside
            </div>
            <div className="text-[11px] font-medium tracking-wider text-[#C2A66E] uppercase">
              Private Pool Villa • Admin
            </div>
          </div>
        </Link>

        <nav className="flex items-center gap-1.5 rounded-xl bg-[#0e231c]/70 p-1 ring-1 ring-white/10">
          {navItems.map((item) => {
            const active = pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 sm:text-sm ${
                  active
                    ? "bg-[#6B7A3B] text-white shadow-sm"
                    : "text-[#dde5e0] hover:bg-white/10 hover:text-white"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2 text-xs sm:flex">
          {status === "ready" && admin ? (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-medium ${
                admin.isDevBypass
                  ? "border-amber-400/35 bg-amber-400/15 text-amber-200"
                  : "border-emerald-400/35 bg-emerald-400/15 text-emerald-200"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  admin.isDevBypass ? "bg-amber-300" : "bg-emerald-300"
                }`}
              />
              {admin.isDevBypass ? "Local Dev Mode" : admin.displayName}
            </span>
          ) : status === "loading" ? (
            <span className="text-[#c8d4cd]">กำลังตรวจสอบสิทธิ์...</span>
          ) : (
            <span className="rounded-full border border-rose-400/30 bg-rose-500/20 px-3 py-1 text-rose-200">
              ไม่ได้เชื่อมต่อ
            </span>
          )}
        </div>
      </div>
    </header>
  );
}
