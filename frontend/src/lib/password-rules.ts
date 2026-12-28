export interface PasswordCheckResult {
  minLength: boolean;
  maxLength: boolean;
  hasLetter: boolean;
  hasDigit: boolean;
  hasSymbol: boolean;
  isValid: boolean;
}

export const PASSWORD_REUSE_REMINDER =
  "Use a unique password — never reuse passwords from other websites.";

export const PASSWORD_COMPLEXITY_ERROR =
  "Password must be 8-128 characters and include at least one letter, one digit, and one symbol.";

export function checkPasswordRules(password: string): PasswordCheckResult {
  const minLength = password.length >= 8;
  const maxLength = password.length <= 128;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9\s]/.test(password);

  return {
    minLength,
    maxLength,
    hasLetter,
    hasDigit,
    hasSymbol,
    isValid: minLength && maxLength && hasLetter && hasDigit && hasSymbol,
  };
}
