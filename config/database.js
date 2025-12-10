import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

const pool = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});


pool.on('connect', () => {
  console.log(' Database connected successfully');
});

pool.on('error', (err) => {
  console.error(' Unexpected error on idle client', err);
  process.exit(-1);
});

// Generic query function
export const query = async (text, params) => {
  const start = Date.now();
  try {
    const res = await pool.query(text, params);
    const duration = Date.now() - start;
    console.log('Executed query', { text, duration, rows: res.rowCount });
    return res;
  } catch (error) {
    console.error('Database query error:', error);
    throw error;
  }
};


export const getOne = async (text, params) => {
  const result = await query(text, params);
  return result.rows[0];
};


export const getMany = async (text, params) => {
  const result = await query(text, params);
  return result.rows;
};


export const insertOne = async (text, params) => {
  const result = await query(text, params);
  return result.rows[0];
};


export const updateOne = async (text, params) => {
  const result = await query(text, params);
  return result.rows[0];
};


export const deleteOne = async (text, params) => {
  const result = await query(text, params);
  return result.rowCount;
};

export default pool;