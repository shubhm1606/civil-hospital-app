import { Sequelize } from 'sequelize';
import { env } from '../config/env.js';

export function createSequelizeInstance(override?: {
  dialect: 'mysql' | 'mariadb' | 'sqlite';
  storage?: string;
}): Sequelize {
  const dialect = override?.dialect ?? env.dbDialect;

  if (dialect === 'sqlite') {
    return new Sequelize({
      dialect: 'sqlite',
      storage: override?.storage ?? env.dbStorage,
      logging: false,
      define: {
        underscored: false,
      },
      pool: {
        max: 1,
        min: 1,
        idle: 10000,
      },
    });
  }

  return new Sequelize(env.dbName, env.dbUser, env.dbPassword, {
    host: env.dbHost,
    port: env.dbPort,
    dialect,
    logging: false,
    timezone: '+05:30',
    pool: {
      max: 15,
      min: 2,
      acquire: 30000,
      idle: 10000,
    },
    dialectOptions: {
      charset: 'utf8mb4',
      dateStrings: true,
      typeCast: true,
      ...(env.dbSsl
        ? {
            ssl: {
              minVersion: 'TLSv1.2',
              rejectUnauthorized: true,
            },
          }
        : {}),
    },
  });
}

let activeSequelize: Sequelize = createSequelizeInstance();

export function getSequelize(): Sequelize {
  return activeSequelize;
}

export function setSequelizeInstance(instance: Sequelize): void {
  activeSequelize = instance;
}
