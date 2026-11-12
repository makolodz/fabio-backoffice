"use client";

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
    <main className="flex flex-1 items-center justify-center p-6">
      <form onSubmit={submit} className="flex w-full max-w-sm flex-col gap-3">
        <h1 className="text-2xl font-semibold">Fabio — Back-office</h1>
        <p className="text-sm text-foreground/70">Connexion du fabmanager</p>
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
