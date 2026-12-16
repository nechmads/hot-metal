-- Each account's webhook signing secret. Webhooks the Agents API sends are
-- signed with it (HMAC-SHA256, X-HotMetal-Signature) so the receiver can check
-- they came from Hot Metal. Stored encrypted with TOKEN_ENCRYPTION_KEY
-- ("ivHex:ciphertextHex", see src/crypto.ts). NULL until first needed: it is
-- made the first time the account views it or a webhook is sent.
ALTER TABLE users ADD COLUMN webhook_secret TEXT;
