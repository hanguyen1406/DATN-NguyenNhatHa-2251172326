'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { isAxiosError } from 'axios';
import { axios } from '@/api/core/axios';
import { fetchAntiBotStats } from '@/lib/api';
import { AntiBotStats } from '@/types';
import { useAuth } from '@/hooks/useAuth';
import { RoleGuard } from '@/components/nettrom/dashboard/ui';
import { Constants } from '@/constants';
import {
  ShieldCheck,
  ShieldAlert,
  Cpu,
  Terminal,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Play,
  ArrowLeft
} from 'lucide-react';

function getRequestError(error: unknown, fallback: string): string {
  if (isAxiosError<{ message?: string }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string' && message.trim()) return message;
    if (error.message) return error.message;
  }

  return error instanceof Error && error.message ? error.message : fallback;
}

export default function AntiBotMonitorPage() {
  const { user, isAdmin } = useAuth();
  const [stats, setStats] = useState<AntiBotStats | null>(null);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [clientFp, setClientFp] = useState<any>(null);
  const [botTestResult, setBotTestResult] = useState<string | null>(null);
  const [simulatingBot, setSimulatingBot] = useState(false);

  // Load client fingerprint and server stats (Admin only)
  const refreshData = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setStatsError(null);
    try {
      const data = await fetchAntiBotStats();
      setStats(data);
    } catch (error) {
      console.error('Failed to load stats:', error);
      setStatsError(
        getRequestError(error, 'Không thể tải dữ liệu giám sát chống bot'),
      );
    } finally {
      setLoading(false);
    }

    try {
      if (typeof window !== 'undefined' && (window as any).__TRUYEN24H_VM_CORE__) {
        const vmCore = (window as any).__TRUYEN24H_VM_CORE__;
        setClientFp(vmCore.getFingerprint());
      }
    } catch (error) {
      console.error('Failed to load client fingerprint:', error);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) {
      void refreshData();
    }
  }, [isAdmin, refreshData]);

  // Simulate a Bot Request (Missing VM signature or fake webdriver)
  const simulateBotRequest = async (type: 'bot_flags' | 'bad_sig' | 'expired_time') => {
    setSimulatingBot(true);
    setBotTestResult(null);

    const now = Date.now();
    let payload: any = {
      chapterId: '1',
      timestamp: type === 'expired_time' ? now - 120000 : now,
      nonce: 'bot-sim-' + now,
      fingerprint: 'simulated_bot_fingerprint_hash_999',
      botScore: type === 'bot_flags' ? 95 : 10,
      flags: type === 'bot_flags' ? ['webdriver_true', 'automation_globals'] : [],
      signature: type === 'bad_sig' ? 'forged_fake_signature_abc' : 'fake_sig_123',
    };

    try {
      const { data } = await axios.post<Record<string, unknown>>(
        '/api/reader/verify-session',
        payload,
      );
      setBotTestResult(`Thành công (Bất ngờ!): ${JSON.stringify(data)}`);
    } catch (error) {
      if (isAxiosError<{ message?: string }>(error)) {
        const status = error.response?.status;
        const prefix = status ? `[HTTP ${status}] ` : '';
        let label = 'Lỗi kết nối';
        if (status) {
          label = status >= 500 ? 'Yêu cầu thất bại' : 'BỊ CHẶN';
        }
        setBotTestResult(
          `${prefix}${label}: ${getRequestError(error, 'Không có quyền truy cập')}`,
        );
      } else {
        setBotTestResult(
          `Lỗi kết nối: ${getRequestError(error, 'Không thể gửi yêu cầu giả lập')}`,
        );
      }
    } finally {
      setSimulatingBot(false);
      // Refresh logs through the same authenticated client, including on errors.
      await refreshData();
    }
  };

  return (
    <RoleGuard user={user} allowedRoles={["ADMIN"]} path={Constants.Routes.security}>
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-dark-700 pb-6">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-400 hover:text-white transition-colors mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Quay lại trang chủ</span>
          </Link>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-7 h-7 text-amber-400" />
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
              Hệ thống Giám sát Chống Bot & Vân tay Trình duyệt
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-neutral-400 mt-1">
            Trung tâm kiểm soát phân tích bảo mật đa tầng: Browser Fingerprinting + VM Signature Verification + Replay Attack Prevention.
          </p>
        </div>

        <button
          onClick={refreshData}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-dark-800 hover:bg-dark-700 text-neutral-200 border border-dark-600 transition-all self-start sm:self-auto disabled:cursor-wait disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Làm mới dữ liệu</span>
        </button>
      </div>

      {statsError && !loading && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-rose-500/40 bg-rose-950/40 p-4 text-sm text-rose-200 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{statsError}</span>
          </div>
          <button
            onClick={refreshData}
            className="self-start rounded-lg border border-rose-500/40 px-3 py-1.5 text-xs font-bold transition-colors hover:bg-rose-500/20 sm:self-auto"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Metric Cards Grid */}
      <div
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
        aria-busy={loading}
      >
        <div className="bg-dark-800/80 p-5 rounded-xl border border-dark-700 space-y-2">
          <span className="text-xs font-medium text-neutral-400">Tổng yêu cầu đọc chương</span>
          <div className="text-2xl font-extrabold text-white">
            {stats?.totalRequests || 0}
          </div>
          <p className="text-[11px] text-neutral-500">Bao gồm cả bot và người dùng thật</p>
        </div>

        <div className="bg-dark-800/80 p-5 rounded-xl border border-rose-500/30 space-y-2">
          <span className="text-xs font-medium text-rose-400">Bot tự động đã bị chặn</span>
          <div className="text-2xl font-extrabold text-rose-500">
            {stats?.blockedBots || 0}
          </div>
          <p className="text-[11px] text-rose-400/80">Phát hiện WebDriver / Sai chữ ký</p>
        </div>

        <div className="bg-dark-800/80 p-5 rounded-xl border border-emerald-500/30 space-y-2">
          <span className="text-xs font-medium text-emerald-400">Yêu cầu hợp lệ được cấp khóa</span>
          <div className="text-2xl font-extrabold text-emerald-400">
            {stats?.allowedRequests || 0}
          </div>
          <p className="text-[11px] text-emerald-400/80">Đã qua kiểm định Bytecode VM</p>
        </div>

        <div className="bg-dark-800/80 p-5 rounded-xl border border-amber-500/30 space-y-2">
          <span className="text-xs font-medium text-amber-400">Tỷ lệ chặn Bot (Block Rate)</span>
          <div className="text-2xl font-extrabold text-amber-400">
            {stats?.blockRatePercent ? stats.blockRatePercent.toFixed(1) + '%' : '0%'}
          </div>
          <p className="text-[11px] text-amber-400/80">Độ chính xác xác thực</p>
        </div>
      </div>

      {/* Current Client Fingerprint Inspector */}
      <div className="bg-dark-800/80 rounded-2xl border border-dark-700 p-6 space-y-4 shadow-xl">
        <div className="flex items-center justify-between border-b border-dark-700 pb-3">
          <div className="flex items-center gap-2">
            <Cpu className="w-5 h-5 text-rose-400" />
            <h2 className="text-base sm:text-lg font-bold text-white">
              Vân tay Thiết bị Hiện tại của Bạn (Được thu thập bởi VM)
            </h2>
          </div>
          <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
            Client Thật
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 font-mono text-xs">
          <div className="p-4 rounded-xl bg-dark-900 border border-dark-700/60 space-y-2">
            <div>
              <span className="text-neutral-500">Hash Vân tay (SHA-256):</span>
              <p className="text-amber-400 break-all font-bold mt-0.5">
                {clientFp?.fingerprint || 'Đang tính toán từ Canvas & WebGL...'}
              </p>
            </div>
            <div>
              <span className="text-neutral-500">Điểm số Bot (Bot Score 0-100):</span>
              <p className="text-emerald-400 font-bold mt-0.5">
                {clientFp?.botScore ?? 0} (An toàn, &lt; 50 là người dùng thật)
              </p>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-dark-900 border border-dark-700/60 space-y-2">
            <div>
              <span className="text-neutral-500">Các cờ phát hiện Headless / Bot:</span>
              <p className="text-neutral-300 mt-0.5">
                {clientFp?.flags?.length ? clientFp.flags.join(', ') : 'Không có (Không phát hiện bot)'}
              </p>
            </div>
            <div>
              <span className="text-neutral-500">Cơ chế bảo mật yêu cầu:</span>
              <p className="text-neutral-300 mt-0.5">
                Chữ ký HMAC SHA-256 + Replay Window 60s + Nonce độc nhất
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Bot Simulation Test Bench */}
      <div className="bg-gradient-to-r from-rose-950/40 via-dark-800 to-dark-800 rounded-2xl border border-rose-500/30 p-6 space-y-4 shadow-xl">
        <div className="flex items-center gap-2">
          <Terminal className="w-5 h-5 text-rose-400" />
          <h2 className="text-base sm:text-lg font-bold text-white">
            Khu vực Thử nghiệm Giả lập Bot / Tấn công Crawl
          </h2>
        </div>
        <p className="text-xs text-neutral-300">
          Nhấn các nút bên dưới để thử nghiệm gửi request không thông qua máy ảo hoặc giả mạo công cụ tự động hóa. Máy chủ Spring Boot sẽ ngay lập tức phát hiện và trả về HTTP 403 Forbidden:
        </p>

        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => simulateBotRequest('bot_flags')}
            disabled={simulatingBot}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/40 transition-all flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Thử giả lập Headless Browser (WebDriver=True)</span>
          </button>

          <button
            onClick={() => simulateBotRequest('bad_sig')}
            disabled={simulatingBot}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-600/20 hover:bg-amber-600 text-amber-300 hover:text-white border border-amber-500/40 transition-all flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Thử gửi Chữ ký số Giả mạo (Curl/Postman)</span>
          </button>

          <button
            onClick={() => simulateBotRequest('expired_time')}
            disabled={simulatingBot}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-dark-700 hover:bg-dark-600 text-neutral-300 hover:text-white border border-dark-600 transition-all flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Thử tấn công Replay Attack (Quá 60s)</span>
          </button>
        </div>

        {botTestResult && (
          <div
            role="status"
            aria-live="polite"
            className="p-3.5 rounded-xl bg-dark-950 border border-rose-500/40 text-xs font-mono text-rose-400 flex items-center gap-2"
          >
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{botTestResult}</span>
          </div>
        )}
      </div>

      {/* Live Server Logs Table */}
      <div className="bg-dark-800/80 rounded-2xl border border-dark-700 p-6 space-y-4 shadow-xl">
        <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
          <Terminal className="w-5 h-5 text-amber-400" />
          <span>Nhật ký Kiểm tra Vân tay & Chống Bot Gần đây (Backend Audit Logs)</span>
        </h2>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-dark-900/80 text-neutral-400 uppercase font-mono text-[10px] border-b border-dark-700">
              <tr>
                <th className="p-3">Thời gian</th>
                <th className="p-3">IP</th>
                <th className="p-3">Vân tay Thiết bị</th>
                <th className="p-3">Điểm Bot</th>
                <th className="p-3">Trạng thái</th>
                <th className="p-3">Lý do</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-dark-700/60 font-mono">
              {stats?.recentLogs && stats.recentLogs.length > 0 ? (
                stats.recentLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-dark-700/30 transition-colors">
                    <td className="p-3 text-neutral-400">
                      {new Date(log.createdAt).toLocaleTimeString('vi-VN')}
                    </td>
                    <td className="p-3 text-neutral-300">{log.ipAddress}</td>
                    <td className="p-3 text-neutral-400 max-w-[200px] truncate" title={log.fingerprint}>
                      {log.fingerprint.substring(0, 16)}...
                    </td>
                    <td className="p-3">
                      <span className={log.botScore > 40 ? 'text-rose-400 font-bold' : 'text-emerald-400'}>
                        {log.botScore ?? 0}
                      </span>
                    </td>
                    <td className="p-3">
                      {log.allowed ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>HỢP LỆ</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-rose-500 font-bold">
                          <XCircle className="w-3.5 h-3.5" />
                          <span>BỊ CHẶN</span>
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-neutral-400 max-w-[220px] truncate" title={log.blockReason || 'Thành công'}>
                      {log.blockReason || 'Cấp khóa hợp lệ'}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-neutral-500">
                    Chưa có nhật ký truy cập nào được ghi nhận.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
    </RoleGuard>
  );
}
