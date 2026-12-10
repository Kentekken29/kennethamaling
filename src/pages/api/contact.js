import { Resend } from "resend";
import {
    CONTACT_FROM_EMAIL,
    CONTACT_TO_EMAIL,
    RESEND_API_KEY,
} from "astro:env/server";

export const prerender = false;

function respond(request, message, status, destination) {
    if (request.headers.get("accept")?.includes("application/json")) {
        return Response.json({ message }, { status });
    }

    return Response.redirect(new URL(destination, request.url), 303);
}

function getTextField(formData, name) {
    const value = formData.get(name);
    return typeof value === "string" ? value.trim() : "";
}

function escapeHtml(value) {
    return value
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}

export async function POST({ request }) {
    let formData;
    try {
        formData = await request.formData();
    } catch {
        return respond(request, "Please submit the contact form and try again.", 400, "/error");
    }

    if (getTextField(formData, "website")) {
        return respond(request, "Thanks for reaching out.", 200, "/thanks");
    }

    const name = getTextField(formData, "name");
    const email = getTextField(formData, "email");
    const message = getTextField(formData, "message");
    const emailLooksValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

    if (!name || name.length > 100 || !emailLooksValid || email.length > 254 || !message || message.length > 2000) {
        return respond(request, "Please check your name, email, and message, then try again.", 400, "/error");
    }

    const missingConfiguration = [
        !RESEND_API_KEY && "RESEND_API_KEY",
        !CONTACT_TO_EMAIL && "CONTACT_TO_EMAIL",
    ].filter(Boolean);

    if (missingConfiguration.length > 0) {
        console.error(`Contact form configuration is missing: ${missingConfiguration.join(", ")}.`);
        return respond(
            request,
            "Email isn't fully configured. Set RESEND_API_KEY and CONTACT_TO_EMAIL.",
            503,
            "/error",
        );
    }

    // Use this sender for testing; production should configure a verified domain sender.
    const fromEmail = CONTACT_FROM_EMAIL || "onboarding@resend.dev";
    const subjectName = name.replace(/[\r\n]+/g, " ");
    const safeName = escapeHtml(name);
    const safeUpperName = escapeHtml(name.toUpperCase());
    const safeEmail = escapeHtml(email);
    const safeMessage = escapeHtml(message);
    const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px 12px;background-color:#181b23;color:#c9d3ea;font-family:Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
      <tr>
        <td align="center">
          <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;background-color:#242833;border:1px solid #3b3e49;border-radius:20px;">
            <tr>
              <td style="padding:32px;">
                <p style="margin:0 0 12px;color:#ff8a65;font-size:12px;font-weight:bold;letter-spacing:2px;">${safeUpperName} / WEBSITE CONTACT</p>
                <h1 style="margin:0 0 28px;color:#ffffff;font-size:26px;line-height:1.3;">New contact message</h1>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td style="padding:0 0 16px;color:#98a3be;font-size:14px;">Name</td>
                    <td align="right" style="padding:0 0 16px;color:#ffffff;font-size:14px;font-weight:bold;">${safeName}</td>
                  </tr>
                  <tr>
                    <td style="padding:0 0 20px;color:#98a3be;font-size:14px;">Email</td>
                    <td align="right" style="padding:0 0 20px;color:#ff8a65;font-size:14px;">${safeEmail}</td>
                  </tr>
                </table>
                <p style="margin:0 0 10px;color:#98a3be;font-size:14px;font-weight:bold;">Message</p>
                <div style="padding:16px;background-color:#181b23;border:1px solid #3b3e49;border-radius:12px;color:#c9d3ea;font-size:15px;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere;">${safeMessage}</div>
                <p style="margin:24px 0 0;color:#ff8a65;font-size:14px;font-weight:bold;">Reply directly to this email to contact ${safeName}.</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
    const resend = new Resend(RESEND_API_KEY);
    let result;
    try {
        result = await resend.emails.send({
            from: `Website Contact <${fromEmail}>`,
            to: CONTACT_TO_EMAIL,
            replyTo: email,
            subject: `New website contact message from ${subjectName}`,
            text: `Name: ${name}\nEmail: ${email}\n\n${message}`,
            html,
        });
    } catch (error) {
        console.error("Resend request failed:", error);
        return respond(request, "Your message could not be sent right now. Please try again later.", 502, "/error");
    }

    if (result.error) {
        console.error("Resend failed to send the contact message:", result.error);
        return respond(
            request,
            "Resend couldn't deliver this message. Check that your sender domain is verified and the recipient is allowed.",
            502,
            "/error",
        );
    }

    return respond(request, "Thanks for reaching out! Your message has been sent.", 200, "/thanks");
}