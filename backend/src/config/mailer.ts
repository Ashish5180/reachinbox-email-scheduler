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
 */
const activeTransporterRegistry = new Map<string, Mail>();

/**
 * Removes a transporter from cache if a connection error occurs so retries get a fresh connection.
 */
export const invalidateCachedSenderTransporter = (senderId: string): void => {
  activeTransporterRegistry.delete(senderId);
};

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
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
    tls: {
      rejectUnauthorized: false,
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

/**
 * Instantiates a configured nodemailer transport instance for custom credentials.
 */
export const buildNodemailerTransport = (smtpConfig: SmtpTransportCredentials): Mail => {
  const portNumber = Number(smtpConfig.port) || 587;
  return nodemailer.createTransport({
    host: smtpConfig.host,
    port: portNumber,
    secure: portNumber === 465,
    auth: {
      user: smtpConfig.user,
      pass: smtpConfig.pass,
    },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
    tls: {
      rejectUnauthorized: false,
    },
  });
};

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


