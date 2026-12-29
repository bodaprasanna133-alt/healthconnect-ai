/**
 * SMS Delivery Service
 * Uses environment variables for provider credentials (Twilio or custom webhook).
 * Never hardcodes secrets and never exposes OTPs in production responses or logs.
 */

async function sendSms({ to, message, devOtp }) {
  const provider = String(process.env.SMS_PROVIDER || "").trim().toLowerCase();
  const isProd = process.env.NODE_ENV === "production";

  if (provider === "twilio") {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    const fromNumber = process.env.TWILIO_FROM_NUMBER;

    if (accountSid && authToken && fromNumber) {
      const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`;
      const auth = Buffer.from(`${accountSid}:${authToken}`).toString("base64");
      const body = new URLSearchParams({
        To: to,
        From: fromNumber,
        Body: message,
      });

      const res = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: body.toString(),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => "Twilio API error");
        throw new Error(`SMS delivery failed (${res.status}): ${errText}`);
      }

      return { sent: true, configured: true, provider: "twilio" };
    }
  }

  if (provider === "webhook" && process.env.SMS_WEBHOOK_URL) {
    const headers = { "Content-Type": "application/json" };
    if (process.env.SMS_WEBHOOK_TOKEN) {
      headers.Authorization = `Bearer ${process.env.SMS_WEBHOOK_TOKEN}`;
    }

    const res = await fetch(process.env.SMS_WEBHOOK_URL, {
      method: "POST",
      headers,
      body: JSON.stringify({ to, message }),
    });

    if (!res.ok) {
      throw new Error(`SMS webhook failed (${res.status})`);
    }

    return { sent: true, configured: true, provider: "webhook" };
  }

  if (isProd) {
    return {
      sent: false,
      configured: false,
      provider: "none",
      error: "SMS provider is not configured.",
    };
  }

  return {
    sent: false,
    configured: false,
    devMode: true,
    devOtp,
  };
}

module.exports = { sendSms };
