/** Only allows redirects to pages on this site. */
export const safeNext = (value: string | string[] | undefined): string => (typeof value === "string" && /^\/(?![/\\])/.test(value) ? value : "");
