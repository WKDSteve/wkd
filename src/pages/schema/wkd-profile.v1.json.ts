// The JSON Schema of the page profile `.wkd.json`, published with the site so a
// profile can point at it with "$schema". A file, not a page: it has no TUI twin.

import type { APIRoute } from 'astro';
import { PROFILE_SCHEMA_PATH, PROFILE_SCHEMA_URL } from '../../lib/profile.ts';
import { profileSchema } from '../../lib/profile-schema.ts';

export const GET: APIRoute = ({ site }) => {
  // The address is written into every profile that uses it; if the site moves, the
  // constant must move with it (and the old address keep working), so the build stops here.
  const served = new URL(
    `${import.meta.env.BASE_URL.replace(/\/?$/, '/')}${PROFILE_SCHEMA_PATH}`,
    site,
  );
  if (served.href !== PROFILE_SCHEMA_URL) {
    throw new Error(
      `profile schema: served at ${served.href}, but profiles name ${PROFILE_SCHEMA_URL}`,
    );
  }
  return new Response(`${JSON.stringify(profileSchema(), null, 2)}\n`, {
    headers: { 'Content-Type': 'application/schema+json' },
  });
};
