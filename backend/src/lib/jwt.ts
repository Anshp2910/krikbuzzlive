import jwt from 'jsonwebtoken';
import { env } from '../config/env';

type Role = 'ADMIN' | 'FAN';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

interface JwtPayload {
  sub: string;
  email: string;
  name: string;
  role: Role;
}

function effectiveJwtSecret(): string {
  const raw = env.JWT_SECRET.trim();
  if (raw.length >= 32) {
    return raw;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'JWT_SECRET is too short for production use. Set a 32+ character secret and restart.',
    );
  }
  return 'krikbuzz-development-only-insecure-jwt-secret';
}

export function signAuthToken(user: AuthUser): string {
  const payload: JwtPayload = {
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  };

  return jwt.sign(payload, effectiveJwtSecret(), {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export function verifyAuthToken(token: string): AuthUser {
  const decoded = jwt.verify(token, effectiveJwtSecret()) as jwt.JwtPayload & Partial<JwtPayload>;

  if (!decoded.sub || !decoded.email || !decoded.name || !decoded.role) {
    throw new Error('Invalid token payload');
  }

  return {
    id: decoded.sub,
    email: decoded.email,
    name: decoded.name,
    role: decoded.role,
  };
}
