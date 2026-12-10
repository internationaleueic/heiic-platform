// Vercel serverless function: forwards public HEIIC enquiries to the partnership inbox.
// Configure RESEND_API_KEY and HEIIC_FROM_EMAIL in Vercel Project Settings > Environment Variables.
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.HEIIC_FROM_EMAIL;
  if (!apiKey || !from) {
    return res.status(503).json({ error: "The enquiry email service is not configured yet. Please email inquire.heiic@gmail.com directly." });
  }
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    if (body.website) return res.status(200).json({ ok: true });
    for (const field of ["name", "email", "organisation", "type", "interest"]) {
      if (typeof body[field] !== "string" || !body[field].trim()) return res.status(400).json({ error: "Please complete all required fields." });
    }
    const email = body.email.trim();
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "Please enter a valid email address." });
    const clean = (value, max) => String(value || "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
    const organisation = clean(body.organisation, 180);
    const text = [
      "New HEIIC website partnership enquiry", "",
      "Name: " + clean(body.name, 120),
      "Email: " + email,
      "Organisation: " + organisation,
      "Organisation type: " + clean(body.type, 100),
      "Area of interest: " + clean(body.interest, 160), "",
      "Message:", clean(body.message, 4000) || "Not provided", "",
      "Submitted through https://heiic-platform.vercel.app"
    ].join("\n");
    const sent = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Authorization": "Bearer " + apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: ["inquire.heiic@gmail.com"], reply_to: email, subject: "HEIIC website enquiry — " + organisation, text })
    });
    const result = await sent.json().catch(() => ({}));
    if (!sent.ok) {
      console.error("HEIIC email provider error:", sent.status, result);
      return res.status(502).json({ error: "The email service could not deliver your enquiry. Please email inquire.heiic@gmail.com directly." });
    }
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error("HEIIC enquiry error:", error);
    return res.status(400).json({ error: "We could not process this enquiry. Please check the form and try again." });
  }
}
