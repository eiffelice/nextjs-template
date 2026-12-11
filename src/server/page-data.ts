import { headers } from 'next/headers';
import { cache } from 'react';
import { getSession } from './auth';
import { getSettings, getSiteAvailability } from './content';
import { runtime } from './runtime';

// Per-request caching, so generateMetadata and the page body share one database round trip.
export const siteData = cache(async () => {
  const { db } = runtime();
  const [config, availability] = await Promise.all([getSettings(db), getSiteAvailability(db)]);
  return { config, availability };
});

export const currentAccount = cache(async () => getSession(runtime().db, { headers: await headers() }));

export async function requestOrigin() {
  const list = await headers();
  const protocol = list.get('x-forwarded-proto') === 'https' ? 'https' : 'http';
  return protocol + '://' + (list.get('host') ?? 'localhost');
}
