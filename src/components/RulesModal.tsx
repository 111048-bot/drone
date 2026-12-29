import {X} from 'lucide-react';
import {useEffect, useState} from 'react';

type RulesTab = 'history' | 'specs' | 'match' | 'penalties';

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
  onStartPenaltyDrill: () => void;
}

const TABS: Array<{id: RulesTab; label: string}> = [
  {id: 'history', label: '起源與歷史'},
  {id: 'specs', label: '場地與器材'},
  {id: 'match', label: '賽制與計分'},
  {id: 'penalties', label: '違規與罰球'},
];

export function RulesModal({open, onClose, onStartPenaltyDrill}: RulesModalProps) {
  const [tab, setTab] = useState<RulesTab>('history');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#06090e]/82 p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rules-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[86vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-700/80 bg-[#0d121b] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <h2
              id="rules-modal-title"
              className="text-lg font-bold tracking-wide text-slate-100"
              style={{fontFamily: 'var(--font-display)'}}
            >
              無人機足球歷史、官方規範與罰球規則
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              FIDA 國際無人機足球聯盟 · FAI F9A 航空運動標準
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉規則視窗"
            className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-700/80 bg-slate-800/70 text-slate-300 transition-colors hover:bg-slate-700 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-1 border-b border-slate-800 px-6 py-2.5">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === item.id
                  ? 'border border-cyan-500/45 bg-cyan-500/20 text-cyan-200'
                  : 'border border-transparent text-slate-400 hover:bg-slate-800/70 hover:text-slate-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 text-sm leading-relaxed text-slate-200">
          {tab === 'history' && (
            <div className="space-y-5">
              <p className="text-slate-300">
                無人機足球（Drone Soccer）是一項結合資訊通訊技術、無刷四軸飛控與團體球類競技的室內空中運動。選手操控包裹於碳纖維球形防護籠內的無人機，在封閉網籠球場（Skyfence）內衝撞、攔截並穿越懸空圓環球門得分。
              </p>

              <div className="space-y-3 border-t border-slate-800 pt-4">
                <div className="grid grid-cols-1 gap-1 sm:grid-cols-[110px_1fr] sm:gap-4">
                  <span className="font-mono text-xs font-semibold text-cyan-300 tabular-nums">
                    2016
                  </span>
                  <div>
                    <h3 className="font-semibold text-slate-100">韓國全州誕生</h3>
                    <p className="mt-0.5 text-xs text-slate-400">
                      源於韓國全州（Jeonju），研發團隊將原本用於橋樑檢測無人機的球形防護框架加以改良，轉化為兼具高強度抗撞與普及性的全民科技運動。
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-1 border-t border-slate-800/70 pt-3 sm:grid-cols-[110px_1fr] sm:gap-4">
                  <span className="font-mono text-xs font-semibold text-cyan-300 tabular-nums">
                    2019 年 5 月
                  </span>
                  <div>
                    <h3 className="font-semibold text-slate-100">納入 FAI F9A 國際級別</h3>
                    <p className="mt-0.5 text-xs text-slate-400">
                      國際航空聯合會（FAI）正式將無人機足球納入運動規章暫行級別 <strong className="text-slate-200">F9A</strong>，確立 Class 40 與 Class 20 器材安全標準與國際計分架構。
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-1 border-t border-slate-800/70 pt-3 sm:grid-cols-[110px_1fr] sm:gap-4">
                  <span className="font-mono text-xs font-semibold text-cyan-300 tabular-nums">
                    2022–現今
                  </span>
                  <div>
                    <h3 className="font-semibold text-slate-100">FIDA 全球聯盟與世界盃</h3>
                    <p className="mt-0.5 text-xs text-slate-400">
                      國際無人機足球聯盟（FIDA）主導全球規章修訂、裁判培訓與各國聯賽推廣，並在台灣、日本、美國、歐洲與東南亞廣泛導入校園 STEM 校隊與世界盃國際錦標賽。
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'specs' && (
            <div className="space-y-5">
              <div className="overflow-x-auto rounded-lg border border-slate-800">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="border-b border-slate-800 bg-slate-900/70 text-slate-400">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">規格項目</th>
                      <th className="px-4 py-2.5 font-semibold text-cyan-300">
                        Class 40（FAI F9A-A · 本站場地）
                      </th>
                      <th className="px-4 py-2.5 font-medium text-slate-300">
                        Class 20（FAI F9A-B · 校園主流）
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 text-slate-200">
                    <tr>
                      <td className="px-4 py-2.5 text-slate-400">標準編制</td>
                      <td className="px-4 py-2.5 font-medium">5 對 5（另含替補）</td>
                      <td className="px-4 py-2.5">3 對 3（最多 2 名替補）</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 text-slate-400">球體直徑與重量</td>
                      <td className="px-4 py-2.5 font-mono">40 cm · 約 1.0–1.2 kg</td>
                      <td className="px-4 py-2.5 font-mono">20 cm · 300 g 以下</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 text-slate-400">電池上限</td>
                      <td className="px-4 py-2.5 font-mono">最多 6S LiPo</td>
                      <td className="px-4 py-2.5 font-mono">最多 4S LiPo</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 text-slate-400">建議網籠尺寸</td>
                      <td className="px-4 py-2.5 font-mono">16 m × 7 m × 4.5 m</td>
                      <td className="px-4 py-2.5 font-mono">6 m × 3 m × 3 m（或 8×4 m）</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 text-slate-400">球門內徑 / 外徑</td>
                      <td className="px-4 py-2.5 font-mono">60 cm / 100 cm</td>
                      <td className="px-4 py-2.5 font-mono">30 cm / 50 cm</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 text-slate-400">球門中心離地高</td>
                      <td className="px-4 py-2.5 font-mono">3.0 – 3.5 m（本場 3.15 m）</td>
                      <td className="px-4 py-2.5 font-mono">1.8 – 2.2 m</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-100">5v5 團隊戰術位置</h3>
                <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-3">
                    <div className="font-medium text-cyan-300 text-xs">攻擊手（Striker）</div>
                    <p className="mt-1 text-xs text-slate-400">
                      全隊唯一具備得分資格的球機，通常配置顯著 LED 燈色與標記飄帶，負責高速切入穿越敵方球門。
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-3">
                    <div className="font-medium text-slate-200 text-xs">引導手（Guide）</div>
                    <p className="mt-1 text-xs text-slate-400">
                      貼身護送攻擊手推進，主動衝撞並排除敵方攔截隊員，為攻擊手創造乾淨射門通道。
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-3">
                    <div className="font-medium text-slate-200 text-xs">自由人 / 清道夫（Libero / Sweeper）</div>
                    <p className="mt-1 text-xs text-slate-400">
                      巡弋中場與防守半場之間，負責早期阻截對方攻擊手速度並支援反快攻陣型轉換。
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-3">
                    <div className="font-medium text-amber-300 text-xs">守門員（Keeper）</div>
                    <p className="mt-1 text-xs text-slate-400">
                      鎮守己方球門環前方空域，以精細懸停與短距離橫移封堵對角線射門路徑。
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'match' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-slate-800 bg-slate-900/45 p-3.5">
                  <div className="text-[11px] text-slate-400">比賽局制</div>
                  <div className="mt-1 font-mono text-base font-semibold text-slate-100">三戰兩勝（BO3）</div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-900/45 p-3.5">
                  <div className="text-[11px] text-slate-400">單局時間</div>
                  <div className="mt-1 font-mono text-base font-semibold text-cyan-300">3 分鐘淨時間</div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-900/45 p-3.5">
                  <div className="text-[11px] text-slate-400">局間整備</div>
                  <div className="mt-1 font-mono text-base font-semibold text-slate-100">2 – 5 分鐘換電檢修</div>
                </div>
              </div>

              <div className="space-y-3 border-t border-slate-800 pt-4 text-xs text-slate-300">
                <div>
                  <h3 className="text-sm font-semibold text-slate-100">有效進球判定</h3>
                  <p className="mt-1 text-slate-400">
                    唯有該隊指定的「攻擊手」球機，<strong className="text-slate-200">由球門前方完整穿越至後方</strong>方計 1 分。一般防守隊員穿越球門不計分；若攻擊手撞擊門環彈回或僅半身伸入未完全通過，皆不算有效進球。
                  </p>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-slate-100">進球後回防中線重置（Reset Rule）</h3>
                  <p className="mt-1 text-slate-400">
                    進球得分後，得分方全數隊員（包含攻擊手與掩護隊員）必須<strong className="text-slate-200">全部撤回本方半場中線後方</strong>，才能再次發動下一波進攻；此規則確保雙方持續進行高速攻守節奏，防止貼臉連續刷分。
                  </p>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-slate-100">局內損傷與電池耗盡</h3>
                  <p className="mt-1 text-slate-400">
                    比賽進行期間若球機因碰撞墜地、馬達堵轉過熱或 LiPo 電壓不足，選手不得中途進入網籠手動撿機或更換電池，必須等到該局結束的局間維修時間才能進行搶修與換裝。
                  </p>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-slate-100">平手加賽：驟死延長賽（Golden Goal）</h3>
                  <p className="mt-1 text-slate-400">
                    若單局 3 分鐘結束時比分相同，立即進入黃金進球延長賽，最先攻入有效一球的一方直接拿下該局。
                  </p>
                </div>
              </div>
            </div>
          )}

          {tab === 'penalties' && (
            <div className="space-y-4 text-xs">
              <div className="space-y-2.5">
                <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-3.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold text-amber-300">1. 越位違規（Offside）</h3>
                    <span className="font-mono text-[11px] text-slate-400">進球無效 · 警告</span>
                  </div>
                  <p className="mt-1 text-slate-400">
                    前一次得分後，若得分方尚未全員退回中線後方，攻擊手即再次進入敵方球門得分，該球一律取消並記錄違規。未遵守裁判指令持續干擾者，可能判予對手罰球。
                  </p>
                </div>

                <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-3.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold text-amber-300">2. 搶跑與未授權起飛（False Start）</h3>
                    <span className="font-mono text-[11px] text-slate-400">重啟 · 累積判罰</span>
                  </div>
                  <p className="mt-1 text-slate-400">
                    裁判吹響開局哨音前，所有球機必須靜止貼地停放於己方起飛區。若提前啟動螺旋槳離地或越線，首次予以口頭警告並重開，蓄意或連續違規將判罰黃牌或取消該局資格。
                  </p>
                </div>

                <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-3.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold text-amber-300">3. 反向穿環與無效進球</h3>
                    <span className="font-mono text-[11px] text-slate-400">不計分</span>
                  </div>
                  <p className="mt-1 text-slate-400">
                    由己方或敵方球門背面往前反向穿越、從側面擦邊卡住、或撞上門環後反彈回場內，皆不計得分。若為躲避防守而頻繁滯留球門環後方卡位，裁判可要求立即撤離。
                  </p>
                </div>

                <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-3.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold text-red-300">4. 黃牌 / 紅牌與嚴重犯規</h3>
                    <span className="font-mono text-[11px] text-slate-400">禁賽 / 判罰進球</span>
                  </div>
                  <p className="mt-1 text-slate-400">
                    違反器材安檢（如超重、未防護裸露槳葉、超過規定電池串數）、蓄意對無法起飛的故障機猛烈撞擊破壞、或選手不服裁判判罰影響安全，裁判可出示黃牌警告、紅牌驅逐該員，並賦予對方罰球機會。
                  </p>
                </div>

                <div className="rounded-lg border border-cyan-500/35 bg-cyan-950/25 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-cyan-200">
                        5. 1 對 1 罰球大戰（Penalty Shootout）
                      </h3>
                      <p className="mt-1 text-slate-300">
                        三局總比分平手或遇重大犯規判罰時執行：雙方各派 <strong className="text-white">1 名攻擊手對決 1 名守門員</strong>，其餘隊員全部停機不得起飛。攻擊手須於限時（依 FIDA / FAI 細則約 5–10 秒）內突破防線並從正面完整穿越球門。
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onStartPenaltyDrill}
                      className="rounded-md border border-cyan-400/70 bg-cyan-500/20 px-3.5 py-2 text-xs font-semibold text-cyan-100 transition-colors hover:bg-cyan-500/35 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      立即演練 10 秒 1v1 罰球
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-800 px-6 py-3 text-[11px] text-slate-400">
          <span>閱讀時 3D 物理與按鍵操控已自動暫停 · 按 Esc 或點擊關閉即可繼續飛行</span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-700 bg-slate-800/80 px-3 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700 hover:text-white cursor-pointer"
          >
            返回訓練場
          </button>
        </div>
      </div>
    </div>
  );
}
