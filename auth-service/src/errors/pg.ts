// export type PostgresError = {
//   code: string;
//   message: string;
//   detail?: string;
//   table?: string;
//   column?: string;
// };

// export function isPostgresError(err: any): err is { code: string; message: string } {
//   return err && typeof err.code === 'string';
// }

// export function mapPgError(err: any) {
//   if (!isPostgresError(err)) return null;

//   switch (err.code) {
//     case '23505': // unique violation
//       return {
//         statusCode: 409,
//         code: 'DUPLICATE_KEY',
//         message: err.message ?? 'Duplicate record exists',
//       };

//     case '23502': // not null violation
//       return {
//         statusCode: 400,
//         code: 'NOT_NULL_VIOLATION',
//         message: err.message ?? 'Missing required field',
//       };

//     case '23503': // foreign key violation
//       return {
//         statusCode: 409,
//         code: 'FOREIGN_KEY_VIOLATION',
//         message: err.message ?? 'Related record does not exist',
//       };

//     case '42703': // undefined column
//       return {
//         statusCode: 500,
//         code: 'DB_SCHEMA_ERROR',
//         message: err.message ?? 'Database schema mismatch',
//       };

//     default:
//       return {
//         statusCode: 500,
//         code: 'DATABASE_ERROR',
//         message: err.message ?? 'Unexpected database error',
//       };
//   }
// }

// const handlePostgresError = (
//   err: PostgresError,
//   req: FastifyRequest,
//   reply: FastifyReply
// ) => {
//   req.log.error({
//     code: err.code,
//     message: err.message,
//     detail: err.detail,
//     table: err.table,
//     column: err.column,
//   }, 'Postgres error' );


// };