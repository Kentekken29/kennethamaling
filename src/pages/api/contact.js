import { Resend } from "resend";
import {
    CONTACT_FROM_EMAIL,
    CONTACT_TO_EMAIL,
    RESEND_API_KEY,
} from "astro:env/server";

export const prerender = false;

function jsonResponse(status, body) {
    return Response.json(body, { status });
}

function contactResponse(request, status, body, destination) {
    if (request.headers.get("accept")?.includes("text/html")) {
        return Response.redirect(new URL(destination, request.url), 303);
    }

    return jsonResponse(status, body);
}

function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function escapeHtml(value) {
    return value.replace(/[&<>"']/g, (character) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        "\"": "&quot;",
        "'": "&#39;",
    })[character]);
}

export async function POST({ request }) {
    const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
    let payload;

    if (contentType === "application/json") {
        try {
            payload = await request.json();
        } catch {
            return contactResponse(
                request,
                400,
                { success: false, message: "Please submit valid contact details." },
                "/error",
            );
        }
    } else if (
        contentType === "application/x-www-form-urlencoded"
        || contentType === "multipart/form-data"
    ) {
        try {
            const formData = await request.formData();
            payload = {
                name: formData.get("name"),
                email: formData.get("email"),
                message: formData.get("message"),
                website: formData.get("website"),
            };
        } catch {
            return contactResponse(
                request,
                400,
                { success: false, message: "Please submit valid contact details." },
                "/error",
            );
        }
    } else {
        return contactResponse(
            request,
            415,
            { success: false, message: "This form format is not supported." },
            "/error",
        );
    }

    if (!isRecord(payload)) {
        return contactResponse(
            request,
            400,
            { success: false, message: "Please submit valid contact details." },
            "/error",
        );
    }

    const name = typeof payload.name === "string" ? payload.name.trim() : "";
    const email = typeof payload.email === "string" ? payload.email.trim() : "";
    const message = typeof payload.message === "string" ? payload.message.trim() : "";
    const website = typeof payload.website === "string" ? payload.website.trim() : "";

    if (website) {
        return contactResponse(
            request,
            200,
            { success: true, message: "Thanks for reaching out." },
            "/thanks",
        );
    }

    if (
        !name
        || name.length > 120
        || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        || email.length > 254
        || !message
        || message.length > 5000
    ) {
        return contactResponse(
            request,
            400,
            { success: false, message: "Please enter a valid name, email, and message." },
            "/error",
        );
    }

    const missingConfiguration = [
        !RESEND_API_KEY && "RESEND_API_KEY",
        !CONTACT_TO_EMAIL && "CONTACT_TO_EMAIL",
    ].filter(Boolean);

    if (missingConfiguration.length > 0) {
        console.error(`Contact form configuration is missing: ${missingConfiguration.join(", ")}.`);
        return contactResponse(
            request,
            503,
            { success: false, message: "The contact form is not configured yet." },
            "/error",
        );
    }

    const fromEmail = CONTACT_FROM_EMAIL || "Website Contact <onboarding@resend.dev>";
    const subjectName = name.replace(/[\r\n]+/g, " ");
    const safeName = escapeHtml(name);
    const safeUpperName = escapeHtml(name.toUpperCase());
    const safeEmail = escapeHtml(email);
    const safeMessage = escapeHtml(message).replace(/\r\n|\r|\n/g, "<br>");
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

    try {
        const resend = new Resend(RESEND_API_KEY);
        const { error } = await resend.emails.send({
            from: fromEmail,
            to: CONTACT_TO_EMAIL,
            replyTo: email,
            subject: `New website contact message from ${subjectName}`,
            text: `Name: ${name}\nEmail: ${email}\n\n${message}`,
            html,
        });

        if (error) {
            console.error("Resend rejected a contact form submission:", error);
            return contactResponse(
                request,
                502,
                {
                    success: false,
                    message: "Resend rejected the email. Check that your sender address or domain is verified.",
                },
                "/error",
            );
        }
    } catch (error) {
        console.error("Resend failed to send a contact form submission:", error);
        return contactResponse(
            request,
            502,
            { success: false, message: "Could not connect to Resend. Check your API key and server connection." },
            "/error",
        );
    }

    return contactResponse(
        request,
        200,
        { success: true, message: "Thanks! Your message was sent successfully." },
        "/thanks",
    );
}