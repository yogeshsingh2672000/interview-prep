import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PageHeader } from '@/components/ui';
import { Markdown } from '@/components/md/Markdown';
import { Flashcards, type FlashCard } from '@/components/review/Flashcards';
import { getCards } from '@/lib/content';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('review');
  return { title: t('title') };
}

const hrefOf = (type: string, slug: string) => (type === 'dsa' ? `/dsa/pattern/${slug}` : type === 'guides' ? `/guides/${slug}` : `/learn/${slug}`);

export default async function ReviewPage({ params }: PageProps<'/[locale]/review'>) {
  const { locale } = await params;
  const t = await getTranslations('review');
  const cards = getCards(locale);
  const items: FlashCard[] = await Promise.all(
    cards.map(async (c) => ({
      id: c.id,
      q: c.q,
      title: c.title,
      href: hrefOf(c.type, c.slug),
      answer: <Markdown tree={c.a} plain />,
    })),
  );
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      <Flashcards cards={items} />
    </div>
  );
}
