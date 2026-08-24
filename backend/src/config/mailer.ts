import nodemailer from 'nodemailer';
import type Mail from 'nodemailer/lib/mailer/index.js';

/**
 * SMTP Transport Credentials Descriptor
 */
export interface SmtpTransportCredentials {
  host: string;
  port: number;
  user: string;
  pass: string;
  email?: string;
}

/**
 * Auto-provisioned Ethereal Sandbox Account Structure
 */
export interface ProvisionedEtherealSandbox {
  transporter: Mail;
  account: {
    user: string;
    pass: string;
    email: string;
    host: string;
    port: number;
  };
}

/**
 * In-memory Transporter Cache
 * Prevents redundant socket overhead by caching established Mailer Transporters per sender ID.
 */
const activeTransporterRegistry = new Map<string, Mail>();

/**
 * Auto-provisions a disposable Ethereal test inbox for development and evaluation.
 */
export const provisionEtherealTestIdentity = async (): Promise<ProvisionedEtherealSandbox> => {
  const generatedAccount = await nodemailer.createTestAccount();

  const transporter = nodemailer.createTransport({
    host: generatedAccount.smtp.host,
    port: generatedAccount.smtp.port,
    secure: generatedAccount.smtp.secure,
    auth: {
      user: generatedAccount.user,
      pass: generatedAccount.pass,
    },
  });

  return {
    transporter,
    account: {
      user: generatedAccount.user,
      pass: generatedAccount.pass,
      email: generatedAccount.user,
      host: generatedAccount.smtp.host,
      port: generatedAccount.smtp.port,
    },
  };
};

export const createEtherealAccount = provisionEtherealTestIdentity;

/**
 * Instantiates a configured nodemailer transport instance for custom credentials.
 */
export const buildNodemailerTransport = (smtpConfig: SmtpTransportCredentials): Mail => {
  return nodemailer.createTransport({
    host: smtpConfig.host,
    port: smtpConfig.port,
    secure: smtpConfig.port === 465,
    auth: {
      user: smtpConfig.user,
      pass: smtpConfig.pass,
    },
    // Pool connections to minimize TCP handshake latency
    pool: true,
    maxConnections: 5,
    maxMessages: 100,
  });
};

export const createTransporter = buildNodemailerTransport;

/**
 * Resolves an active transporter from the cache or builds and stores a new one.
 */
export const resolveCachedSenderTransporter = (
  senderId: string,
  smtpCredentials: SmtpTransportCredentials
): Mail => {
  if (activeTransporterRegistry.has(senderId)) {
    return activeTransporterRegistry.get(senderId)!;
  }
  const freshTransporter = buildNodemailerTransport(smtpCredentials);
  activeTransporterRegistry.set(senderId, freshTransporter);
  return freshTransporter;
};

export const getTransporter = resolveCachedSenderTransporter;
