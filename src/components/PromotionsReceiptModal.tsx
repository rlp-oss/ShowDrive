import React, { useState } from 'react';
import { VenueDeal, PromotionsReceipt, UserRole } from '../types';
import { STANDARD_VENUE_DEALS } from '../data/venueDeals';
import { PrivacyContactButton } from './PrivacyContactButton';
import { openSafeDownloadOrLink } from '../utils/core/windowRouter';

interface PromotionsReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  playerId: string;
  username: string;
  userRole: UserRole;
  userPoints: number;
  monthlyBonusClaimedMonth?: string | null;
  receipts: PromotionsReceipt[];
  onClaimMonthlyBonus: () => void;
  onRedeemDeal: (dealId: string, tableNumber?: string) => void;
  onMarkReceiptRedeemed: (receiptId: string) => void;
  onClearReceipts?: () => void;
}

export const PromotionsReceiptModal: React.FC<PromotionsReceiptModalProps> = ({
  isOpen,
  onClose,
  playerId,
  username,
  userRole,
  userPoints,
  monthlyBonusClaimedMonth,
  receipts = [],
  onClaimMonthlyBonus,
  onRedeemDeal,
  onMarkReceiptRedeemed,
  onClearReceipts,
}) => {
  const [activeTab, setActiveTab] = useState<'deals' | 'receipts' | 'business_report'>('deals');
  const [tableNumber, setTableNumber] = useState('');
  const [selectedReceipt, setSelectedReceipt] = useState<PromotionsReceipt | null>(null);

  if (!isOpen) return null;

  const currentMonthKey = new Date().toISOString().slice(0, 7); // e.g. "2026-10"
  const currentMonthName = new Date().toLocaleString('default', { month: 'long', year: 'numeric' });
  const hasClaimedMonthly = monthlyBonusClaimedMonth === currentMonthKey;

  // Filter receipts for guests (their own) or hosts (all)
  const isHost = userRole === 'host';
  const visibleReceipts = isHost ? receipts : receipts.filter((r) => r.memberId === playerId);

  // Financial summary for Night-End Report
  const totalPointsSpent = visibleReceipts.reduce((sum, r) => sum + r.pointsSpent, 0);
  const totalDollarValue = visibleReceipts.reduce((sum, r) => sum + r.estimatedDollarValue, 0);
  const activeReceiptsCount = visibleReceipts.filter((r) => r.status === 'verified_active').length;
  const redeemedReceiptsCount = visibleReceipts.filter((r) => r.status === 'redeemed_at_register').length;

  const handleDownloadCsv = () => {
    openSafeDownloadOrLink('/api/promotions/report/csv');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-6 bg-slate-950/80 backdrop-blur-md animate-fadeIn">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="p-5 border-b border-slate-800 flex items-center justify-between gap-4 bg-gradient-to-r from-slate-900 via-purple-950/40 to-slate-900">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-500 to-pink-600 flex items-center justify-center text-2xl shadow-lg shadow-pink-900/40">
              🧾
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-black text-white tracking-tight">Venue Deals & Digital Receipts</h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  {userPoints} Points Balance
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Monthly 500 bonus points • Food & drink rewards • Verified receipts for table discounts
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center text-sm font-bold transition-all cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Monthly 500 Points Top-Up Callout Banner */}
        <div className="p-4 bg-gradient-to-r from-purple-950/80 via-pink-950/60 to-slate-900 border-b border-purple-500/30 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-yellow-600 flex items-center justify-center text-xl shadow-md">
              🎁
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                  Monthly Top-Up: {currentMonthName}
                </span>
                {hasClaimedMonthly && (
                  <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full font-bold">
                    ✓ Claimed
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300">
                Every account gets <strong>500 bonus points</strong> every month to save up for 10% off food and drink deals!
              </p>
            </div>
          </div>

          {!hasClaimedMonthly ? (
            <button
              onClick={onClaimMonthlyBonus}
              className="px-5 py-2.5 bg-gradient-to-r from-amber-400 to-yellow-500 hover:brightness-110 active:scale-[0.98] text-slate-950 font-black rounded-xl text-xs shadow-lg shadow-amber-900/40 transition-all cursor-pointer flex items-center gap-1.5"
            >
              <span>⭐</span>
              <span>Claim +500 Bonus Points</span>
            </button>
          ) : (
            <div className="text-xs text-slate-400 font-medium bg-slate-950/60 px-3 py-1.5 rounded-lg border border-slate-800">
              Next top-up available next month
            </div>
          )}
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-800 bg-slate-950/60 px-5 gap-2 pt-2">
          <button
            onClick={() => setActiveTab('deals')}
            className={`pb-2.5 px-4 text-xs font-bold transition-all border-b-2 cursor-pointer ${
              activeTab === 'deals'
                ? 'border-pink-500 text-pink-400'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            🍔 Redeem Deals ({STANDARD_VENUE_DEALS.length})
          </button>
          <button
            onClick={() => setActiveTab('receipts')}
            className={`pb-2.5 px-4 text-xs font-bold transition-all border-b-2 cursor-pointer ${
              activeTab === 'receipts'
                ? 'border-pink-500 text-pink-400'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            📋 Digital Receipts ({visibleReceipts.length})
          </button>
          <button
            onClick={() => setActiveTab('business_report')}
            className={`pb-2.5 px-4 text-xs font-bold transition-all border-b-2 cursor-pointer ${
              activeTab === 'business_report'
                ? 'border-pink-500 text-pink-400'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            📊 Night-End Report & POS Audit
          </button>
        </div>

        {/* Tab Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* TAB 1: DEALS CATALOG */}
          {activeTab === 'deals' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                <div className="text-xs text-slate-300">
                  <span>Enter Table or Bar Seat Number for server dispatch (optional):</span>
                </div>
                <input
                  type="text"
                  placeholder="e.g. Table 14 / Booth 3"
                  value={tableNumber}
                  onChange={(e) => setTableNumber(e.target.value)}
                  className="bg-slate-900 border border-slate-700 text-white text-xs rounded-lg px-3 py-1.5 focus:outline-none focus:border-pink-500 w-48"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {STANDARD_VENUE_DEALS.map((deal) => {
                  const canAfford = userPoints >= deal.pointsCost;
                  return (
                    <div
                      key={deal.id}
                      className="bg-slate-950/80 border border-slate-800 hover:border-pink-500/40 rounded-2xl p-4 flex flex-col justify-between transition-all"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="text-2xl">{deal.icon}</span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-pink-500/20 text-pink-300 border border-pink-500/30">
                            {deal.badge}
                          </span>
                        </div>
                        <h3 className="text-sm font-extrabold text-white mb-1">{deal.title}</h3>
                        <p className="text-xs text-slate-400 mb-3">{deal.description}</p>
                      </div>

                      <div className="pt-3 border-t border-slate-900 flex items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-black text-amber-400">
                            {deal.pointsCost.toLocaleString()} pts
                          </div>
                          <div className="text-[10px] text-slate-500">
                            ~${deal.estimatedDollarValue.toFixed(2)} Value
                          </div>
                        </div>

                        <button
                          onClick={() => onRedeemDeal(deal.id, tableNumber)}
                          disabled={!canAfford}
                          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                            canAfford
                              ? 'bg-gradient-to-r from-pink-600 to-purple-600 hover:brightness-110 text-white shadow-md shadow-pink-900/30 active:scale-95'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          {canAfford ? 'Redeem Receipt' : 'Need More Points'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: DIGITAL RECEIPTS LEDGER */}
          {activeTab === 'receipts' && (
            <div className="space-y-4">
              {visibleReceipts.length === 0 ? (
                <div className="bg-slate-950/60 border border-dashed border-slate-800 rounded-2xl p-10 text-center text-slate-500">
                  <span className="text-3xl block mb-2">🧾</span>
                  <p className="text-sm font-bold text-white mb-1">No Receipts Yet</p>
                  <p className="text-xs">Redeem any venue deal above to generate your verified discount receipt.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {visibleReceipts.map((rec) => (
                    <div
                      key={rec.id}
                      className="bg-slate-950 border-2 border-slate-800 rounded-2xl p-4 space-y-3 relative overflow-hidden font-mono text-xs shadow-lg"
                    >
                      {/* Receipt Header */}
                      <div className="text-center pb-2 border-b border-dashed border-slate-800">
                        <div className="font-sans font-black text-sm text-white tracking-wide uppercase">
                          {rec.venueName}
                        </div>
                        <div className="text-[10px] text-slate-400">Official Promotions Receipt</div>
                        <div className="text-[9px] text-slate-500 mt-0.5">{rec.dateString}</div>
                      </div>

                      {/* Receipt Body */}
                      <div className="space-y-1.5 py-1">
                        <div className="flex justify-between text-slate-300">
                          <span>RECEIPT #:</span>
                          <span className="font-bold text-white">{rec.id}</span>
                        </div>
                        <div className="flex justify-between text-slate-300">
                          <span>MEMBER:</span>
                          <span className="font-bold text-pink-300">{rec.memberName}</span>
                        </div>
                        {rec.tableNumber && (
                          <div className="flex justify-between text-slate-300">
                            <span>TABLE / SEAT:</span>
                            <span className="font-bold text-amber-300">{rec.tableNumber}</span>
                          </div>
                        )}
                        <div className="flex justify-between text-slate-300 pt-1 border-t border-slate-900">
                          <span>REWARD:</span>
                          <span className="font-bold text-white text-right">{rec.dealTitle}</span>
                        </div>
                        <div className="flex justify-between text-amber-400">
                          <span>POINTS DEDUCTED:</span>
                          <span>-{rec.pointsSpent} PTS</span>
                        </div>
                        <div className="flex justify-between text-emerald-400">
                          <span>DISCOUNT VALUE:</span>
                          <span>~${rec.estimatedDollarValue.toFixed(2)} USD</span>
                        </div>
                      </div>

                      {/* Security Barcode & Status */}
                      <div className="pt-2 border-t border-dashed border-slate-800 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] text-slate-500">HASH: {rec.verificationHash}</span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              rec.status === 'verified_active'
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                : 'bg-slate-800 text-slate-400 border border-slate-700'
                            }`}
                          >
                            {rec.status === 'verified_active' ? '● Active • Show Server' : '✓ Redeemed at Register'}
                          </span>
                        </div>

                        {/* Host / Server redemption button */}
                        {rec.status === 'verified_active' && (
                          <button
                            onClick={() => onMarkReceiptRedeemed(rec.id)}
                            className="w-full py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg text-[11px] font-sans font-bold transition-all cursor-pointer"
                          >
                            Staff / Server: Mark Redeemed at POS
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: NIGHT-END REPORT & POS AUDIT */}
          {activeTab === 'business_report' && (
            <div className="space-y-4">
              {/* Financial KPI Cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Total Transactions
                  </span>
                  <div className="text-2xl font-black text-white mt-1">{visibleReceipts.length}</div>
                  <span className="text-[10px] text-slate-500">Night receipts</span>
                </div>

                <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5">
                  <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider block">
                    Points Redeemed
                  </span>
                  <div className="text-2xl font-black text-amber-300 mt-1">
                    {totalPointsSpent.toLocaleString()}
                  </div>
                  <span className="text-[10px] text-slate-500">Member points spent</span>
                </div>

                <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5">
                  <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider block">
                    Est. Dollar Discounts
                  </span>
                  <div className="text-2xl font-black text-emerald-300 mt-1">
                    ${totalDollarValue.toFixed(2)}
                  </div>
                  <span className="text-[10px] text-slate-500">Retail promotion value</span>
                </div>

                <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5">
                  <span className="text-[10px] font-bold text-purple-400 uppercase tracking-wider block">
                    POS Status
                  </span>
                  <div className="text-2xl font-black text-purple-300 mt-1">
                    {redeemedReceiptsCount} / {visibleReceipts.length}
                  </div>
                  <span className="text-[10px] text-slate-500">Redeemed at register</span>
                </div>
              </div>

              {/* Business Export Actions */}
              <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-extrabold text-white">Night-End Promotions Report</h3>
                    <p className="text-xs text-slate-400">
                      Download the CSV audit file for restaurant/bar bookkeeping, POS promotion reconciliation, and tax records.
                    </p>
                  </div>
                  <button
                    onClick={handleDownloadCsv}
                    className="px-5 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:brightness-110 active:scale-[0.98] text-white font-black rounded-xl text-xs shadow-lg shadow-teal-900/40 transition-all cursor-pointer flex items-center gap-2"
                  >
                    <span>📥</span>
                    <span>Download CSV Report</span>
                  </button>
                </div>

                <div className="border-t border-slate-900 pt-3 flex items-center justify-between text-xs text-slate-400 flex-wrap gap-2">
                  <span>Operating website: <strong className="text-white">https://showdrive.ca</strong></span>
                  <PrivacyContactButton variant="inline" label="Privacy Contact" />
                  {isHost && onClearReceipts && (
                    <button
                      onClick={onClearReceipts}
                      className="px-3 py-1 bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border border-rose-800/40 rounded-lg text-xs font-medium cursor-pointer"
                    >
                      Clear Tonight's Audit Records
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
