'use client';

import { useState } from 'react';
import { Play } from 'lucide-react';

/** Lightweight YouTube embed: shows the thumbnail until tapped, then loads the player in place (no leaving the site). */
export function VideoEmbed({ id, title, start, playLabel }: { id: string; title: string; start?: number; playLabel: string }) {
  const [playing, setPlaying] = useState(false);
  const params = new URLSearchParams({ autoplay: '1', rel: '0', modestbranding: '1', playsinline: '1' });
  if (start) params.set('start', String(start));

  return (
    <figure className="not-prose my-7">
      <div className="relative aspect-video overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_20px_60px_-30px_rgba(0,0,0,0.8)]">
        {playing ? (
          <iframe
            className="absolute inset-0 size-full"
            src={`https://www.youtube-nocookie.com/embed/${id}?${params}`}
            title={title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        ) : (
          <button type="button" onClick={() => setPlaying(true)} className="group absolute inset-0 size-full cursor-pointer" aria-label={`${playLabel}: ${title}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" loading="lazy" className="absolute inset-0 size-full object-cover opacity-80 transition duration-300 group-hover:scale-[1.02] group-hover:opacity-100" />
            <span className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/10" />
            <span className="absolute left-1/2 top-1/2 grid size-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/95 text-black shadow-xl transition group-hover:scale-110">
              <Play className="ml-1 size-7 fill-current" />
            </span>
            {title && <span className="absolute inset-x-0 bottom-0 p-3 text-left text-sm font-medium text-white sm:p-4 sm:text-base">{title}</span>}
          </button>
        )}
      </div>
    </figure>
  );
}
