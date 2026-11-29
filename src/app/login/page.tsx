"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client/api";
import { btnPrimary, ErrorText, input } from "@/components/ui";

export default function LoginPage() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      const res = await api<{ member: { role: string } }>("/auth/login", {
        method: "POST",
        json: { email: form.get("email"), password: form.get("password") },
      });
      if (res.member.role !== "fabmanager") {
        await api("/auth/logout", { method: "POST" });
        setError("Cet espace est réservé au fabmanager. Utilisez l'appli mobile.");
        return;
      }
      router.replace("/machines");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="relative flex flex-1 items-center justify-center overflow-hidden bg-violet p-6">
      {/* Les mêmes disques décoratifs que le hero de la landing. */}
      <div aria-hidden className="absolute -left-32 -top-36 h-96 w-96 rounded-full bg-pink" />
      <div aria-hidden className="absolute -bottom-28 right-[8%] h-72 w-72 rounded-full bg-yellow" />
      <form
        onSubmit={submit}
        className="relative z-10 flex w-full max-w-sm flex-col gap-3 rounded-[26px] border-[3px] border-ink bg-white p-6 shadow-[6px_6px_0_var(--ink)]"
      >
        <div className="flex items-center gap-3">
          <Image src="/fabi.svg" alt="" width={48} height={48} unoptimized />
          <h1 className="text-3xl font-black tracking-tight">
            Fabio<span className="text-violet">.</span>
          </h1>
        </div>
        <p className="text-sm font-bold text-ink/70">Connexion du fabmanager</p>
        <ErrorText>{error}</ErrorText>
        <input name="email" type="email" required placeholder="E-mail" autoComplete="username" className={input} />
        <input
          name="password"
          type="password"
          required
          placeholder="Mot de passe"
          autoComplete="current-password"
          className={input}
        />
        <button className={btnPrimary} disabled={busy}>
          {busy ? "Connexion…" : "Se connecter"}
        </button>
      </form>
    </main>
  );
}
