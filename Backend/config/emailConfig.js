import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
import { AccountApi, Configuration, SendApi } from 'hostinger-mail-api-sdk';

dotenv.config();

// Anti-duplicate send cache (keys expire after windowSeconds)
const recentSends = new Map();

/**
 * Checks and locks a send request key to prevent accidental duplicate sends
 * @param {string} key - Unique key (e.g. `${recipient}:${docType}:${docId}`)
 * @param {number} windowSeconds - Lock duration in seconds (default: 10s)
 * @returns {boolean} True if duplicate send detected, False if allowed
 */
export const isDuplicateSend = (key, windowSeconds = 10) => {
    if (!key) return false;
    const now = Date.now();
    const expiresAt = recentSends.get(key);
    if (expiresAt && expiresAt > now) {
        return true;
    }
    recentSends.set(key, now + (windowSeconds * 1000));

    // Prune stale keys
    if (recentSends.size > 200) {
        for (const [k, exp] of recentSends.entries()) {
            if (exp <= now) recentSends.delete(k);
        }
    }
    return false;
};

/**
 * Validates recipient email format
 * @param {string} email
 * @returns {boolean}
 */
export const isValidEmail = (email) => {
    if (!email || typeof email !== 'string') return false;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email.trim());
};

let transporterInstance = null;
let cachedMailboxId = null;
let cachedApiKey = null;

const getMailApiKey = () => {
    const key = process.env.HOSTINGER_MAIL_API_KEY || process.env.MAIL_API_KEY || '';
    return key.trim();
};

const getMailApiConfiguration = () => {
    const apiKey = getMailApiKey();
    if (!apiKey) return null;
    return new Configuration({
        accessToken: apiKey,
        basePath: process.env.HOSTINGER_MAIL_API_BASE_PATH || 'https://api.mail.hostinger.com',
        baseOptions: {
            timeout: 30000
        }
    });
};

const formatApiError = (err) => {
    const status = err?.response?.status;
    const data = err?.response?.data;
    const aggMsg = Array.isArray(err?.errors)
        ? err.errors.map((e) => e?.message || e?.code).filter(Boolean).join('; ')
        : '';
    const detail =
        data?.message ||
        (data && typeof data === 'object' ? JSON.stringify(data) : '') ||
        err?.message ||
        aggMsg ||
        err?.code ||
        'Unknown error';
    return { status, detail };
};

const normalizeAddressList = (value) => {
    if (!value) return undefined;
    const list = (Array.isArray(value) ? value : [value])
        .map((item) => (typeof item === 'string' ? item.trim() : ''))
        .filter(Boolean);
    return list.length > 0 ? list : undefined;
};

const formatApiAttachments = (attachments = []) => {
    if (!Array.isArray(attachments) || attachments.length === 0) return undefined;
    return attachments
        .filter((att) => att && att.filename && att.content !== undefined && att.content !== null)
        .map((att) => ({
            filename: att.filename,
            content: Buffer.isBuffer(att.content) ? att.content.toString('base64') : String(att.content),
            contentType: att.contentType || 'application/pdf',
            encoding: 'base64'
        }));
};

/**
 * Resolves and caches the Hostinger mailboxResourceId for EMAIL_USER
 * @returns {Promise<string>}
 */
export const resolveMailboxResourceId = async () => {
    const explicitId = (process.env.HOSTINGER_MAILBOX_ID || '').trim();
    if (explicitId) {
        return explicitId;
    }

    const apiKey = getMailApiKey();
    if (!apiKey) {
        throw new Error('HOSTINGER_MAIL_API_KEY is not configured');
    }

    if (cachedMailboxId && cachedApiKey === apiKey) {
        return cachedMailboxId;
    }

    const config = getMailApiConfiguration();
    const accountApi = new AccountApi(config);
    const response = await accountApi.getCurrentAccount();
    const mailboxes = response?.data?.data?.mailboxes || [];

    if (mailboxes.length === 0) {
        throw new Error('No mailboxes found for the configured Hostinger Mail API token');
    }

    const targetEmail = (process.env.EMAIL_USER || 'info@webfloratechnologies.com').trim().toLowerCase();
    const matched = mailboxes.find((m) => m.address?.toLowerCase() === targetEmail) || mailboxes[0];

    cachedMailboxId = matched.resourceId;
    cachedApiKey = apiKey;

    if (matched.address?.toLowerCase() !== targetEmail) {
        console.warn(`[Hostinger Mail API] Configured EMAIL_USER (${targetEmail}) not found in token mailboxes; using ${matched.address} (${matched.resourceId}).`);
    }

    return cachedMailboxId;
};

/**
 * Returns a pooled, reusable Nodemailer transporter configured for Hostinger SMTP
 * @returns {import('nodemailer').Transporter}
 */
export const getTransporter = () => {
    if (transporterInstance) {
        return transporterInstance;
    }

    const host = process.env.EMAIL_HOST || 'smtp.hostinger.com';
    const port = Number(process.env.EMAIL_PORT || 465);
    const secure = process.env.EMAIL_SECURE !== 'false' && (port === 465 || process.env.EMAIL_SECURE === 'true');
    const user = process.env.EMAIL_USER || 'info@webfloratechnologies.com';
    const pass = process.env.EMAIL_PASS ? process.env.EMAIL_PASS.replace(/\s+/g, '') : '';

    if (!pass && !getMailApiKey()) {
        console.warn('[Email Config Warning] Neither HOSTINGER_MAIL_API_KEY nor EMAIL_PASS is set in environment variables.');
    }

    const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);

    transporterInstance = nodemailer.createTransport({
        host,
        port,
        secure,
        auth: {
            user,
            pass
        },
        pool: !isServerless,
        maxConnections: isServerless ? 1 : 5,
        maxMessages: 100,
        rateLimit: 10,
        connectionTimeout: 15000,
        greetingTimeout: 10000,
        socketTimeout: 30000
    });

    return transporterInstance;
};

export const getSenderDetails = () => {
    const email = process.env.EMAIL_USER || 'info@webfloratechnologies.com';
    const name = 'Webflora Technologies';
    return {
        email,
        name,
        from: `"${name}" <${email}>`,
        replyTo: email
    };
};

/**
 * Sends an email via Hostinger Mail API (primary when HOSTINGER_MAIL_API_KEY is set)
 * with automatic fallback to Hostinger SMTP (Nodemailer) if configured.
 * @param {Object} mailOptions
 * @returns {Promise<{messageId: string, provider: 'hostinger-mail-api' | 'smtp'}>}
 */
export const sendMail = async (mailOptions) => {
    const sender = getSenderDetails();
    const apiKey = getMailApiKey();
    const smtpPass = process.env.EMAIL_PASS ? process.env.EMAIL_PASS.replace(/\s+/g, '') : '';

    if (apiKey) {
        try {
            const config = getMailApiConfiguration();
            const sendApi = new SendApi(config);
            const mailboxResourceId = await resolveMailboxResourceId();

            const payload = {
                to: normalizeAddressList(mailOptions.to),
                cc: normalizeAddressList(mailOptions.cc),
                bcc: normalizeAddressList(mailOptions.bcc),
                displayName: mailOptions.displayName || sender.name,
                subject: mailOptions.subject,
                text: mailOptions.text,
                html: mailOptions.html,
                attachments: formatApiAttachments(mailOptions.attachments)
            };

            await sendApi.sendEmail(mailboxResourceId, payload);
            return {
                messageId: `hostinger-api-${Date.now()}`,
                provider: 'hostinger-mail-api'
            };
        } catch (apiError) {
            const { status, detail } = formatApiError(apiError);
            console.error(`[Hostinger Mail API Error]${status ? ` (HTTP ${status})` : ''}: ${detail}`);

            if (!smtpPass) {
                throw new Error(`Hostinger Mail API failed: ${detail}`);
            }
            console.warn('[Email Dispatch] Falling back to Hostinger SMTP...');
        }
    }

    if (!smtpPass) {
        throw new Error('Email is not configured: set HOSTINGER_MAIL_API_KEY or EMAIL_PASS in Backend/.env');
    }

    const transporter = getTransporter();
    const info = await transporter.sendMail({
        from: mailOptions.from || sender.from,
        to: mailOptions.to,
        cc: mailOptions.cc,
        bcc: mailOptions.bcc,
        replyTo: mailOptions.replyTo || sender.replyTo,
        subject: mailOptions.subject,
        text: mailOptions.text,
        html: mailOptions.html,
        attachments: mailOptions.attachments
    });

    return {
        messageId: info.messageId,
        provider: 'smtp'
    };
};

/**
 * Diagnostic verify check (does NOT send real emails)
 * @returns {Promise<{success: boolean, provider?: string, error?: string}>}
 */
export const verifyEmailConfig = async () => {
    const user = process.env.EMAIL_USER || 'info@webfloratechnologies.com';
    const apiKey = getMailApiKey();
    const pass = process.env.EMAIL_PASS;

    if (apiKey) {
        try {
            const mailboxId = await resolveMailboxResourceId();
            console.log(`[Hostinger Mail API] Verified connection for ${user} (mailboxResourceId: ${mailboxId})`);
            return { success: true, provider: 'hostinger-mail-api', mailboxResourceId: mailboxId };
        } catch (error) {
            const { detail } = formatApiError(error);
            console.error(`[Hostinger Mail API Diagnostic Error]: ${detail}`);
            if (!pass) {
                return { success: false, provider: 'hostinger-mail-api', error: detail };
            }
        }
    }

    try {
        if (!pass) {
            console.warn('[Email] Neither HOSTINGER_MAIL_API_KEY nor EMAIL_PASS is configured yet. Skipping verification check.');
            return { success: false, message: 'HOSTINGER_MAIL_API_KEY and EMAIL_PASS missing' };
        }
        const transporter = getTransporter();
        await transporter.verify();
        console.log(`[SMTP] Successfully verified connection to Hostinger SMTP (${process.env.EMAIL_HOST || 'smtp.hostinger.com'}:${process.env.EMAIL_PORT || 465}) for ${user}`);
        return { success: true, provider: 'smtp' };
    } catch (error) {
        // Safe logging: Never log credentials or tokens
        console.error(`[SMTP Diagnostic Error] Could not connect to SMTP server: ${error.message}`);
        return { success: false, provider: 'smtp', error: error.message };
    }
};
