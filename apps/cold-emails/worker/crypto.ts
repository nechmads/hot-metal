const encoder = new TextEncoder()

const hex = (bytes: ArrayBuffer | Uint8Array): string => Array.from(new Uint8Array(bytes as ArrayBuffer), (byte) => byte.toString(16).padStart(2, '0')).join('')

/** 192 random bits, safe in a path. */
export function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_')
}

export const sha256 = async (text: string): Promise<string> => hex(await crypto.subtle.digest('SHA-256', encoder.encode(text)))

/** Compares hashes, so how long it takes says nothing about the secret. */
export const sameSecret = async (given: string, secret: string): Promise<boolean> => (await sha256(`compare:${given}`)) === (await sha256(`compare:${secret}`))
