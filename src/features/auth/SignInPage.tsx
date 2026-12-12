import { useState } from "react";
import { Navigate, useLocation, type Location } from "react-router";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { SignInForm, type SignInValues } from "./components/SignInForm";
import { useSignIn, useSignUp } from "./queries";
import { useSession } from "./session";

export function SignInPage() {
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in");
  const session = useSession();
  const from = (useLocation().state as { from?: Location } | null)?.from;
  const signIn = useSignIn();
  const signUp = useSignUp();
  const active = mode === "sign-in" ? signIn : signUp;

  if (session.status === "ready" && session.session) return <Navigate to={from ?? "/"} replace />;

  const submit = (values: SignInValues) => active.mutate(values);
  return (
    <main className="mx-auto mt-24 max-w-sm px-4">
      <Card>
        <CardHeader>
          <CardTitle>{mode === "sign-in" ? "Sign in" : "Create an account"}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <SignInForm mode={mode} pending={active.isPending} error={active.error?.message} onSubmit={submit} />
          <Button variant="link" className="w-full" onClick={() => setMode(mode === "sign-in" ? "sign-up" : "sign-in")}>
            {mode === "sign-in" ? "No account? Create one" : "Have an account? Sign in"}
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
