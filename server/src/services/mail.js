import nodemailer from 'nodemailer';
import {z} from 'zod';

export function publicAppOrigin(env = process.env) {
  const url = new URL(env.PUBLIC_APP_URL || 'http://127.0.0.1:5173');
  const local = ['127.0.0.1', 'localhost'].includes(url.hostname);
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
      (url.protocol !== 'https:' && !(env.NODE_ENV !== 'production' && local && url.protocol === 'http:'))) {
    throw new Error('PUBLIC_APP_URL must be a trusted website origin, using HTTPS in production.');
  }
  return url.origin;
}
export function createMailer(env = process.env) {
  const local = (env.MAIL_MODE || 'local') === 'local';
  if (!['local', 'smtp'].includes(env.MAIL_MODE || 'local') || (local && env.NODE_ENV === 'production')) throw new Error('Configure SMTP email delivery before production.');
  const host = env.SMTP_HOST || (local ? '127.0.0.1' : ''); const port = Number(env.SMTP_PORT || (local ? 1025 : 587));
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535 || (local && !['127.0.0.1', 'localhost'].includes(host))) throw new Error('Check the SMTP host and port. Local test mail must stay on loopback.');
  const address = z.email().parse(env.MAIL_FROM || 'no-reply@ulamify.test');
  if (!local && (!env.SMTP_USER || !env.SMTP_PASSWORD || address.endsWith('.test'))) throw new Error('Configure an authenticated SMTP sender and real MAIL_FROM address.');
  const origin = publicAppOrigin(env);
  const transport = nodemailer.createTransport({host, port, secure: !local && env.SMTP_SECURE === 'true', requireTLS: !local,
    ...(local ? {ignoreTLS: true} : {auth: {user: env.SMTP_USER, pass: env.SMTP_PASSWORD}}),
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
    disableFileAccess: true, disableUrlAccess: true});
  const deliver = async (email, subject, text) => {
    const result = await transport.sendMail({from: {name: 'Ulamify', address}, to: email, subject, text});
    if (!result.accepted?.length || result.rejected?.length) throw new Error('Email was not accepted by the configured SMTP server.');
  };
  return {
    sendReset: ({email, url}) => deliver(email, 'Reset your Ulamify password', `Someone requested a password reset for your Ulamify account.\n\nOpen this link within 30 minutes:\n${url}\n\nThe link works once. If you did not request this, you can ignore this email. Never share the link.\n\nUlamify — Sahog mo, ulam mo.`),
    sendChanged: ({email, destination}) => deliver(email, 'Your Ulamify password was changed', `Your Ulamify password was changed and existing sign-ins were revoked.\n\nIf this was not you, request another password reset immediately at ${origin}${destination === 'admin' ? '/admin/forgot-password' : '/forgot-password'}.\n\nNo password is included in this email.`),
  };
}
