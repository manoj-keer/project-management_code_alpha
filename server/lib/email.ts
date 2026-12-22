export interface EmailPayload {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface EmailDeliveryResult {
  configured: boolean;
  delivered: boolean;
  reason?: string;
}

export function isEmailProviderConfigured(): boolean {
  return Boolean(process.env['RESEND_API_KEY'] && process.env['EMAIL_FROM']);
}

export async function sendTransactionalEmail(payload: EmailPayload): Promise<EmailDeliveryResult> {
  const apiKey = process.env['RESEND_API_KEY'];
  const from = process.env['EMAIL_FROM'];

  if (!apiKey || !from) {
    return {
      configured: false,
      delivered: false,
      reason: 'Email delivery is not configured on this server.',
    };
  }

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: payload.to,
        subject: payload.subject,
        text: payload.text,
        html: payload.html,
      }),
    });

    if (!response.ok) {
      console.error('Transactional email provider rejected request:', response.status);
      return {
        configured: true,
        delivered: false,
        reason: 'Email provider rejected the delivery request.',
      };
    }

    return { configured: true, delivered: true };
  } catch (err) {
    console.error('Transactional email delivery failed:', err);
    return {
      configured: true,
      delivered: false,
      reason: 'Could not reach the email delivery service.',
    };
  }
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
