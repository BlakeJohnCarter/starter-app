import { useId, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";

interface Props {
  pending: boolean;
  error?: string;
  onConfirm: () => void;
}

/** Typing DELETE is the confirmation: deletion cannot be undone. */
export function DeleteAccountForm({ pending, error, onConfirm }: Props) {
  const id = useId();
  const [typed, setTyped] = useState("");
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (typed === "DELETE") onConfirm();
      }}
    >
      <div className="space-y-1">
        <Label htmlFor={id}>Type DELETE to confirm</Label>
        <Input id={id} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" variant="destructive" disabled={typed !== "DELETE" || pending}>Delete my account</Button>
    </form>
  );
}
