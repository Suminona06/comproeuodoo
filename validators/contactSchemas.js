import { z } from 'zod';

export const MAX_TEXT_LENGTH = 100;
export const MIN_MESSAGE_LENGTH = 10;
export const MAX_MESSAGE_LENGTH = 3000;
export const VALID_INQUIRY_TYPES = ['inquiry', 'partnership', 'general'];
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PHONE_REGEX = /^[0-9\s+\-()]{7,30}$/;

const optionalTrimmedText = (maxMsg) => z
  .union([z.null(), z.string()])
  .transform((val) => (typeof val === 'string' ? val.trim() || null : null))
  .refine((val) => val === null || val.length <= MAX_TEXT_LENGTH, { message: maxMsg })
  .optional();

export const rfqSubmitSchema = z
  .object({
    name: z
      .string({ message: 'contact.err_required_fields' })
      .trim()
      .min(1, 'contact.err_required_fields')
      .max(MAX_TEXT_LENGTH, 'contact.err_name_max'),
    company: optionalTrimmedText('contact.err_company_max'),
    email: z
      .string({ message: 'contact.err_required_fields' })
      .trim()
      .toLowerCase()
      .min(1, 'contact.err_required_fields')
      .max(MAX_TEXT_LENGTH, 'contact.err_email_max'),
    phone: z
      .string({ message: 'contact.err_required_fields' })
      .trim()
      .min(1, 'contact.err_required_fields'),
    quantity: optionalTrimmedText('contact.err_quantity_max'),
    message: z
      .string({ message: 'contact.err_required_fields' })
      .trim()
      .min(1, 'contact.err_required_fields')
      .min(MIN_MESSAGE_LENGTH, 'contact.err_message_length')
      .max(MAX_MESSAGE_LENGTH, 'contact.err_message_length'),
    type: z
      .enum(VALID_INQUIRY_TYPES, { message: 'contact.err_validation' })
      .optional()
      .default('inquiry')
  })
  .superRefine((data, ctx) => {
    if (!EMAIL_REGEX.test(data.email)) {
      ctx.addIssue({
        code: 'custom',
        path: ['email'],
        message: 'contact.err_email_format'
      });
      return;
    }
    if (!PHONE_REGEX.test(data.phone)) {
      ctx.addIssue({
        code: 'custom',
        path: ['phone'],
        message: 'contact.err_phone_format'
      });
    }
  });
