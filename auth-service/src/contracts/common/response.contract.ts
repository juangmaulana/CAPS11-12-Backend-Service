import { Type, type Static, type TSchema } from 'typebox';

export const ErrorResponseSchema = Type.Object({
  success: Type.Literal(false),
  error: Type.Object({
    statusCode: Type.Number(),
    code: Type.String(),
    message: Type.String()
  }),
});
export type ErrorResponse = Static<typeof ErrorResponseSchema>;

export const SuccessResponseSchema = <T extends TSchema>(dataSchema: T) => Type.Object({
  success: Type.Literal(true),
  data: dataSchema,
});
export type SuccessResponse<T> = {
  success: true;
  data: T;
};
