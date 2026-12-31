import { z } from 'zod';
import {
  AGE_UNITS,
  ALL_PERMISSION_KEYS,
  CHARGE_TYPES,
  EMERGENCY_TAGS,
  GENDERS,
  RELATION_VALUES,
} from './constants.js';

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
  remember: z.boolean().optional().default(false),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const emergencyUpdateSchema = z.object({
  emergency: z.enum(['yes', 'no'], {
    errorMap: () => ({ message: 'Please select Yes or No' }),
  }),
});

export type EmergencyUpdateInput = z.infer<typeof emergencyUpdateSchema>;

export const pricingPolicySchema = z.object({
  opdGeneralPaidAmount: z.coerce.number().min(0).max(10000),
  opdEmergencyPaidAmount: z.coerce.number().min(0).max(10000),
  ipdPaidAmount: z.coerce.number().min(0).max(10000),
});

export type PricingPolicyInput = z.infer<typeof pricingPolicySchema>;

export const smtpSettingsSchema = z
  .object({
    provider: z.enum(['smtp', 'gmail_script']).default('smtp'),
    host: z.string().trim().max(255).optional().default(''),
    port: z.coerce.number().int().min(1, 'Invalid port').max(65535, 'Invalid port').optional().default(587),
    secure: z.boolean().default(false),
    user: z.string().trim().max(255).optional().default(''),
    password: z.string().max(500).optional().default(''),
    gmailScriptUrl: z.string().trim().max(500).optional().default(''),
    gmailScriptSecret: z.string().max(500).optional().default(''),
    from: z.string().trim().min(1, 'From email is required').max(255),
    appLoginUrl: z
      .string()
      .trim()
      .max(500)
      .optional()
      .default('')
      .refine(
        (v) => v === '' || /^https?:\/\/.+/i.test(v),
        'Login URL must start with http:// or https://'
      ),
  })
  .superRefine((data, ctx) => {
    if (data.provider === 'smtp') {
      if (!data.host) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['host'],
          message: 'SMTP host is required',
        });
      }
      if (!data.user) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['user'],
          message: 'SMTP username / email is required',
        });
      }
    } else if (data.provider === 'gmail_script') {
      if (!data.gmailScriptUrl) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['gmailScriptUrl'],
          message: 'Google Apps Script Web App URL is required',
        });
      } else if (!/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec(\?.*)?$/i.test(data.gmailScriptUrl)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['gmailScriptUrl'],
          message: 'URL must look like https://script.google.com/macros/s/.../exec',
        });
      }
    }
  });

export type SmtpSettingsInput = z.infer<typeof smtpSettingsSchema>;

export const smtpTestSchema = z.object({
  toEmail: z.string().trim().email('Please enter a valid recipient email'),
});

export type SmtpTestInput = z.infer<typeof smtpTestSchema>;

const logoDataUrlSchema = z
  .string()
  .max(1_400_000, 'Logo image must be smaller than 1 MB')
  .refine(
    (v) => v === '' || /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(v),
    'Logo must be a valid PNG, JPG, or WebP image'
  )
  .nullable()
  .optional();

export const hospitalBrandingSchema = z.object({
  brandTitle: z.string().trim().min(1, 'Brand title is required').max(120),
  committeeHindi: z.string().trim().min(1, 'Committee title (Hindi) is required').max(200),
  nameHindi: z.string().trim().min(1, 'Hospital name (Hindi) is required').max(255),
  addressHindi: z.string().trim().min(1, 'Hospital address (Hindi) is required').max(255),
  englishName: z.string().trim().min(1, 'Hospital name (English) is required').max(255),
  englishDistrict: z.string().trim().min(1, 'District/address (English) is required').max(255),
  registrationSuffix: z.string().trim().min(1, 'Registration suffix is required').max(40),
  validityNote: z.string().trim().min(1, 'Validity note is required').max(255),
  opdTimings: z.string().trim().min(1, 'OPD timings are required').max(255),
  ipdFooterHindi: z.string().trim().min(1, 'IPD footer text is required').max(255),
  emergencyCallNo: z.string().trim().min(1, 'Emergency number is required').max(60),
  leftLogo: logoDataUrlSchema,
  rightLogo: logoDataUrlSchema,
  resetLeftLogo: z.boolean().optional().default(false),
  resetRightLogo: z.boolean().optional().default(false),
});

export type HospitalBrandingInput = z.infer<typeof hospitalBrandingSchema>;

const baseOpdFields = {
  patientName: z.string().trim().min(1, "Patient's name is required").max(255),
  gender: z.enum(GENDERS, {
    errorMap: () => ({ message: 'Please select gender' }),
  }),
  age: z.coerce
    .number({ invalid_type_error: 'Age must be a number' })
    .int('Age must be a whole number')
    .min(0, 'Age cannot be negative')
    .max(150, 'Age must be 150 or less'),
  ageUnit: z.enum(AGE_UNITS).default('Year'),
  relation: z.enum(RELATION_VALUES).or(z.literal('')).default('S/O'),
  relationName: z.string().trim().min(1, 'Father/Husband name is required').max(255),
  mobileNo: z
    .string()
    .trim()
    .max(20)
    .optional()
    .default('')
    .refine((v) => v === '' || /^\d{10}$/.test(v), 'Mobile number must be 10 digits'),
  address: z.string().trim().min(1, 'Address is required').max(255),
  area: z.enum(['', 'RURAL', 'URBAN']).optional().default(''),
  caste: z.string().trim().max(100).optional().default(''),
  disease: z.string().trim().min(1, 'Please select a disease').max(255),
  mlcPmlc: z.enum(['NONE', 'MLC', 'PMLC', '']).optional().default('NONE'),
  charges: z.enum(CHARGE_TYPES, {
    errorMap: () => ({ message: 'Please select charge type (PAID or FREE)' }),
  }),
  freeOption: z.string().trim().max(100).nullable().optional().default(null),
  freeDocumentNo: z.string().trim().max(100).nullable().optional().default(null),
  date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
    .optional(),
  time: z.string().trim().max(30).optional(),
};

export const opdCreateSchema = z
  .object(baseOpdFields)
  .superRefine((data, ctx) => {
    if (data.charges === 'FREE' && (!data.freeOption || data.freeOption.trim() === '')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['freeOption'],
        message: 'Please select a free category option',
      });
    }
  });

export type OpdCreateInput = z.infer<typeof opdCreateSchema>;

export const opdUpdateSchema = z
  .object({
    ...baseOpdFields,
    tags: z.enum(EMERGENCY_TAGS).optional(),
    preserveExistingCharge: z.boolean().optional().default(false),
    chargeChanged: z.boolean().optional().default(false),
  })
  .superRefine((data, ctx) => {
    if (data.charges === 'FREE' && !data.preserveExistingCharge && (!data.freeOption || data.freeOption.trim() === '')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['freeOption'],
        message: 'Please select a free category option',
      });
    }
  });

export type OpdUpdateInput = z.infer<typeof opdUpdateSchema>;

export const ipdCreateSchema = z.object({
  opdId: z.coerce.number().int().positive('Please enter a valid OPD ID'),
  referedDr: z.string().trim().min(1, 'Please select a referring doctor').max(255),
  wardType: z.string().trim().min(1, 'Please select a ward type').max(100),
  wardNumber: z
    .union([z.coerce.number().int().min(0).max(999), z.literal(''), z.null()])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v)),
});

export type IpdCreateInput = z.infer<typeof ipdCreateSchema>;

export const doctorCreateSchema = z.object({
  nameEn: z.string().trim().min(1, 'Doctor name (English) is required').max(255),
  nameHi: z.string().trim().max(255).optional().default(''),
  mobile: z
    .string()
    .trim()
    .min(1, 'Mobile number is required')
    .regex(/^\d{10}$/, 'Please enter a valid 10-digit mobile number'),
  isActive: z.boolean().optional().default(true),
});

export type DoctorCreateInput = z.infer<typeof doctorCreateSchema>;
export const doctorUpdateSchema = doctorCreateSchema;
export type DoctorUpdateInput = z.infer<typeof doctorUpdateSchema>;

const permissionEnum = z.enum(ALL_PERMISSION_KEYS as [string, ...string[]]);

export const staffCreateSchema = z.object({
  name: z.string().trim().min(1, 'Staff name is required').max(255),
  email: z.string().trim().toLowerCase().email('Please enter a valid email address').max(255),
  role: z.enum(['admin', 'user']).default('user'),
  permissions: z.array(permissionEnum).optional(),
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters')
    .max(128)
    .optional()
    .or(z.literal('')),
  sendEmail: z.boolean().optional().default(true),
});

export type StaffCreateInput = z.infer<typeof staffCreateSchema>;

export const staffUpdateSchema = z.object({
  name: z.string().trim().min(1, 'Staff name is required').max(255),
  email: z.string().trim().toLowerCase().email('Please enter a valid email address').max(255),
  role: z.enum(['admin', 'user']).default('user'),
  permissions: z.array(permissionEnum).optional(),
  password: z
    .string()
    .min(6, 'New password must be at least 6 characters')
    .max(128)
    .optional()
    .or(z.literal('')),
  sendEmail: z.boolean().optional().default(false),
});

export type StaffUpdateInput = z.infer<typeof staffUpdateSchema>;

export const reportQuerySchema = z
  .object({
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be YYYY-MM-DD'),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'End date must be YYYY-MM-DD'),
  })
  .refine((data) => data.startDate <= data.endDate, {
    message: 'Start date cannot be later than end date',
    path: ['endDate'],
  });

export type ReportQueryInput = z.infer<typeof reportQuerySchema>;

export const opdListQuerySchema = z.object({
  draw: z.coerce.number().int().min(0).optional().default(0),
  start: z.coerce.number().int().min(0).optional().default(0),
  length: z.coerce.number().int().min(1).max(500).optional().default(10),
  search: z.string().trim().max(120).optional().default(''),
  date: z
    .string()
    .trim()
    .optional()
    .default('')
    .refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Date must be YYYY-MM-DD'),
  sortBy: z
    .enum([
      'sno',
      'sr',
      'opdId',
      'pesientname',
      'fatherhusband',
      'mobileno',
      'desease',
      'pdate',
      'tags',
      'created_by_name',
    ])
    .optional()
    .default('opdId'),
  sortDir: z.enum(['asc', 'desc']).optional().default('desc'),
});

export type OpdListQueryInput = z.infer<typeof opdListQuerySchema>;

export const ipdListQuerySchema = z.object({
  draw: z.coerce.number().int().min(0).optional().default(0),
  start: z.coerce.number().int().min(0).optional().default(0),
  length: z.coerce.number().int().min(1).max(500).optional().default(10),
  search: z.string().trim().max(120).optional().default(''),
  date: z
    .string()
    .trim()
    .optional()
    .default('')
    .refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Date must be YYYY-MM-DD'),
  sortBy: z
    .enum(['ipdno', 'opdnumber', 'pesientname', 'refered_dr', 'wordtype', 'ipd_date'])
    .optional()
    .default('ipdno'),
  sortDir: z.enum(['asc', 'desc']).optional().default('desc'),
});

export type IpdListQueryInput = z.infer<typeof ipdListQuerySchema>;
