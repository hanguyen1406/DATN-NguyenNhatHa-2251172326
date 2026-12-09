'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ShieldCheck, BookOpen, Search, Cpu, Sparkles, Terminal } from 'lucide-react';

export default function Header() {
  const [searchTerm, setSearchTerm] = useState('');

  return (
    <header className="sticky top-0 z-50 backdrop-blur-md bg-dark-900/80 border-b border-dark-700/60 shadow-lg">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-3 group">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-rose-600 to-amber-500 flex items-center justify-center shadow-lg shadow-rose-600/20 group-hover:scale-105 transition-transform">
              <BookOpen className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-xl tracking-tight bg-gradient-to-r from-white via-neutral-200 to-rose-400 bg-clip-text text-transparent">
                  Truyen24h
                </span>
                <span className="px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/20">
                  VM Core v2.4
                </span>
              </div>
              <p className="text-[11px] text-neutral-400 hidden sm:block">
                Bảo vệ nội dung bằng Ma trận hoán vị & Máy ảo JS
              </p>
            </div>
          </Link>

          {/* Search bar */}
          <div className="hidden md:flex items-center flex-1 max-w-md mx-8">
            <div className="relative w-full">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Tìm kiếm truyện tranh, thể loại, tác giả..."
                className="w-full bg-dark-800/80 text-sm text-neutral-200 placeholder-neutral-500 rounded-full pl-10 pr-4 py-2 border border-dark-600 focus:outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-500 transition-all"
              />
            </div>
          </div>

          {/* Nav links & Anti-bot Monitor */}
          <nav className="flex items-center gap-2 sm:gap-4">
            <Link
              href="/"
              className="px-3 py-1.5 text-sm font-medium text-neutral-300 hover:text-white hover:bg-dark-800 rounded-lg transition-colors"
            >
              Trang chủ
            </Link>

            <Link
              href="/bao-mat"
              className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 rounded-lg transition-all"
            >
              <ShieldCheck className="w-4 h-4" />
              <span className="hidden sm:inline">Giám sát Chống Bot</span>
            </Link>

            <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 text-xs font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-lg">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              <span>2D Matrix Cipher ACTIVE</span>
            </div>
          </nav>
        </div>
      </div>
    </header>
  );
}
