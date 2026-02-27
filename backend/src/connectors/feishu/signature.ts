import { createHash, createHmac } from 'crypto';

/**
 * 飞书签名验证工具
 * 用于验证 Webhook 请求来源
 */

/**
 * 验证飞书签名
 * @param signature 飞书请求头中的签名
 * @param timestamp 时间戳
 * @param body 请求体字符串
 * @param encryptKey 飞书加密密钥
 * @returns 是否验证通过
 */
export function verifySignature(
  signature: string,
  timestamp: string,
  body: string,
  encryptKey: string
): boolean {
  if (!signature || !timestamp || !body || !encryptKey) {
    console.warn('[FeishuSignature] Missing parameters for verification');
    return false;
  }

  const signStr = timestamp + body;
  const expectedSignature = createHmac('sha256', encryptKey)
    .update(signStr)
    .digest('base64');

  return signature === expectedSignature;
}

/**
 * 验证 URL 验证挑战
 * @param challenge 飞书发来的挑战字符串
 * @param verificationToken 飞书 verification token
 * @returns 是否验证通过
 */
export function verifyUrlVerification(
  challenge: string,
  verificationToken: string
): boolean {
  return challenge === verificationToken;
}

/**
 * 验证 verification token（用于 URL 验证）
 * @param token 请求中的 token
 * @param verificationToken 飞书配置 verification token
 * @returns 是否验证通过
 */
export function verifyVerificationToken(
  token: string,
  verificationToken: string
): boolean {
  return token === verificationToken;
}

/**
 * 生成签名（用于测试）
 * @param timestamp 时间戳
 * @param body 请求体
 * @param encryptKey 加密密钥
 * @returns 签名字符串
 */
export function generateSignature(
  timestamp: string,
  body: string,
  encryptKey: string
): string {
  const signStr = timestamp + body;
  return createHmac('sha256', encryptKey)
    .update(signStr)
    .digest('base64');
}
