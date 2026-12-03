import nodemailer from 'nodemailer';
import {z} from 'zod';

export function publicAppOrigin(env = process.env) {
  // The provider supplies this trusted setting; never derive email links from
  // an incoming Host / X-Forwarded-Host header.
  const configured = env.PUBLIC_APP_URL || (env.NODE_ENV === 'production' && env.RENDER === 'true' ? env.RENDER_EXTERNAL_URL : undefined);
  if (env.NODE_ENV === 'production' && !configured) throw new Error('Set PUBLIC_APP_URL to the public HTTPS website origin.');
  const url = new URL(configured || 'http://127.0.0.1:5173');
  const local = ['127.0.0.1', 'localhost'].includes(url.hostname);
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
      (url.protocol !== 'https:' && !(env.NODE_ENV !== 'production' && local && url.protocol === 'http:'))) {
    throw new Error('PUBLIC_APP_URL must be a trusted website origin, using HTTPS in production.');
  }
  return url.origin;
}
export function createMailer(env = process.env, {request = fetch} = {}) {
  const mode = env.MAIL_MODE || 'local'; const local = mode === 'local';
  if (!['local', 'smtp', 'brevo'].includes(mode) || (local && env.NODE_ENV === 'production')) throw new Error('Configure real email delivery before production.');
  const address = z.email().parse(env.MAIL_FROM || 'no-reply@ulamify.test');
  if (!local && address.endsWith('.test')) throw new Error('Configure a real, verified MAIL_FROM sender.');
  const origin = publicAppOrigin(env);
  let deliver;
  if (mode === 'brevo') {
    if (!env.BREVO_API_KEY?.trim()) throw new Error('Set BREVO_API_KEY privately on the server.');
    deliver = async (email, subject, text, html) => {
      const response = await request('https://api.brevo.com/v3/smtp/email', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
        headers: {'api-key': env.BREVO_API_KEY.trim(), 'Content-Type': 'application/json', Accept: 'application/json'},
        body: JSON.stringify({sender: {name: 'Ulamify', email: address}, to: [{email, removeTrackingPixel: true}], subject, ...(html ? {htmlContent: html} : {textContent: text})}),
      });
      // Provider bodies can contain private addresses; never put them in application logs.
      if (!response.ok) throw new Error('Email provider rejected delivery (HTTP ' + response.status + ').');
      const result = await response.json();
      if (!result.messageId) throw new Error('Email provider did not acknowledge the message.');
    };
  } else {
  const host = env.SMTP_HOST || (local ? '127.0.0.1' : ''); const port = Number(env.SMTP_PORT || (local ? 1025 : 587));
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535 || (local && !['127.0.0.1', 'localhost'].includes(host))) throw new Error('Check the SMTP host and port. Local test mail must stay on loopback.');
  if (!local && (!env.SMTP_USER || !env.SMTP_PASSWORD || address.endsWith('.test'))) throw new Error('Configure an authenticated SMTP sender and real MAIL_FROM address.');
  const transport = nodemailer.createTransport({host, port, secure: !local && env.SMTP_SECURE === 'true', requireTLS: !local,
    ...(local ? {ignoreTLS: true} : {auth: {user: env.SMTP_USER, pass: env.SMTP_PASSWORD}}),
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
    disableFileAccess: true, disableUrlAccess: true});
  deliver = async (email, subject, text, html) => {
    const result = await transport.sendMail({from: {name: 'Ulamify', address}, to: email, subject, text, ...(html ? {html} : {})});
    if (!result.accepted?.length || result.rejected?.length) throw new Error('Email was not accepted by the configured SMTP server.');
  };
  }
  return {
    sendConfirmation: ({email, url}) => {
      const escape = value => value.replace(/[&<>"']/g, character => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[character]));
      return deliver(email, 'Confirm your Ulamify email', `Welcome to Ulamify.\n\nConfirm your email to finish creating your account:\n${url}\n\nThe link expires in 30 minutes and works once. If you did not create this account, ignore this message.\n\nUlamify — Sahog mo, ulam mo.`,
        `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:32px;color:#183d30"><h1>Welcome to Ulamify.</h1><p>One last step before you start sharing and saving recipes: confirm your email address.</p><p style="margin:28px 0"><a href="${escape(url)}" style="background:#183d30;color:white;padding:14px 22px;border-radius:4px;text-decoration:none;display:inline-block">Confirm email</a></p><p>This link expires in 30 minutes and works once. If you didn’t create this account, you can ignore this email.</p><p>Sahog mo, ulam mo.</p></div>`);
    },
    sendCode: ({email, code, destination}) => deliver(email, 'Your Ulamify password reset code',
      `Someone requested a password reset for your Ulamify account.\n\nYour ${destination === 'admin' ? 'administrator ' : ''}code is: ${code}\n\nEnter it on the Ulamify page where you requested it. It expires in 10 minutes and works once. Never share this code.\n\nIf you did not request this, ignore this email.\n\nUlamify — Sahog mo, ulam mo.`),
    sendTest: ({email}) => deliver(email, 'Ulamify email delivery test', 'This is the delivery test you requested for Ulamify. Your backend can reach the Brevo email API. No password or verification code is included.\n\nUlamify — Sahog mo, ulam mo.'),
    sendChanged: ({email, destination}) => deliver(email, 'Your Ulamify password was changed', `Your Ulamify password was changed and existing sign-ins were revoked.\n\nIf this was not you, request another password reset immediately at ${origin}${destination === 'admin' ? '/admin/forgot-password' : '/forgot-password'}.\n\nNo password is included in this email.`),
  };
}
