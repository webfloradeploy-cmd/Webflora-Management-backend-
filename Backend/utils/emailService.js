import { sendMail, getSenderDetails, isDuplicateSend, isValidEmail, verifyEmailConfig } from '../config/emailConfig.js';

export { verifyEmailConfig };

const escapeHtml = (value) => {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
};

const formatMultilineHtml = (value) => escapeHtml(value).replace(/\r?\n/g, '<br/>');

/**
 * Renders a clean, email-client-safe key-value summary table
 */
const buildDetailTable = (rows = []) => {
    const validRows = rows.filter((r) => r && r.value !== undefined && r.value !== null && r.value !== '');
    if (validRows.length === 0) return '';

    const rowsHtml = validRows
        .map((row, index) => {
            const borderTop = index === 0 ? '' : 'border-top: 1px solid #e2e8f0;';
            const valueColor = row.highlight ? '#ff4e1b' : '#0f172a';
            const valueWeight = row.highlight ? '700' : '600';
            const valueSize = row.highlight ? '16px' : '14px';
            return `
                <tr>
                    <td class="detail-cell" style="padding: 12px 16px; ${borderTop} color: #64748b; font-size: 13px; font-weight: 500; width: 40%; vertical-align: top;">
                        ${escapeHtml(row.label)}
                    </td>
                    <td class="detail-cell" style="padding: 12px 16px; ${borderTop} color: ${valueColor}; font-size: ${valueSize}; font-weight: ${valueWeight}; text-align: right; vertical-align: top; word-break: break-word;">
                        ${row.rawHtml ? row.value : escapeHtml(row.value)}
                    </td>
                </tr>
            `;
        })
        .join('');

    return `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width: 100%; border-collapse: separate; border-spacing: 0; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; margin: 22px 0;">
            ${rowsHtml}
        </table>
    `;
};

/**
 * Renders a primary CTA button
 */
const buildButton = (href, label) => `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin: 26px 0 8px 0;">
        <tr>
            <td align="center">
                <a href="${escapeHtml(href)}" target="_blank" class="cta-btn" style="display: inline-block; background-color: #ff4e1b; padding: 14px 28px; font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none; border-radius: 8px;">
                    ${escapeHtml(label)}
                </a>
            </td>
        </tr>
    </table>
`;

/**
 * Renders a subtle attachment notice bar (no emojis)
 */
const buildAttachmentNotice = (filename, note) => `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width: 100%; border-collapse: collapse; background-color: #f8fafc; border-left: 3px solid #0f172a; border-radius: 6px; margin: 20px 0;">
        <tr>
            <td style="padding: 12px 16px; font-size: 13px; color: #334155; line-height: 1.5;">
                <strong style="color: #0f172a;">Attached PDF:</strong> ${escapeHtml(filename)}<br/>
                <span style="color: #64748b;">${escapeHtml(note)}</span>
            </td>
        </tr>
    </table>
`;

/**
 * Common responsive HTML email shell
 */
const buildEmailTemplate = ({ category, title, subtitle, preheader, contentHtml, supportEmail }) => {
    const contactEmail = supportEmail || 'info@webfloratechnologies.com';
    const previewText = preheader || subtitle || title;

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="x-apple-disable-message-reformatting" />
    <title>${escapeHtml(title)}</title>
    <style>
        @media only screen and (max-width: 600px) {
            .email-outer { padding: 12px 8px !important; }
            .email-card { border-radius: 10px !important; }
            .email-pad { padding: 20px 18px !important; }
            .email-h1 { font-size: 20px !important; }
            .detail-cell { padding: 10px 12px !important; font-size: 13px !important; }
            .cta-btn { display: block !important; width: 100% !important; box-sizing: border-box !important; text-align: center !important; }
        }
    </style>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a; -webkit-font-smoothing: antialiased; -webkit-text-size-adjust: 100%;">
    <!-- Inbox preheader -->
    <div style="display: none; max-height: 0; overflow: hidden; opacity: 0; mso-hide: all;">
        ${escapeHtml(previewText)}
    </div>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="email-outer" style="width: 100%; background-color: #f1f5f9; padding: 28px 16px;">
        <tr>
            <td align="center">
                <table role="presentation" width="600" cellpadding="0" cellspacing="0" class="email-card" style="width: 100%; max-width: 600px; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
                    <!-- Top Brand Accent -->
                    <tr>
                        <td style="height: 4px; background-color: #ff4e1b; font-size: 0; line-height: 0;">&nbsp;</td>
                    </tr>

                    <!-- Header -->
                    <tr>
                        <td class="email-pad" style="padding: 26px 32px 20px 32px; border-bottom: 1px solid #e2e8f0;">
                            <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                                <tr>
                                    <td style="font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #ff4e1b;">
                                        Webflora Technologies
                                    </td>
                                    ${category ? `
                                    <td align="right" style="font-size: 11px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: #64748b;">
                                        ${escapeHtml(category)}
                                    </td>` : ''}
                                </tr>
                            </table>
                            <h1 class="email-h1" style="margin: 12px 0 0 0; font-size: 22px; font-weight: 700; line-height: 1.3; letter-spacing: -0.02em; color: #0f172a;">
                                ${escapeHtml(title)}
                            </h1>
                            ${subtitle ? `
                            <p style="margin: 6px 0 0 0; font-size: 14px; line-height: 1.5; color: #64748b;">
                                ${escapeHtml(subtitle)}
                            </p>` : ''}
                        </td>
                    </tr>

                    <!-- Body -->
                    <tr>
                        <td class="email-pad" style="padding: 26px 32px; font-size: 15px; line-height: 1.65; color: #334155;">
                            ${contentHtml}
                        </td>
                    </tr>

                    <!-- Footer -->
                    <tr>
                        <td class="email-pad" style="padding: 20px 32px; background-color: #f8fafc; border-top: 1px solid #e2e8f0; font-size: 12px; line-height: 1.6; color: #64748b;">
                            <strong style="color: #0f172a;">Webflora Technologies</strong><br/>
                            <a href="https://www.webfloratechnologies.com" style="color: #64748b; text-decoration: none;">webfloratechnologies.com</a>
                            &nbsp;&middot;&nbsp;
                            <a href="mailto:${escapeHtml(contactEmail)}" style="color: #64748b; text-decoration: none;">${escapeHtml(contactEmail)}</a>
                            <div style="margin-top: 6px; color: #94a3b8;">
                                &copy; ${new Date().getFullYear()} Webflora Technologies. All rights reserved.
                            </div>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>`;
};

/**
 * Sends an onboarding email to newly registered users (employees/interns)
 */
export const sendWelcomeEmail = async (email, password, name, role) => {
    try {
        if (!isValidEmail(email)) {
            return { success: false, error: 'Invalid recipient email address' };
        }

        const lockKey = `welcome:${email}`;
        if (isDuplicateSend(lockKey, 15)) {
            return { success: true, message: 'Welcome email was already sent recently.', duplicate: true };
        }

        const sender = getSenderDetails();
        const frontendUrl = process.env.FRONTEND_URL || 'https://webflora-management-frontend.vercel.app';

        const contentHtml = `
            <p style="margin: 0 0 16px 0;">Hi <strong style="color: #0f172a;">${escapeHtml(name)}</strong>,</p>
            <p style="margin: 0 0 18px 0;">
                Your <strong style="color: #0f172a;">${escapeHtml(role)}</strong> account for Webflora Management is ready. Use the credentials below to sign in.
            </p>

            ${buildDetailTable([
            { label: 'Login Email', value: email },
            { label: 'Temporary Password', value: `<code style="background: #ffffff; padding: 3px 8px; border-radius: 4px; border: 1px solid #cbd5e1; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 13px; color: #0f172a;">${escapeHtml(password)}</code>`, rawHtml: true }
        ])}

            <p style="margin: 16px 0 0 0; font-size: 13px; color: #64748b;">
                Change this temporary password immediately after your first sign-in. If you run into any trouble, email <a href="mailto:${escapeHtml(sender.email)}" style="color: #ff4e1b; text-decoration: none;">${escapeHtml(sender.email)}</a>.
            </p>

            ${buildButton(`${frontendUrl}/login`, 'Sign in to Dashboard')}
        `;

        const mailOptions = {
            from: sender.from,
            to: email,
            replyTo: sender.replyTo,
            subject: 'Your Webflora Management account is ready',
            text: `Hi ${name},\n\nYour ${role} account for Webflora Management is ready.\n\nLogin Email: ${email}\nTemporary Password: ${password}\nSign in: ${frontendUrl}/login\n\nPlease change your password after your first sign-in.\n\nWebflora Technologies`,
            html: buildEmailTemplate({
                category: 'Onboarding',
                title: 'Your account is ready',
                subtitle: `${role} access for Webflora Management`,
                preheader: `Sign in to Webflora Management with your temporary credentials.`,
                contentHtml,
                supportEmail: sender.email
            })
        };

        const info = await sendMail(mailOptions);
        console.log(`[sendWelcomeEmail] Successfully sent to ${email} via ${info.provider} (MessageId: ${info.messageId})`);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        console.error('[sendWelcomeEmail Error]:', error.message);
        return { success: false, error: error.message };
    }
};

/**
 * Sends a project handover notification to a staff member
 */
export const sendHandoverEmail = async (data) => {
    try {
        const { email, name, projectTitle, deadline, instructions } = data;

        if (!isValidEmail(email)) {
            return { success: false, error: 'Invalid recipient email address' };
        }

        const lockKey = `handover:${email}:${projectTitle}`;
        if (isDuplicateSend(lockKey, 15)) {
            return { success: true, message: 'Handover notification was already sent recently.', duplicate: true };
        }

        const sender = getSenderDetails();
        const frontendUrl = process.env.FRONTEND_URL || 'https://webflora-management-frontend.vercel.app';
        const formattedDeadline = deadline
            ? new Date(deadline).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
            : 'Flexible';

        const contentHtml = `
            <p style="margin: 0 0 16px 0;">Hi <strong style="color: #0f172a;">${escapeHtml(name)}</strong>,</p>
            <p style="margin: 0 0 18px 0;">
                You have been assigned as the lead for <strong style="color: #0f172a;">${escapeHtml(projectTitle)}</strong>.
            </p>

            ${buildDetailTable([
            { label: 'Project', value: projectTitle },
            { label: 'Target Deadline', value: formattedDeadline, highlight: true },
            instructions ? { label: 'Instructions', value: instructions } : null
        ])}

            <p style="margin: 16px 0 0 0; font-size: 13px; color: #64748b;">
                Keep your daily activity logs updated for this project in the CRM.
            </p>

            ${buildButton(`${frontendUrl}/handovers`, 'Open Project Handovers')}
        `;

        const mailOptions = {
            from: sender.from,
            to: email,
            replyTo: sender.replyTo,
            subject: `Project Assigned: ${projectTitle}`,
            text: `Hi ${name},\n\nYou have been assigned as the lead for "${projectTitle}".\nTarget Deadline: ${formattedDeadline}\n${instructions ? `Instructions: ${instructions}\n` : ''}\nView in CRM: ${frontendUrl}/handovers\n\nWebflora Technologies`,
            html: buildEmailTemplate({
                category: 'Project Handover',
                title: 'New Project Assignment',
                subtitle: projectTitle,
                preheader: `You are assigned as lead for ${projectTitle} (Deadline: ${formattedDeadline}).`,
                contentHtml,
                supportEmail: sender.email
            })
        };

        const info = await sendMail(mailOptions);
        console.log(`[sendHandoverEmail] Successfully sent to ${email} via ${info.provider} (MessageId: ${info.messageId})`);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        console.error('[sendHandoverEmail Error]:', error.message);
        return { success: false, error: error.message };
    }
};

/**
 * Sends an official project quotation to a client/lead
 */
export const sendQuotationEmail = async (data) => {
    try {
        const {
            email,
            clientName = 'Client',
            projectName = 'Project Estimation',
            quotationNo = 'Quotation',
            projectType = 'Web Development & IT Services',
            totalAmount = '₹0',
            subject,
            message,
            pdfBase64,
            pdfUrl
        } = data;

        if (!isValidEmail(email)) {
            return { success: false, error: 'Invalid recipient email address' };
        }

        const lockKey = `quotation:${email}:${quotationNo}`;
        if (isDuplicateSend(lockKey, 10)) {
            return { success: true, message: 'Quotation email was already sent recently.', duplicate: true };
        }

        const sender = getSenderDetails();

        const cleanSubject = (subject || `Quotation ${quotationNo}: ${projectName} - Webflora Technologies`)
            .replace(/\[Ref:[^\]]*\]/gi, '')
            .trim();

        const customMessage = message || `Please find the quotation for "${projectName}" below. The attached PDF includes the full scope, deliverables, and payment terms.`;

        const cleanFilename = `Quotation_${quotationNo.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
        const attachments = [];
        if (pdfBase64) {
            attachments.push({
                filename: cleanFilename,
                content: Buffer.from(pdfBase64, 'base64'),
                contentType: 'application/pdf'
            });
        }

        const downloadUrl = pdfUrl || null;

        const startsWithGreeting = /^(dear|hello|hi)\s/i.test(customMessage.trim());
        const displayGreeting = startsWithGreeting
            ? ''
            : `<p style="margin: 0 0 16px 0;">Hi <strong style="color: #0f172a;">${escapeHtml(clientName)}</strong>,</p>`;

        const contentHtml = `
            ${displayGreeting}
            <p style="margin: 0 0 18px 0;">
                ${formatMultilineHtml(customMessage)}
            </p>

            ${buildDetailTable([
            { label: 'Project', value: projectName },
            { label: 'Quotation No.', value: quotationNo },
            { label: 'Scope', value: projectType },
            { label: 'Estimated Total', value: totalAmount, highlight: true }
        ])}

            ${downloadUrl ? buildButton(downloadUrl, 'Download Quotation PDF') : ''}

            ${pdfBase64 ? buildAttachmentNotice(cleanFilename, 'Includes itemized scope, timeline, and terms.') : ''}

            <p style="margin: 18px 0 0 0; font-size: 13px; color: #64748b;">
                Reply directly to this email if you have questions or would like to request revisions.
            </p>
        `;

        const plainTextMessage =
            (startsWithGreeting ? '' : `Hi ${clientName},\n\n`) +
            `${customMessage}\n\n` +
            `Quotation Summary:\n` +
            `- Project: ${projectName}\n` +
            `- Quotation No.: ${quotationNo}\n` +
            `- Scope: ${projectType}\n` +
            `- Estimated Total: ${totalAmount}\n\n` +
            (downloadUrl ? `Download PDF: ${downloadUrl}\n` : '') +
            (pdfBase64 ? `Attached PDF: ${cleanFilename}\n\n` : '') +
            `Regards,\nWebflora Technologies\n${sender.email}\nhttps://www.webfloratechnologies.com`;

        const mailOptions = {
            from: sender.from,
            to: email,
            replyTo: sender.replyTo,
            subject: cleanSubject,
            text: plainTextMessage,
            html: buildEmailTemplate({
                category: 'Quotation',
                title: projectName,
                subtitle: `Reference ${quotationNo}`,
                preheader: `Quotation ${quotationNo} for ${projectName} — Estimated total ${totalAmount}.`,
                contentHtml,
                supportEmail: sender.email
            }),
            attachments
        };

        const info = await sendMail(mailOptions);
        console.log(`[sendQuotationEmail] Successfully sent quotation ${quotationNo} to ${email} via ${info.provider} (MessageId: ${info.messageId})`);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        console.error('[sendQuotationEmail Error]:', error.message);
        return { success: false, error: error.message };
    }
};

/**
 * Sends an IT Service Agreement email to a client for review & digital signature
 */
export const sendAgreementEmail = async (data) => {
    try {
        const {
            email,
            clientName = 'Client',
            clientCompanyName = '',
            projectTitle = 'IT Services',
            agreementId = 'WT-AGR',
            projectType = 'Web Development',
            totalCost = 0
        } = data;

        if (!isValidEmail(email)) {
            return { success: false, error: 'Invalid recipient email address' };
        }

        const lockKey = `agreement:${email}:${agreementId}`;
        if (isDuplicateSend(lockKey, 10)) {
            return { success: true, message: 'Agreement email was already sent recently.', duplicate: true };
        }

        const sender = getSenderDetails();
        const frontendUrl = process.env.FRONTEND_URL || 'https://webflora-management-frontend.vercel.app';
        const formattedAmount = `INR ${Number(totalCost).toLocaleString('en-IN')}`;

        const contentHtml = `
            <p style="margin: 0 0 16px 0;">Hi <strong style="color: #0f172a;">${escapeHtml(clientName)}</strong>,</p>
            <p style="margin: 0 0 18px 0;">
                The IT Service Agreement for <strong style="color: #0f172a;">${escapeHtml(projectTitle)}</strong> is ready for your review and digital signature.
            </p>

            ${buildDetailTable([
            { label: 'Agreement Ref', value: agreementId },
            { label: 'Client', value: clientCompanyName || clientName },
            { label: 'Project Type', value: projectType },
            { label: 'Contract Value', value: formattedAmount, highlight: true }
        ])}

            <p style="margin: 16px 0 0 0; font-size: 13px; color: #64748b;">
                Review the terms, payment schedule, and deliverables in the portal and add your signature to proceed.
            </p>

            ${buildButton(`${frontendUrl}/agreements`, 'Review & Sign Agreement')}
        `;

        const plainTextMessage =
            `Hi ${clientName},\n\n` +
            `The IT Service Agreement for "${projectTitle}" is ready for review and digital signature.\n\n` +
            `- Agreement Ref: ${agreementId}\n` +
            `- Client: ${clientCompanyName || clientName}\n` +
            `- Project Type: ${projectType}\n` +
            `- Contract Value: ${formattedAmount}\n\n` +
            `Review and sign here: ${frontendUrl}/agreements\n\n` +
            `Regards,\nWebflora Technologies\n${sender.email}`;

        const mailOptions = {
            from: sender.from,
            to: email,
            replyTo: sender.replyTo,
            subject: `Agreement Ready for Signature: ${projectTitle} (${agreementId})`,
            text: plainTextMessage,
            html: buildEmailTemplate({
                category: 'Service Agreement',
                title: projectTitle,
                subtitle: `Document Ref ${agreementId}`,
                preheader: `IT Service Agreement ${agreementId} (${formattedAmount}) is ready for signature.`,
                contentHtml,
                supportEmail: sender.email
            })
        };

        const info = await sendMail(mailOptions);
        console.log(`[sendAgreementEmail] Successfully sent agreement ${agreementId} to ${email} via ${info.provider} (MessageId: ${info.messageId})`);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        console.error('[sendAgreementEmail Error]:', error.message);
        return { success: false, error: error.message };
    }
};

/**
 * Sends a password reset OTP verification code
 */
export const sendPasswordResetOTP = async (email, otp) => {
    try {
        if (!isValidEmail(email)) {
            return { success: false, error: 'Invalid recipient email address' };
        }

        const lockKey = `otp:${email}`;
        if (isDuplicateSend(lockKey, 15)) {
            return { success: true, message: 'OTP was already sent recently.', duplicate: true };
        }

        const sender = getSenderDetails();

        const contentHtml = `
            <p style="margin: 0 0 18px 0;">
                Use the verification code below to reset your Webflora Management password. This code expires in <strong style="color: #0f172a;">10 minutes</strong>.
            </p>

            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin: 22px 0;">
                <tr>
                    <td align="center" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 22px 16px;">
                        <span style="font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #0f172a;">
                            ${escapeHtml(otp)}
                        </span>
                    </td>
                </tr>
            </table>

            <p style="margin: 16px 0 0 0; font-size: 13px; color: #64748b;">
                If you did not request a password reset, you can ignore this email.
            </p>
        `;

        const mailOptions = {
            from: sender.from,
            to: email,
            replyTo: sender.replyTo,
            subject: 'Password Reset Code - Webflora Technologies',
            text: `Your password reset verification code is: ${otp}\nThis code expires in 10 minutes.\n\nIf you did not request this, ignore this email.\n\nWebflora Technologies`,
            html: buildEmailTemplate({
                category: 'Security',
                title: 'Password Reset Code',
                subtitle: 'Valid for 10 minutes',
                preheader: `Your Webflora Management verification code is ${otp}.`,
                contentHtml,
                supportEmail: sender.email
            })
        };

        const info = await sendMail(mailOptions);
        console.log(`[sendPasswordResetOTP] Successfully sent OTP to ${email} via ${info.provider} (MessageId: ${info.messageId})`);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        console.error('[sendPasswordResetOTP Error]:', error.message);
        return { success: false, error: error.message };
    }
};

/**
 * Generic document sender for Invoices, Purchase Orders, and business documents
 */
export const sendDocumentEmail = async ({
    email,
    documentType = 'Document',
    documentNo = 'DOC-001',
    clientName = 'Client',
    subject,
    message,
    amount,
    pdfBase64,
    pdfBuffer,
    pdfUrl
}) => {
    try {
        if (!isValidEmail(email)) {
            return { success: false, error: 'Invalid recipient email address' };
        }

        const lockKey = `doc:${email}:${documentType}:${documentNo}`;
        if (isDuplicateSend(lockKey, 10)) {
            return { success: true, message: `${documentType} email was already dispatched recently.`, duplicate: true };
        }

        const sender = getSenderDetails();

        const cleanSubject = subject || `${documentType} ${documentNo} - Webflora Technologies`;
        const customMessage = message || `Please find attached ${documentType} ${documentNo} from Webflora Technologies.`;
        const filename = `${documentType}_${documentNo}.pdf`.replace(/[^a-zA-Z0-9._-]/g, '_');

        const attachments = [];
        if (pdfBuffer) {
            attachments.push({
                filename,
                content: pdfBuffer,
                contentType: 'application/pdf'
            });
        } else if (pdfBase64) {
            attachments.push({
                filename,
                content: Buffer.from(pdfBase64, 'base64'),
                contentType: 'application/pdf'
            });
        }

        const downloadUrl = pdfUrl || null;

        const contentHtml = `
            <p style="margin: 0 0 16px 0;">Hi <strong style="color: #0f172a;">${escapeHtml(clientName)}</strong>,</p>
            <p style="margin: 0 0 18px 0;">
                ${formatMultilineHtml(customMessage)}
            </p>

            ${buildDetailTable([
            { label: 'Document Type', value: documentType },
            { label: 'Reference No.', value: documentNo },
            amount ? { label: 'Amount', value: amount, highlight: true } : null
        ])}

            ${downloadUrl ? buildButton(downloadUrl, `Download ${documentType} PDF`) : ''}

            ${attachments.length > 0 ? buildAttachmentNotice(filename, `Official ${documentType} PDF for your records.`) : ''}

            <p style="margin: 18px 0 0 0; font-size: 13px; color: #64748b;">
                Reply to this email if you need any clarification.
            </p>
        `;

        const mailOptions = {
            from: sender.from,
            to: email,
            replyTo: sender.replyTo,
            subject: cleanSubject,
            text: `Hi ${clientName},\n\n${customMessage}\n\nDocument Type: ${documentType}\nReference No.: ${documentNo}${amount ? `\nAmount: ${amount}` : ''}${downloadUrl ? `\nDownload PDF: ${downloadUrl}` : ''}\n\nWebflora Technologies`,
            html: buildEmailTemplate({
                category: documentType,
                title: `${documentType} ${documentNo}`,
                subtitle: 'Webflora Technologies',
                preheader: `${documentType} ${documentNo}${amount ? ` (${amount})` : ''} from Webflora Technologies.`,
                contentHtml,
                supportEmail: sender.email
            }),
            attachments
        };

        const info = await sendMail(mailOptions);
        console.log(`[sendDocumentEmail] Successfully sent ${documentType} ${documentNo} to ${email} via ${info.provider} (MessageId: ${info.messageId})`);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        console.error('[sendDocumentEmail Error]:', error.message);
        return { success: false, error: error.message };
    }
};

/**
 * Sends a notification email to all staff/roles with Lead access when a new lead is added
 */
export const sendNewLeadEmail = async (recipients, leadData) => {
    try {
        if (!recipients || (Array.isArray(recipients) && recipients.length === 0)) {
            console.log('[sendNewLeadEmail] No recipients with lead access found to notify.');
            return { success: false, message: 'No recipients provided' };
        }

        const validRecipients = (Array.isArray(recipients) ? recipients : [recipients])
            .map((r) => (typeof r === 'string' ? { email: r.trim() } : { email: r?.email?.trim(), name: r?.name }))
            .filter((r) => isValidEmail(r.email));

        if (validRecipients.length === 0) {
            console.log('[sendNewLeadEmail] No valid recipient email addresses.');
            return { success: false, message: 'No valid recipient emails' };
        }

        const sender = getSenderDetails();
        const frontendUrl = process.env.FRONTEND_URL || 'https://crm.webfloratechnologies.com';

        const {
            leadName,
            contactNumber,
            email: leadEmail,
            address,
            source,
            notes,
            interestStatus = 'Pending',
            followUpDate,
            createdByName = 'Staff',
            createdByRole = 'User'
        } = leadData;

        const formattedFollowUp = followUpDate
            ? new Date(followUpDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
            : 'Not scheduled';

        const contactPhoneHtml = contactNumber
            ? `<a href="tel:${escapeHtml(contactNumber)}" style="color: #0f172a; text-decoration: none;">${escapeHtml(contactNumber)}</a>`
            : 'N/A';

        const leadEmailHtml = leadEmail
            ? `<a href="mailto:${escapeHtml(leadEmail)}" style="color: #ff4e1b; text-decoration: none;">${escapeHtml(leadEmail)}</a>`
            : '<span style="color: #94a3b8;">Not provided</span>';

        const statusBadgeHtml = `<span style="display: inline-block; padding: 2px 10px; border-radius: 9999px; font-size: 12px; font-weight: 600; background-color: #fff7ed; color: #c2410c; border: 1px solid #fed7aa;">${escapeHtml(interestStatus)}</span>`;

        const contentHtml = `
            <p style="margin: 0 0 18px 0;">
                <strong style="color: #0f172a;">${escapeHtml(createdByName)}</strong> (${escapeHtml(createdByRole)}) added a new lead to the CRM.
            </p>

            ${buildDetailTable([
            { label: 'Client / Company', value: leadName },
            { label: 'Phone', value: contactPhoneHtml, rawHtml: true },
            { label: 'Email', value: leadEmailHtml, rawHtml: true },
            source ? { label: 'Source', value: source } : null,
            address ? { label: 'Location', value: address } : null,
            { label: 'Interest Status', value: statusBadgeHtml, rawHtml: true },
            { label: 'Next Follow-Up', value: formattedFollowUp },
            notes ? { label: 'Notes', value: notes } : null
        ])}

            ${buildButton(`${frontendUrl}/leads`, 'View Lead in CRM')}
        `;

        const recipientEmails = [...new Set(validRecipients.map((r) => r.email))];

        const mailOptions = {
            from: sender.from,
            to: sender.email,
            bcc: recipientEmails,
            replyTo: sender.replyTo,
            subject: `New Lead: ${leadName} - Webflora CRM`,
            text: `New lead "${leadName}" added by ${createdByName} (${createdByRole}).\nPhone: ${contactNumber}\nEmail: ${leadEmail || 'N/A'}\nInterest: ${interestStatus}\nNext Follow-up: ${formattedFollowUp}\n\nOpen CRM: ${frontendUrl}/leads`,
            html: buildEmailTemplate({
                category: 'CRM Notification',
                title: leadName,
                subtitle: `Added by ${createdByName} (${createdByRole})`,
                preheader: `New lead ${leadName} (${interestStatus}) added by ${createdByName}.`,
                contentHtml,
                supportEmail: sender.email
            })
        };

        const info = await sendMail(mailOptions);
        console.log(`[sendNewLeadEmail] Notification delivered to ${recipientEmails.length} recipient(s) for lead "${leadName}" via ${info.provider} (MessageId: ${info.messageId})`);
        return { success: true, messageId: info.messageId, count: recipientEmails.length };
    } catch (error) {
        console.error('[sendNewLeadEmail Error]:', error.message);
        return { success: false, error: error.message };
    }
};
