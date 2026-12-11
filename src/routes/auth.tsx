import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Wordmark } from "@/components/pp/ui";
import { bootstrapDemo } from "@/lib/admin.functions";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — PlanetPulse" },
      { name: "description", content: "Sign in to PlanetPulse ESG data and reporting." },
      { property: "og:title", content: "Sign in — PlanetPulse" },
      { property: "og:description", content: "Sign in to PlanetPulse ESG data and reporting." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

const DEMO = [
  ["Ruwan Jayasinghe", "Admin"], ["Nadeesha Perera", "ESG Head"], ["Kasun Wijeratne", "Data Owner, Kandy"], ["Malith Karunaratne", "Data Owner, all branches"],
  ["Shalini Rajapaksha", "Data Owner, HR"], ["Tharindu Silva", "Data Owner, Credit"], ["Iresha De Silva", "Data Owner, Compliance"], ["Sajith Bandara", "Data Owner, CSR"],
  ["Dilani Fernando", "Checker"], ["Chaminda Herath", "Checker"],
] as const;

function AuthPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const boot = useServerFn(bootstrapDemo);

  async function signIn(e?: React.FormEvent, em = email, pw = password) {
    e?.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: em, password: pw });
    setBusy(false);
    if (error) { toast.error("Sign-in failed. Check the email and password."); return; }
    navigate({ to: "/home", replace: true });
  }

  async function setup() {
    setBusy(true);
    try { const r = await boot(); toast.success(r.created ? `Created ${r.created} demo accounts` : "Demo accounts already exist"); }
    catch { toast.error("Could not create demo accounts"); }
    setBusy(false);
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-sidebar-gradient p-12 text-sidebar-foreground lg:flex">
        <Wordmark />
        <div>
          <h1 className="text-4xl font-bold leading-tight">ESG data, collected once.<br />Reported with confidence.</h1>
          <p className="mt-4 max-w-md text-sidebar-foreground/80">Guided quarterly entry for every branch and department, maker-checker approval, and core reports built only from approved data.</p>
        </div>
        <p className="text-xs text-sidebar-foreground/70">by IronOne · CBSL Direction No. 05 of 2022 · GRI 2021 · SLFRS S1/S2</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <Wordmark className="mb-8 text-primary lg:hidden" />
          <h2 className="text-2xl font-bold">Sign in</h2>
          <p className="mt-1 text-sm text-muted-foreground">Accounts are created by your Admin.</p>
          <form onSubmit={signIn} className="mt-6 space-y-4">
            <div className="space-y-1.5"><Label htmlFor="email">Email</Label><Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
            <div className="space-y-1.5"><Label htmlFor="password">Password</Label><Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
            <Button type="submit" className="w-full" disabled={busy}>Sign in</Button>
          </form>
          <div className="mt-8 rounded-lg border border-border bg-card p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Demo accounts (password PlanetPulse@2026)</p>
            <ul className="mt-2 space-y-1">
              {DEMO.map(([n, r]) => {
                const em = `${n.split(" ")[0]!.toLowerCase()}@planetpulse.demo`;
                return (
                  <li key={n}>
                    <button type="button" className="flex w-full justify-between rounded px-2 py-1 text-left text-sm hover:bg-muted" onClick={() => signIn(undefined, em, "PlanetPulse@2026")}>
                      <span className="font-medium">{n}</span><span className="text-muted-foreground">{r}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <Button variant="link" size="sm" className="mt-2 h-auto p-0 text-xs" onClick={setup} disabled={busy}>First time? Set up demo accounts</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
