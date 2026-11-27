// Same rules as the database check constraints in 001_core.sql, so users see
// a clear message before the database would reject the data.
// Each function returns an error message, or null when the value is fine.

export function validateFullName(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length < 2) return "Enter your full name";
  if (trimmed.length > 60) return "Name is too long (max 60 characters)";
  return null;
}

export function validateUsername(username: string): string | null {
  if (username.length < 3) return "At least 3 characters";
  if (username.length > 20) return "At most 20 characters";
  if (!/^[a-z0-9_]+$/.test(username)) return "Only letters, numbers and _";
  return null;
}

export function validateEmail(email: string): string | null {
  // A light check; Supabase does the real one.
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return "Enter a valid email";
  return null;
}

export function validatePassword(password: string): string | null {
  if (password.length < 8) return "At least 8 characters";
  return null;
}

// Indian mobile: 10 digits starting with 6, 7, 8 or 9.
export function validateMobile(mobile: string): string | null {
  if (!/^[6-9][0-9]{9}$/.test(mobile)) return "Enter a 10-digit mobile number starting with 6-9";
  return null;
}

// Turn Supabase's sign-up / log-in errors into plain words.
export function friendlyAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("already registered")) return "An account with this email already exists. Try logging in.";
  if (m.includes("invalid login credentials")) return "Wrong email or password.";
  if (m.includes("email not confirmed")) return "Please confirm your email first (check your inbox).";
  if (m.includes("database error saving new user"))
    return "Couldn't create your profile. The username may have just been taken; try another.";
  if (m.includes("rate limit")) return "Too many attempts. Please wait a minute and try again.";
  return message;
}
