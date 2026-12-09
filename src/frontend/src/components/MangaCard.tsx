import Link from 'next/link';
import { Eye, Star, BookOpen } from 'lucide-react';
import { MangaDto } from '@/types';

interface Props {
  manga: MangaDto;
}

export default function MangaCard({ manga }: Props) {
  return (
    <div className="group flex flex-col bg-dark-800/60 rounded-xl overflow-hidden border border-dark-700/60 hover:border-rose-500/50 hover:shadow-xl hover:shadow-rose-500/10 transition-all duration-300">
      {/* Cover Image Container */}
      <Link href={`/truyen/${manga.slug}`} className="relative aspect-[3/4] overflow-hidden bg-dark-700">
        <img
          src={manga.coverUrl}
          alt={manga.title}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          loading="lazy"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-dark-900/90 via-transparent to-transparent opacity-80 group-hover:opacity-60 transition-opacity" />

        {/* Top Badges */}
        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
          <span className="px-2 py-0.5 text-[10px] font-bold uppercase rounded-md bg-rose-600 text-white shadow-md">
            Mã hóa VM
          </span>
        </div>

        <div className="absolute top-2.5 right-2.5 flex items-center gap-1 px-1.5 py-0.5 text-xs font-semibold rounded-md bg-dark-900/80 backdrop-blur-sm text-amber-400">
          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
          <span>{manga.rating.toFixed(1)}</span>
        </div>

        {/* Bottom Views Counter */}
        <div className="absolute bottom-2.5 left-2.5 flex items-center gap-1 text-xs text-neutral-300 font-medium">
          <Eye className="w-3.5 h-3.5" />
          <span>{manga.views.toLocaleString('vi-VN')}</span>
        </div>
      </Link>

      {/* Content */}
      <div className="p-3.5 flex flex-col flex-1 justify-between">
        <div>
          <Link
            href={`/truyen/${manga.slug}`}
            className="font-bold text-sm text-neutral-100 hover:text-rose-400 line-clamp-2 transition-colors mb-1.5"
            title={manga.title}
          >
            {manga.title}
          </Link>
          <p className="text-[11px] text-neutral-400 line-clamp-1 mb-3">
            {manga.genres}
          </p>
        </div>

        <div className="pt-2 border-t border-dark-700/50 flex items-center justify-between">
          <span className="text-xs font-medium text-rose-400 flex items-center gap-1">
            <BookOpen className="w-3.5 h-3.5" />
            {manga.totalChapters} Chương
          </span>

          <Link
            href={`/truyen/${manga.slug}`}
            className="text-[11px] font-semibold px-2 py-1 rounded bg-dark-700 text-neutral-300 hover:bg-rose-600 hover:text-white transition-colors"
          >
            Đọc ngay
          </Link>
        </div>
      </div>
    </div>
  );
}
