import { createFileRoute, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "PlanetPulse — ESG data and reporting" },
      { name: "description", content: "ESG data collection and core reports for licensed banks in Sri Lanka." },
      { property: "og:title", content: "PlanetPulse — ESG data and reporting" },
      { property: "og:description", content: "ESG data collection and core reports for licensed banks in Sri Lanka." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    throw redirect({ to: data.user ? "/home" : "/auth" });
  },
  component: () => null,
});
