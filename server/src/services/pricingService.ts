import {
  DEFAULT_PRICING_POLICY,
  type EmergencyTag,
  type PricingPolicy,
} from '@hospital/shared';
import { Emergency, HospitalSetting } from '../db/models.js';

const KEY_OPD_GENERAL = 'opd_general_paid_amount';
const KEY_OPD_EMERGENCY = 'opd_emergency_paid_amount';
const KEY_IPD_PAID = 'ipd_paid_amount';

function parsePositiveAmount(raw: string | undefined, fallback: number): number {
  if (raw === undefined) return fallback;
  const num = Number(raw);
  return Number.isFinite(num) && num >= 0 ? num : fallback;
}

export async function getPricingPolicy(): Promise<PricingPolicy> {
  const rows = await HospitalSetting.findAll({
    where: {
      setting_key: [KEY_OPD_GENERAL, KEY_OPD_EMERGENCY, KEY_IPD_PAID],
    },
  });
  const map = new Map(rows.map((r) => [r.setting_key, r.setting_value]));
  return {
    opdGeneralPaidAmount: parsePositiveAmount(
      map.get(KEY_OPD_GENERAL),
      DEFAULT_PRICING_POLICY.opdGeneralPaidAmount
    ),
    opdEmergencyPaidAmount: parsePositiveAmount(
      map.get(KEY_OPD_EMERGENCY),
      DEFAULT_PRICING_POLICY.opdEmergencyPaidAmount
    ),
    ipdPaidAmount: parsePositiveAmount(
      map.get(KEY_IPD_PAID),
      DEFAULT_PRICING_POLICY.ipdPaidAmount
    ),
  };
}

export async function updatePricingPolicy(policy: PricingPolicy): Promise<PricingPolicy> {
  await HospitalSetting.upsert({
    setting_key: KEY_OPD_GENERAL,
    setting_value: String(policy.opdGeneralPaidAmount),
  });
  await HospitalSetting.upsert({
    setting_key: KEY_OPD_EMERGENCY,
    setting_value: String(policy.opdEmergencyPaidAmount),
  });
  await HospitalSetting.upsert({
    setting_key: KEY_IPD_PAID,
    setting_value: String(policy.ipdPaidAmount),
  });
  return getPricingPolicy();
}

export async function getEmergencyMode(): Promise<'yes' | 'no'> {
  const row = await Emergency.findOne({ order: [['id', 'ASC']] });
  return row?.emergency === 'yes' ? 'yes' : 'no';
}

export function resolveOpdCharge(options: {
  charges: 'PAID' | 'FREE';
  emergency: 'yes' | 'no';
  policy: PricingPolicy;
  freeOption?: string | null;
  tagOverride?: EmergencyTag;
}): {
  charges: 'PAID' | 'FREE';
  chargesAmount: number;
  freeOption: string | null;
  tags: EmergencyTag;
} {
  const tags: EmergencyTag =
    options.tagOverride ?? (options.emergency === 'yes' ? 'emergency' : 'general');

  if (options.charges === 'FREE') {
    return {
      charges: 'FREE',
      chargesAmount: 0,
      freeOption: options.freeOption ? options.freeOption.trim() : null,
      tags,
    };
  }

  const amount =
    tags === 'emergency'
      ? options.policy.opdEmergencyPaidAmount
      : options.policy.opdGeneralPaidAmount;

  return {
    charges: 'PAID',
    chargesAmount: amount,
    freeOption: null, // Never persist stale free_option for PAID entries
    tags,
  };
}
