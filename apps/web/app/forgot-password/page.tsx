import type { ReactNode } from "react";

import { ForgotPasswordForm } from "../../features/auth/forgot-password-form";

export const metadata = { title: "Recuperar contraseña" };

export default function ForgotPasswordPage(): ReactNode {
  return <ForgotPasswordForm />;
}
