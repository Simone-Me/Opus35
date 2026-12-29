import { msg } from "./i18n";
// Same rule as the profiles_username_format constraint in the database.
const USERNAME_REGEX = /^[a-z0-9_]{3,20}$/;

export const USERNAME_HINT =
  msg("3 to 20 characters: letters, numbers and underscore.");

export function normalizeUsername(value) {
  return (value || "").trim().replace(/^@/, "").toLowerCase();
}

export function isValidUsername(value) {
  return USERNAME_REGEX.test(normalizeUsername(value));
}
