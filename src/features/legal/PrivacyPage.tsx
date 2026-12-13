import { Link } from "react-router";

/**
 * Plain-language privacy notice (NZ Privacy Act 2020, IPP 3). A template: replace the bracketed
 * parts before launch. The operator's version of record lives in docs/privacy.md.
 */
export function PrivacyPage() {
  return (
    <main className="prose mx-auto max-w-2xl space-y-4 px-4 py-12 text-sm">
      <h1 className="text-2xl font-semibold">Privacy</h1>
      <p>[Company name] runs this app. This page says what we collect, why, who else handles it, and what you can do about it.</p>

      <h2 className="text-lg font-semibold">What we collect</h2>
      <ul className="list-disc pl-6">
        <li>Your email address and, if you add one, a display name. We need these to sign you in and to show your name to people you share a workspace with.</li>
        <li>What you put in the app: workspaces, notes and files.</li>
        <li>Records of membership changes and invitations (who, what, when), kept for security for 12 months.</li>
        <li>Technical logs (request time, status, a request id) for up to 7 days, and error reports if error tracking is switched on. These do not include your notes or files.</li>
      </ul>

      <h2 className="text-lg font-semibold">Who can see it</h2>
      <p>
        People in a workspace see its notes, files and members. An invitation shows the invitee the workspace name. Our support staff can read
        workspace names, members and notes to help you, but not your files. We do not sell your information or use it for advertising.
      </p>

      <h2 className="text-lg font-semibold">Who handles it for us</h2>
      <p>Supabase (database, sign-in, file storage), Vercel (web hosting), Resend (invitation email) and, if enabled, Sentry (error reports). Their servers may be outside New Zealand. [List regions.]</p>

      <h2 className="text-lg font-semibold">Your choices</h2>
      <ul className="list-disc pl-6">
        <li>Download everything we hold about you from <Link to="/account" className="underline">Account</Link>.</li>
        <li>Correct your details, or ask us to, at [contact email].</li>
        <li>Delete your account from the same page. Notes you wrote in shared workspaces stay with that workspace, without your name, because other people rely on them.</li>
        <li>If you are unhappy with how we handled a request, you can complain to the Office of the Privacy Commissioner.</li>
      </ul>

      <h2 className="text-lg font-semibold">If something goes wrong</h2>
      <p>If a privacy breach is likely to cause serious harm, we will tell you and the Privacy Commissioner as soon as we practicably can.</p>
      <p className="text-muted-foreground">Last updated: [date]. Contact: [privacy contact email].</p>
    </main>
  );
}
