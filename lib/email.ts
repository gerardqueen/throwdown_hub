import "server-only";

const APP_URL = () => process.env.APP_URL ?? "http://localhost:3000";

export async function sendEmail(to: string, subject: string, bodyHtml: string) {
  const html = layout(subject, bodyHtml);
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.log(`\n[email:dev] To: ${to}\nSubject: ${subject}\n${bodyHtml.replace(/<[^>]+>/g, "")}\n`);
    return { ok: true, dev: true };
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM ?? "Throwdown Hub <events@throwdownhub.com>", to, subject, html }),
    });
    if (!res.ok) console.error("[email] send failed", res.status, await res.text());
    return { ok: res.ok };
  } catch (e) {
    console.error("[email] send error", e);
    return { ok: false };
  }
}

/** Escape text people typed (names, team names, judge notes) before it goes into an email's HTML. */
export function esc(v: unknown) {
  return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export function link(path: string, label: string) {
  return `<a href="${APP_URL()}${path}" style="display:inline-block;background:#FF5A1F;color:#0B0B0C;padding:12px 20px;font-weight:700;text-decoration:none;text-transform:uppercase;letter-spacing:.04em">${label}</a>`;
}

function layout(title: string, body: string) {
  return `<!doctype html><html><body style="margin:0;background:#0B0B0C;font-family:Arial,sans-serif;color:#F2F0EB">
  <div style="max-width:560px;margin:0 auto;padding:32px 24px">
    <div style="font-weight:900;letter-spacing:.08em;font-size:18px">THROWDOWN<span style="color:#FF5A1F">HUB</span></div>
    <h1 style="font-size:26px;text-transform:uppercase;margin:24px 0 12px">${title}</h1>
    <div style="font-size:15px;line-height:1.6;color:#D8D6D0">${body}</div>
    <p style="margin-top:40px;font-size:12px;color:#6E6C67">Sent by Throwdown Hub · ${APP_URL()}</p>
  </div></body></html>`;
}
