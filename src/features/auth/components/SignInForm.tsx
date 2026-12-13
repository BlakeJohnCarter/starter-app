import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { passwordSchema } from "@domain/password.ts";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";

const schema = z.object({
  email: z.email("Enter a valid email"),
  password: passwordSchema,
});
export type SignInValues = z.infer<typeof schema>;

interface Props {
  mode: "sign-in" | "sign-up";
  pending: boolean;
  error?: string;
  onSubmit: (values: SignInValues) => void;
}

export function SignInForm({ mode, pending, error, onSubmit }: Props) {
  const { register, handleSubmit, formState } = useForm<SignInValues>({ resolver: zodResolver(schema) });
  const label = mode === "sign-in" ? "Sign in" : "Create account";
  return (
    <form className="space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
      <div className="space-y-1">
        <Label htmlFor="email">Email</Label>
        <Input id="email" type="email" autoComplete="email" {...register("email")} />
        <FieldError message={formState.errors.email?.message} />
      </div>
      <div className="space-y-1">
        <Label htmlFor="password">Password</Label>
        <Input id="password" type="password" autoComplete="current-password" {...register("password")} />
        <FieldError message={formState.errors.password?.message} />
      </div>
      <FieldError message={error} />
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Please wait…" : label}
      </Button>
    </form>
  );
}

function FieldError({ message }: { message?: string }) {
  return message ? <p role="alert" className="text-sm text-destructive">{message}</p> : null;
}
