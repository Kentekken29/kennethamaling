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
        !CONTACT_FROM_EMAIL && "CONTACT_FROM_EMAIL",
    ].filter(Boolean);

    if (missingConfiguration.length > 0) {
        console.error(`Contact form configuration is missing: ${missingConfiguration.join(", ")}.`);
        return respond(
            request,
            "Email isn't fully configured. Set a verified Resend sender address in CONTACT_FROM_EMAIL.",
            503,
            "/error",
        );
    }

    const resend = new Resend(RESEND_API_KEY);
    let result;
    try {
        result = await resend.emails.send({
            from: CONTACT_FROM_EMAIL,
            to: CONTACT_TO_EMAIL,
            replyTo: email,
            subject: "New website contact message",
            text: `Name: ${name}\nEmail: ${email}\n\n${message}`,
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