import { authConfig } from '@/config/auth.js';
import type { CookieSerializeOptions } from '@fastify/cookie';
import type { FastifyReply } from 'fastify';

export function setCookie(
  reply: FastifyReply,
  name: string, 
  value: string, 
  options?: CookieSerializeOptions
) {
  reply.setCookie(name, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: authConfig.refreshTokenTtl,
    ...options
  });
}

export function clearCookie(
  reply: FastifyReply,
  name: string, 
  options?: CookieSerializeOptions
) {
  reply.clearCookie(name, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/',
      ...options
    });
}