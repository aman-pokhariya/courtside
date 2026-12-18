// POST /api/public/contact: emails the message to you through Resend.
// Nothing is saved in the database, so the site stores no visitor data.
import { Resend } from 'resend';
import { config } from '../config/env.js';
import { HttpError } from '../utils/httpError.js';

const resend = config.RESEND_API_KEY ? new Resend(config.RESEND_API_KEY) : null;
const THANKS = 'Thanks! Your message has been sent.';

export async function sendContactMessage(req, res) {
  const { name, email, message, website } = req.body;

  // Honeypot: real people never see the "website" field, but bots fill in
  // every field. Pretend it worked so the bot moves on, and send nothing.
  if (website) {
    return res.json({ message: THANKS });
  }

  // Before Part 9 there is no email setup. In development, print the message instead.
  if (!resend || !config.CONTACT_TO_EMAIL) {
    if (config.isProd) {
      throw new HttpError(503, 'The contact form is not available right now. Please reach out by email instead.');
    }
    if (config.NODE_ENV === 'development') {
      console.log(`[contact] Email isn't set up yet (guide Part 9), so here is the message:\nFrom: ${name} <${email}>\n${message}\n`);
    }
    return res.json({ message: `${THANKS} (Development mode: it was printed in the server terminal.)` });
  }

  const { error } = await resend.emails.send({
    from: config.CONTACT_FROM_EMAIL,
    to: [config.CONTACT_TO_EMAIL],
    replyTo: email, // pressing "Reply" in your inbox answers the visitor directly
    subject: `Portfolio message from ${name}`,
    text: `Name: ${name}\nEmail: ${email}\n\n${message}\n\n(Sent from your portfolio contact form. This message was not stored anywhere.)`,
  });

  if (error) {
    console.error('[contact] Resend refused the email:', error);
    throw new HttpError(502, 'Your message could not be sent right now. Please try again later.');
  }

  res.json({ message: THANKS });
}
