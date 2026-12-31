import { DataTypes, Model, type Optional, type Sequelize } from 'sequelize';

export interface UserAttributes {
  id: number;
  name: string;
  email: string;
  email_verified_at: Date | null;
  password: string;
  role: 'admin' | 'user';
  permissions: string | null;
  remember_token: string | null;
  created_at?: Date | null;
  updated_at?: Date | null;
}

export class User extends Model<
  UserAttributes,
  Optional<UserAttributes, 'id' | 'email_verified_at' | 'role' | 'permissions' | 'remember_token'>
> {
  declare id: number;
  declare name: string;
  declare email: string;
  declare email_verified_at: Date | null;
  declare password: string;
  declare role: 'admin' | 'user';
  declare permissions: string | null;
  declare remember_token: string | null;
  declare created_at: Date | null;
  declare updated_at: Date | null;
}

export interface PatientAttributes {
  sno: number;
  sr: number;
  opdId: number | null;
  pdate: string | null;
  ptime: string | null;
  pesientname: string | null;
  gender: string | null;
  age: number | null;
  ymd: string | null;
  fatherhusband: string | null;
  relation: string | null;
  relation_name: string | null;
  mobileno: string | null;
  address: string | null;
  area: string | null;
  caste: string | null;
  desease: string | null;
  mlc_pmlc: string | null;
  charges: string | null;
  chargesamount: string | null;
  free_option: string | null;
  free_document_no: string | null;
  tags: string | null;
  created_by_user_id: number | null;
  created_by_name: string | null;
  created_at?: Date | null;
  updated_at?: Date | null;
}

export class PatientDetail extends Model<
  PatientAttributes,
  Optional<
    PatientAttributes,
    | 'sno'
    | 'opdId'
    | 'pdate'
    | 'ptime'
    | 'pesientname'
    | 'gender'
    | 'age'
    | 'ymd'
    | 'fatherhusband'
    | 'relation'
    | 'relation_name'
    | 'mobileno'
    | 'address'
    | 'area'
    | 'caste'
    | 'desease'
    | 'mlc_pmlc'
    | 'charges'
    | 'chargesamount'
    | 'free_option'
    | 'free_document_no'
    | 'tags'
    | 'created_by_user_id'
    | 'created_by_name'
  >
> {
  declare sno: number;
  declare sr: number;
  declare opdId: number | null;
  declare pdate: string | null;
  declare ptime: string | null;
  declare pesientname: string | null;
  declare gender: string | null;
  declare age: number | null;
  declare ymd: string | null;
  declare fatherhusband: string | null;
  declare relation: string | null;
  declare relation_name: string | null;
  declare mobileno: string | null;
  declare address: string | null;
  declare area: string | null;
  declare caste: string | null;
  declare desease: string | null;
  declare mlc_pmlc: string | null;
  declare charges: string | null;
  declare chargesamount: string | null;
  declare free_option: string | null;
  declare free_document_no: string | null;
  declare tags: string | null;
  declare created_by_user_id: number | null;
  declare created_by_name: string | null;
  declare created_at: Date | null;
  declare updated_at: Date | null;
}

export interface IpdAttributes {
  sno: number;
  opdnumber: number | null;
  sr_no: number | null;
  ipdno: number | null;
  refered_dr: string | null;
  wordno: number | null;
  wordtype: string | null;
  ipdamount: number | null;
  ipdamount_type: string | null;
  ipd_date: string | null;
  ipd: string | null;
  created_at?: Date | null;
  updated_at?: Date | null;
}

export class IpdDetail extends Model<
  IpdAttributes,
  Optional<
    IpdAttributes,
    | 'sno'
    | 'opdnumber'
    | 'sr_no'
    | 'ipdno'
    | 'refered_dr'
    | 'wordno'
    | 'wordtype'
    | 'ipdamount'
    | 'ipdamount_type'
    | 'ipd_date'
    | 'ipd'
  >
> {
  declare sno: number;
  declare opdnumber: number | null;
  declare sr_no: number | null;
  declare ipdno: number | null;
  declare refered_dr: string | null;
  declare wordno: number | null;
  declare wordtype: string | null;
  declare ipdamount: number | null;
  declare ipdamount_type: string | null;
  declare ipd_date: string | null;
  declare ipd: string | null;
  declare created_at: Date | null;
  declare updated_at: Date | null;
}

export interface DoctorAttributes {
  id: number;
  name_en: string;
  name_hi: string | null;
  mobile: string | null;
  is_active: number | boolean;
  created_at?: Date | null;
  updated_at?: Date | null;
}

export class Doctor extends Model<
  DoctorAttributes,
  Optional<DoctorAttributes, 'id' | 'name_hi' | 'mobile' | 'is_active'>
> {
  declare id: number;
  declare name_en: string;
  declare name_hi: string | null;
  declare mobile: string | null;
  declare is_active: number | boolean;
  declare created_at: Date | null;
  declare updated_at: Date | null;
}

export interface EmergencyAttributes {
  id: number;
  emergency: 'yes' | 'no';
  created_at?: Date | null;
  updated_at?: Date | null;
}

export class Emergency extends Model<
  EmergencyAttributes,
  Optional<EmergencyAttributes, 'id'>
> {
  declare id: number;
  declare emergency: 'yes' | 'no';
  declare created_at: Date | null;
  declare updated_at: Date | null;
}

export interface DocumentCounterAttributes {
  name: string;
  current_value: number;
  created_at?: Date | null;
  updated_at?: Date | null;
}

export class DocumentCounter extends Model<DocumentCounterAttributes> {
  declare name: string;
  declare current_value: number;
  declare created_at: Date | null;
  declare updated_at: Date | null;
}

export interface HospitalSettingAttributes {
  setting_key: string;
  setting_value: string;
  created_at?: Date | null;
  updated_at?: Date | null;
}

export class HospitalSetting extends Model<HospitalSettingAttributes> {
  declare setting_key: string;
  declare setting_value: string;
  declare created_at: Date | null;
  declare updated_at: Date | null;
}

export interface HospitalBrandingAttributes {
  id: number;
  brand_title: string | null;
  committee_hindi: string | null;
  name_hindi: string | null;
  address_hindi: string | null;
  english_name: string | null;
  english_district: string | null;
  registration_suffix: string | null;
  validity_note: string | null;
  opd_timings: string | null;
  ipd_footer_hindi: string | null;
  emergency_call_no: string | null;
  left_logo: string | null;
  right_logo: string | null;
  created_at?: Date | null;
  updated_at?: Date | null;
}

export class HospitalBranding extends Model<HospitalBrandingAttributes> {
  declare id: number;
  declare brand_title: string | null;
  declare committee_hindi: string | null;
  declare name_hindi: string | null;
  declare address_hindi: string | null;
  declare english_name: string | null;
  declare english_district: string | null;
  declare registration_suffix: string | null;
  declare validity_note: string | null;
  declare opd_timings: string | null;
  declare ipd_footer_hindi: string | null;
  declare emergency_call_no: string | null;
  declare left_logo: string | null;
  declare right_logo: string | null;
  declare created_at: Date | null;
  declare updated_at: Date | null;
}

export interface AuditLogAttributes {
  id: number;
  user_id: number | null;
  user_name: string;
  user_role: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  summary: string;
  ip_address: string | null;
  created_at?: Date | null;
}

export class AuditLog extends Model<
  AuditLogAttributes,
  Optional<AuditLogAttributes, 'id' | 'user_id' | 'entity_id' | 'ip_address' | 'created_at'>
> {
  declare id: number;
  declare user_id: number | null;
  declare user_name: string;
  declare user_role: string;
  declare action: string;
  declare entity_type: string;
  declare entity_id: string | null;
  declare summary: string;
  declare ip_address: string | null;
  declare created_at: Date | null;
}

export function initModels(sequelize: Sequelize): void {
  User.init(
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      name: { type: DataTypes.STRING(255), allowNull: false },
      email: { type: DataTypes.STRING(255), allowNull: false, unique: true },
      email_verified_at: { type: DataTypes.DATE, allowNull: true },
      password: { type: DataTypes.STRING(255), allowNull: false },
      role: { type: DataTypes.STRING(50), allowNull: false, defaultValue: 'user' },
      permissions: { type: DataTypes.TEXT, allowNull: true },
      remember_token: { type: DataTypes.STRING(100), allowNull: true },
    },
    {
      sequelize,
      tableName: 'users',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    }
  );

  PatientDetail.init(
    {
      sno: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      sr: { type: DataTypes.INTEGER, allowNull: false },
      opdId: { type: DataTypes.INTEGER, allowNull: true, unique: true },
      pdate: { type: DataTypes.DATEONLY, allowNull: true },
      ptime: { type: DataTypes.STRING(20), allowNull: true },
      pesientname: { type: DataTypes.STRING(255), allowNull: true },
      gender: { type: DataTypes.STRING(255), allowNull: true },
      age: { type: DataTypes.INTEGER, allowNull: true },
      ymd: { type: DataTypes.STRING(255), allowNull: true },
      fatherhusband: { type: DataTypes.STRING(255), allowNull: true },
      relation: { type: DataTypes.STRING(10), allowNull: true },
      relation_name: { type: DataTypes.STRING(255), allowNull: true },
      mobileno: { type: DataTypes.STRING(255), allowNull: true },
      address: { type: DataTypes.STRING(255), allowNull: true },
      area: { type: DataTypes.STRING(255), allowNull: true },
      caste: { type: DataTypes.STRING(255), allowNull: true },
      desease: { type: DataTypes.STRING(255), allowNull: true },
      mlc_pmlc: { type: DataTypes.STRING(255), allowNull: true },
      charges: { type: DataTypes.STRING(255), allowNull: true },
      chargesamount: { type: DataTypes.STRING(255), allowNull: true },
      free_option: { type: DataTypes.STRING(255), allowNull: true },
      free_document_no: { type: DataTypes.STRING(100), allowNull: true },
      tags: { type: DataTypes.STRING(255), allowNull: true },
      created_by_user_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
      created_by_name: { type: DataTypes.STRING(255), allowNull: true },
    },
    {
      sequelize,
      tableName: 'pasient_details',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    }
  );

  IpdDetail.init(
    {
      sno: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      opdnumber: { type: DataTypes.INTEGER, allowNull: true, unique: true },
      sr_no: { type: DataTypes.INTEGER, allowNull: true },
      ipdno: { type: DataTypes.INTEGER, allowNull: true, unique: true },
      refered_dr: { type: DataTypes.STRING(255), allowNull: true },
      wordno: { type: DataTypes.INTEGER, allowNull: true },
      wordtype: { type: DataTypes.STRING(255), allowNull: true },
      ipdamount: { type: DataTypes.INTEGER, allowNull: true },
      ipdamount_type: { type: DataTypes.STRING(255), allowNull: true },
      ipd_date: { type: DataTypes.DATEONLY, allowNull: true },
      ipd: { type: DataTypes.STRING(20), allowNull: true },
    },
    {
      sequelize,
      tableName: 'ipd_details',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    }
  );

  Doctor.init(
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      name_en: { type: DataTypes.STRING(255), allowNull: false },
      name_hi: { type: DataTypes.STRING(255), allowNull: true },
      mobile: { type: DataTypes.STRING(20), allowNull: true },
      is_active: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    },
    {
      sequelize,
      tableName: 'doctors',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    }
  );

  Emergency.init(
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      emergency: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'no' },
    },
    {
      sequelize,
      tableName: 'emergency',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    }
  );

  DocumentCounter.init(
    {
      name: { type: DataTypes.STRING(100), primaryKey: true },
      current_value: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
    },
    {
      sequelize,
      tableName: 'document_counters',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    }
  );

  HospitalSetting.init(
    {
      setting_key: { type: DataTypes.STRING(100), primaryKey: true },
      setting_value: { type: DataTypes.STRING(500), allowNull: false },
    },
    {
      sequelize,
      tableName: 'hospital_settings',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    }
  );

  HospitalBranding.init(
    {
      id: { type: DataTypes.INTEGER, primaryKey: true },
      brand_title: { type: DataTypes.STRING(120), allowNull: true },
      committee_hindi: { type: DataTypes.STRING(200), allowNull: true },
      name_hindi: { type: DataTypes.STRING(255), allowNull: true },
      address_hindi: { type: DataTypes.STRING(255), allowNull: true },
      english_name: { type: DataTypes.STRING(255), allowNull: true },
      english_district: { type: DataTypes.STRING(255), allowNull: true },
      registration_suffix: { type: DataTypes.STRING(40), allowNull: true },
      validity_note: { type: DataTypes.STRING(255), allowNull: true },
      opd_timings: { type: DataTypes.STRING(255), allowNull: true },
      ipd_footer_hindi: { type: DataTypes.STRING(255), allowNull: true },
      emergency_call_no: { type: DataTypes.STRING(60), allowNull: true },
      left_logo: { type: DataTypes.TEXT('medium'), allowNull: true },
      right_logo: { type: DataTypes.TEXT('medium'), allowNull: true },
    },
    {
      sequelize,
      tableName: 'hospital_branding',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    }
  );

  AuditLog.init(
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      user_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
      user_name: { type: DataTypes.STRING(150), allowNull: false },
      user_role: { type: DataTypes.STRING(40), allowNull: false },
      action: { type: DataTypes.STRING(60), allowNull: false },
      entity_type: { type: DataTypes.STRING(60), allowNull: false },
      entity_id: { type: DataTypes.STRING(80), allowNull: true },
      summary: { type: DataTypes.STRING(500), allowNull: false },
      ip_address: { type: DataTypes.STRING(80), allowNull: true },
    },
    {
      sequelize,
      tableName: 'audit_logs',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: false,
    }
  );
}
