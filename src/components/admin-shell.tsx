"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { api, useApi } from "@/lib/client/api";
import { btn } from "@/components/ui";

const links = [
  ["/machines", "Machines"],
  ["/membres", "Membres"],
  ["/reservations", "Réservations"],
  ["/seuils", "Seuils & alertes"],
  ["/historique", "Historique"],
  ["/stocks", "Stocks"],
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
      <nav className="flex shrink-0 flex-row flex-wrap gap-1 border-b border-foreground/15 p-3 md:w-56 md:flex-col md:border-b-0 md:border-r">
        <span className="px-2 py-1 text-lg font-semibold md:mb-3">Fabio</span>
        {links.map(([href, label]) => (
          <Link
            key={href}
            href={href}
            className={`rounded-md px-2 py-1.5 text-sm ${
              pathname === href ? "bg-foreground/10 font-medium" : "hover:bg-foreground/5"
            }`}
          >
            {label}
          </Link>
        ))}
        <div className="mt-auto hidden flex-col gap-2 pt-6 md:flex">
          <span className="px-2 text-xs text-foreground/60">{me?.displayName}</span>
          <button onClick={logout} className={btn}>
            Se déconnecter
          </button>
        </div>
      </nav>
      <main className="min-w-0 flex-1 p-4 md:p-8">
        {error ? <p className="text-red-600">{error}</p> : children}
      </main>
    </div>
  );
}
