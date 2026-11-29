export type Mail = Readonly<{ to: string; subject: string; text: string }>;
export type Mailer = Readonly<{ send: (mail: Mail) => Promise<void> }>;

/** Sends through the Resend HTTP API (https://resend.com/docs/api-reference/emails/send-email). */
export function createResendMailer(apiKey: string, from: string, fetchImpl: typeof fetch = fetch): Mailer {
  return {
    async send(mail: Mail): Promise<void> {
      const response: Response = await fetchImpl("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [mail.to], subject: mail.subject, text: mail.text }),
      });
      if (!response.ok) throw new Error(`Resend rejected the e-mail (${response.status}): ${await response.text()}`);
    },
  };
}

/** Development fallback: prints the mail (including token links) to the log instead of sending it. */
export function createLogMailer(): Mailer {
  return { send: async (mail: Mail): Promise<void> => { console.log(`[mail] to=${mail.to} subject="${mail.subject}"\n${mail.text}\n`); } };
}

/** Test helper that records every mail. */
export function createMemoryMailer(): Mailer & Readonly<{ outbox: Mail[]; failNext: { value: boolean } }> {
  const outbox: Mail[] = [];
  const failNext = { value: false };
  return {
    outbox,
    failNext,
    send: async (mail: Mail): Promise<void> => {
      if (failNext.value) { failNext.value = false; throw new Error("simulated mail failure"); }
      outbox.push(mail);
    },
  };
}
