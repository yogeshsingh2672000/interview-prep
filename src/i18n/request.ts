import { getRequestConfig } from 'next-intl/server';
import { locale as rootLocale } from 'next/root-params';
import { isLocale, routing } from './routing';

export default getRequestConfig(async ({ locale }) => {
  const requested = locale ?? (await rootLocale());
  const resolved = isLocale(requested) ? requested : routing.defaultLocale;
  return {
    locale: resolved,
    timeZone: 'Asia/Kolkata',
    messages: (await import(`../../messages/${resolved}.json`)).default,
  };
});
