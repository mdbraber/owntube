import { headers } from "next/headers";
import Link from "next/link";
import { LoginForm } from "@/components/auth/login-form";
import { variantAppOf } from "@/lib/native-app";

type LoginPageProps = {
  searchParams: Promise<{
    callbackUrl?: string | string[];
  }>;
};

function normalizeCallbackUrl(value: string | string[] | undefined): string {
  const raw = typeof value === "string" ? value : (value?.[0] ?? "");
  if (!raw.startsWith("/") || raw.startsWith("//")) return "/";
  return raw;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const sp = await searchParams;
  const callbackUrl = normalizeCallbackUrl(sp.callbackUrl);
  // In the Kids or Music app: that app's look and name, and a way back.
  const app = variantAppOf((await headers()).get("user-agent"));
  const look =
    app === "music"
      ? "music-app min-h-[100dvh] bg-[hsl(var(--background))] text-[hsl(var(--foreground))]"
      : app === "kids"
        ? "kids-root kids-font min-h-[100dvh] text-slate-900"
        : "";

  return (
    <main
      className={`ot-page ${look}`}
      style={
        app === "kids"
          ? ({ "--kids-accent": "#2E5FD8" } as React.CSSProperties)
          : undefined
      }
    >
      <div className="mx-auto flex w-full max-w-md flex-col gap-6 py-4 pt-[max(1rem,env(safe-area-inset-top))]">
        {app ? (
          <Link
            href={app === "kids" ? "/kids" : "/music"}
            className="self-start font-semibold text-sm underline-offset-4 hover:underline"
          >
            ← Cancel
          </Link>
        ) : null}
        <header className="space-y-2">
          <h1 className="text-3xl font-extrabold tracking-tight">
            {app === "kids"
              ? "Parents: sign in"
              : app === "music"
                ? "Sign in to OwnTube Music"
                : "Sign in"}
          </h1>
          <p className="text-sm text-[hsl(var(--muted-foreground))]">
            {app === "kids"
              ? "With your OwnTube account, to set up OwnTube Kids: a PIN, the age level and more."
              : app === "music"
                ? "With your OwnTube account: your library, liked songs and playlists."
                : "Use your owntube account to keep history and interactions private."}
          </p>
        </header>
        <LoginForm callbackUrl={callbackUrl} />
        <div className="space-y-1 text-sm text-[hsl(var(--muted-foreground))]">
          <p>
            No account yet?{" "}
            <Link
              className="font-medium text-[hsl(var(--primary))] underline-offset-4 hover:underline"
              href="/register"
            >
              Create one
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
