import { buildQuoteEmail, parseQuote } from "@/lib/quote";
import { CONTACT_EMAIL } from "@/lib/site";

// Sends a quote request to the team through Resend (https://resend.com).
// RESEND_API_KEY is required. QUOTE_TO is optional and overrides who receives the requests (default: CONTACT_EMAIL).
// QUOTE_FROM is optional: set it once your own domain is verified in Resend.
// Without a verified domain, Resend only delivers to the email address the Resend account was created with.
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }

  // Honeypot: people never see this field, so anything in it comes from a bot. Pretend it worked.
  if ((body as { website?: unknown } | null)?.website) return Response.json({ ok: true });

  const quote = parseQuote(body);
  if (!quote) return Response.json({ ok: false }, { status: 400 });

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error("Quote request not sent: RESEND_API_KEY is not set.");
    return Response.json({ ok: false }, { status: 500 });
  }

  const { subject, text } = buildQuoteEmail(quote);
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.QUOTE_FROM || "Tri-land Tours website <onboarding@resend.dev>",
        to: [process.env.QUOTE_TO || CONTACT_EMAIL],
        reply_to: quote.email,
        subject,
        text,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      console.error(`Quote request not sent: Resend answered ${res.status}`, await res.text());
      return Response.json({ ok: false }, { status: 502 });
    }
  } catch (error) {
    console.error("Quote request not sent: could not reach Resend.", error);
    return Response.json({ ok: false }, { status: 502 });
  }

  return Response.json({ ok: true });
}
