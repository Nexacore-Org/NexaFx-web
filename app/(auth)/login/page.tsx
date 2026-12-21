import { Suspense } from "react";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  // LoginForm reads the query string, which needs a boundary to prerender.
  return (
    <Suspense fallback={<div className="min-h-screen" aria-busy="true" />}>
      <LoginForm />
    </Suspense>
  );
}
