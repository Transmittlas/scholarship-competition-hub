export class FormValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FormValidationError";
  }
}

export function readRequiredField(data: FormData, name: string): string {
  const value: FormDataEntryValue | null = data.get(name);
  if (typeof value !== "string" || value.trim() === "") throw new FormValidationError(`Please fill in the ${name} field.`);
  return value;
}

export function validateStudentEmail(email: string): string {
  const normalized: string = email.trim().toLowerCase();
  if (!/^[^\s@]+@(?:[a-z0-9-]+\.)*itb\.ac\.id$/.test(normalized)) {
    throw new FormValidationError("Please use your ITB email address (ending in @itb.ac.id or an ITB subdomain).");
  }
  return normalized;
}

export function validateNewPassword(password: string, confirmation: string): string {
  if (password.length < 8) throw new FormValidationError("Use at least 8 characters for your password.");
  if (password !== confirmation) throw new FormValidationError("Your passwords do not match. Please enter them again.");
  return password;
}

export function validateProofUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch (error: unknown) {
    if (!(error instanceof TypeError)) throw error;
    throw new FormValidationError("Enter a complete proof of affiliation URL, starting with https://.");
  }
  if (url.protocol !== "https:" || url.username || url.password) throw new FormValidationError("Use an HTTPS link without embedded account credentials for your proof of affiliation.");
  return url.href;
}
