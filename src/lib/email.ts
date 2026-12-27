import "server-only";

type Email = { to: string; subject: string; text: string };

/**
 * On your computer, emails are printed in the terminal instead of being sent.
 * Before launch, replace the marked line with a call to a real email service.
 */
export async function sendEmail(email: Email): Promise<void> {
  if (process.env.NODE_ENV === "production" && process.env.EMAIL_TO_TERMINAL !== "true") {
    // Launch step: connect an email service (such as Resend or Postmark) here.
    throw new Error("No email service is connected yet. See README.md.");
  }
  console.log(
    `\n--- EMAIL (not really sent) ---\nTo: ${email.to}\nSubject: ${email.subject}\n\n${email.text}\n-------------------------------\n`,
  );
}
