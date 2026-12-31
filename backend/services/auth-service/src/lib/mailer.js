import nodemailer from "nodemailer";

const MESSAGES = {
  verify_email: {
    subject: (code) => `Your PaperTrail verification code: ${code}`,
    intro: "Your PaperTrail verification code is",
    outro: "If you did not create an account, ignore this email."
  },
  reset_password: {
    subject: (code) => `Your PaperTrail password reset code: ${code}`,
    intro: "Your PaperTrail password reset code is",
    outro: "If you did not ask to reset your password, ignore this email and your password stays the same."
  }
};

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/**
 * Sends one-time codes by email through Gmail SMTP.
 * Set GMAIL_USER and GMAIL_APP_PASSWORD (a Google app password). Without them, development prints the
 * code in the log; production refuses to send so nothing is verified by accident.
 */
export function createMailer(env = process.env, logger = console) {
  const user = env.GMAIL_USER;
  const pass = env.GMAIL_APP_PASSWORD;
  const from = env.MAIL_FROM || (user ? `PaperTrail <${user}>` : "PaperTrail <no-reply@papertrail.local>");
  const transport = user && pass ? nodemailer.createTransport({ service: "gmail", auth: { user, pass } }) : null;

  return {
    configured: Boolean(transport),
    async sendCode({ to, name, code, minutes, purpose }) {
      const message = MESSAGES[purpose];
      if (!message) throw new Error(`Unknown mail purpose: ${purpose}`);
      if (!transport) {
        if (env.NODE_ENV === "production") throw new Error("Gmail is not configured (GMAIL_USER / GMAIL_APP_PASSWORD).");
        logger.warn(`[mailer disabled] ${purpose} code for ${to}: ${code}`);
        return;
      }
      await transport.sendMail({
        from,
        to,
        subject: message.subject(code),
        text: `Hello ${name},\n\n${message.intro} ${code}.\nIt expires in ${minutes} minutes. ${message.outro}\n\nPaperTrail`,
        html: `<div style="font-family:Arial,sans-serif;color:#1e2430;max-width:480px"><p>Hello ${escapeHtml(name)},</p><p>${message.intro}</p><p style="font-size:30px;letter-spacing:6px;font-weight:700;margin:12px 0">${code}</p><p>It expires in ${minutes} minutes. ${message.outro}</p><p style="color:#565b68">PaperTrail</p></div>`
      });
    }
  };
}
