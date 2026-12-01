"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { api, useApi } from "@/lib/client/api";
import { btn, ErrorText } from "@/components/ui";

const links = [
  ["/machines", "Machines"],
  ["/terminal", "Terminal & capteurs"],
  ["/regles", "Règles"],
  ["/membres", "Membres"],
  ["/reservations", "Réservations"],
  ["/seuils", "Seuils & alertes"],
  ["/historique", "Historique"],
  ["/stocks", "Matières premières"],
  ["/resume", "Résumé du soir"],
] as const;

type Me = { displayName: string; role: string };

// Coque de l'espace fabmanager. Le contrôle d'accès réel est dans l'API (chaque route
// vérifie le rôle) ; ici on renvoie simplement vers la connexion si ce n'est pas un fabmanager.
export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: me, error } = useApi<Me>("/me");

  const notManager = me !== null && me.role !== "fabmanager";
  useEffect(() => {
    if (notManager) router.replace("/login");
  }, [notManager, router]);
  if (notManager) return null;

  async function logout() {
    await api("/auth/logout", { method: "POST" });
    router.replace("/login");
  }

  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <nav className="flex shrink-0 flex-row flex-wrap items-center gap-1 border-b-[3px] border-ink bg-violet p-3 md:w-60 md:flex-col md:items-stretch md:border-b-0 md:border-r-[3px] md:p-4">
        <Link href="/machines" className="mr-2 inline-flex items-center gap-2 px-1 py-1 text-white no-underline md:mb-4">
          <Image src="/fabi.svg" alt="" width={36} height={36} unoptimized />
          <span className="text-2xl font-black tracking-tight">
            Fabio<span className="text-yellow">.</span>
          </span>
        </Link>
        {links.map(([href, label]) => (
          <Link
            key={href}
            href={href}
            aria-current={pathname === href ? "page" : undefined}
            className={`rounded-full border-2 px-3 py-1.5 text-sm font-bold no-underline ${
              pathname === href
                ? "border-ink bg-yellow text-ink"
                : "border-transparent text-white hover:border-white"
            }`}
          >
            {label}
          </Link>
        ))}
        <div className="mt-auto hidden flex-col gap-2 pt-6 md:flex">
          <span className="px-2 text-xs font-bold text-white/80">{me?.displayName}</span>
          <button onClick={logout} className={btn}>
            Se déconnecter
          </button>
        </div>
      </nav>
      <main className="min-w-0 flex-1 p-4 md:p-8">
        {error ? <ErrorText>{error}</ErrorText> : children}
      </main>
    </div>
  );
}
