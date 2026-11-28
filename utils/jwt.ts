import { SignJWT, jwtVerify } from 'jose'

const ACCESS_TTL = process.env.JWT_ACCESS_TTL || '24h'
const REFRESH_TTL = process.env.JWT_REFRESH_TTL || '30d'

function secret(): Uint8Array {
  const s = process.env.JWT_SECRET
  if (!s || s.length < 32) {
    throw new Error('JWT_SECRET must be set (at least 32 characters)')
  }
  return new TextEncoder().encode(s)
}

// Fail fast at startup rather than on first login
secret()

const ISSUER = 'plu-backend'

export async function signAccessToken(user: { id: string; role?: string }) {
  return new SignJWT({ role: user.role || 'user', typ: 'access' })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuer(ISSUER)
    .setIssuedAt()
    .setExpirationTime(ACCESS_TTL)
    .sign(secret())
}

export async function signRefreshToken(user: { id: string }) {
  return new SignJWT({ typ: 'refresh' })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuer(ISSUER)
    .setIssuedAt()
    .setExpirationTime(REFRESH_TTL)
    .sign(secret())
}

export async function verifyToken(token: string, type: 'access' | 'refresh') {
  const { payload } = await jwtVerify(token, secret(), {
    algorithms: ['HS256'],
    issuer: ISSUER,
  })
  if (payload.typ !== type || !payload.sub) throw new Error('Wrong token type')
  return payload
}
