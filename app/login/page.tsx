export const metadata = { title: "Sign in · Ai-CEO" };

const MESSAGES: Record<string, string> = {
  wrong: "That email and password don't match an invited account.",
  wait: "Too many tries. Wait 15 minutes and try again.",
  setup: "Sign-in isn't set up on the server yet.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;
  const message = typeof error === "string" ? MESSAGES[error] : undefined;
  const field = "w-full rounded-md border border-border bg-background px-3 py-2 text-base outline-none focus:ring-2 focus:ring-primary";

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 px-6 lg:-translate-x-30">
      <h1 className="text-2xl font-semibold">Sign in to Ai-CEO</h1>
      <form method="post" action="/api/auth/login" className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-sm">
          Email
          <input className={field} type="email" name="email" autoComplete="username" required maxLength={254} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Password
          <input className={field} type="password" name="password" autoComplete="current-password" required maxLength={200} />
        </label>
        {message ? (
          <p role="alert" className="text-sm text-primary">
            {message}
          </p>
        ) : null}
        <button type="submit" className="rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground">
          Sign in
        </button>
      </form>
      <p className="text-sm text-muted-foreground">Accounts are by invitation. Ask the owner to add you.</p>
    </main>
  );
}
