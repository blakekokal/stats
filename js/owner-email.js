// Emails the owner (EmailJS, from the browser: no server needed). Used for
// coach access requests and new accounts. Never throws: a failed email must
// not stop the sign-up or request that sent it.
const SERVICE_ID = 'service_vvxabqr';
const TEMPLATE_ID = 'template_c94gslr';
const PUBLIC_KEY = '34VMCknAGDtqpdd0c';
const OWNER_EMAIL = 'blakekokal@gmail.com';

export async function emailOwner({ fromName, fromEmail, subject, message }) {
  try {
    await fetch('https://api.emailjs.com/api/v1.0/email/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        service_id: SERVICE_ID, template_id: TEMPLATE_ID, user_id: PUBLIC_KEY,
        template_params: { to_email: OWNER_EMAIL, from_name: fromName || '', from_email: fromEmail || '', subject: subject || '', message }
      })
    });
  } catch (e) { console.warn('Email send failed:', e); }
}
