import { notFound } from 'next/navigation';

export function generateStaticParams() {
  return [{ rest: ['_'] }];
}

export default function CatchAll() {
  notFound();
}
