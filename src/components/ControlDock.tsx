import {
  BatteryCharging,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  ShieldAlert,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {useState} from 'react';
import {
  MOTOR_PROFILES,
  SPEED_GEARS,
  type AiDifficulty,
  type CameraMode,
  type FlightTuning,
  type MotorProfileId,
  type PracticeMode,
  type TelemetrySnapshot,
} from '../types/drone';

type DockTab = 'flight' | 'motor' | 'drill' | 'keys';

interface ControlDockProps {
  open: boolean;
  onToggleOpen: () => void;
  tuning: FlightTuning;
  telemetry: TelemetrySnapshot;
  onUpdateTuning: (patch: Partial<FlightTuning>) => void;
  onResetDrone: () => void;
  onSwapBattery: () => void;
  onClearStall: () => void;
  onResetScore: () => void;
}

const CAMERA_OPTIONS: Array<{id: CameraMode; label: string}> = [
  {id: 'fpv', label: 'FPV 第一人稱'},
  {id: 'chase', label: '追尾第三人稱'},
  {id: 'stand', label: '場邊選手席'},
];

const PRACTICE_OPTIONS: Array<{id: PracticeMode; label: string}> = [
  {id: 'free', label: '自由射門'},
  {id: 'keeper', label: '單守門員'},
  {id: 'dual', label: '雙人聯防'},
];

const DIFFICULTY_OPTIONS: Array<{id: AiDifficulty; label: string}> = [
  {id: 'cruise', label: '穩定巡弋'},
  {id: 'intercept', label: '主動攔截'},
  {id: 'competitive', label: '競技對抗'},
];

const MOTOR_IDS: MotorProfileId[] = ['4s-2600kv', '6s-1950kv', '6s-2150kv'];

const MOTOR_LABELS = ['M1 前右', 'M2 後右', 'M3 後左', 'M4 前左'];

export function ControlDock({
  open,
  onToggleOpen,
  tuning,
  telemetry,
  onUpdateTuning,
  onResetDrone,
  onSwapBattery,
  onClearStall,
  onResetScore,
}: ControlDockProps) {
  const [tab, setTab] = useState<DockTab>('flight');

  const keyCapClass = (active: boolean) =>
    `flex h-8 w-8 items-center justify-center rounded border font-mono text-xs font-semibold transition-colors duration-100 ${
      active
        ? 'border-cyan-400 bg-cyan-500/25 text-cyan-200'
        : 'border-slate-700/80 bg-slate-900/90 text-slate-300'
    }`;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-3 z-20 flex justify-center px-3">
      <div
        className="pointer-events-auto flex flex-col items-center transition-transform duration-200 ease-out"
        style={{
          width: 'min(940px, 100%)',
          transform: open ? 'translateY(0)' : 'translateY(calc(100% - 34px))',
        }}
      >
        {/* Dock Collapse Toggle Handle */}
        <button
          type="button"
          onClick={onToggleOpen}
          className="flex h-8 items-center gap-1.5 rounded-t-lg border border-b-0 border-slate-700/70 bg-[#0d121b]/95 px-3.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800/95 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          <span>{open ? '收合控制面板 (H)' : '展開飛控與調校 (H)'}</span>
        </button>

        {/* Main Dock Surface (Solid translucent rgba — zero backdrop-filter over WebGL) */}
        <div className="w-full max-h-[42vh] overflow-y-auto rounded-xl border border-slate-700/75 bg-[#0d121b]/92 p-3 shadow-2xl">
        {/* Top Row: Tabs & Quick Utility Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
          <div className="flex items-center gap-1">
            {(
              [
                {id: 'flight', label: '飛控與檔位'},
                {id: 'motor', label: '無刷動力調校'},
                {id: 'drill', label: '對戰與練習'},
                {id: 'keys', label: '按鍵說明'},
              ] as Array<{id: DockTab; label: string}>
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                  tab === item.id
                    ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/45'
                    : 'text-slate-300 border border-transparent hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {telemetry.stallLocked && (
              <button
                type="button"
                onClick={onClearStall}
                className="flex items-center gap-1 rounded-md border border-red-500/55 bg-red-500/20 px-2.5 py-1.5 text-xs font-medium text-red-200 hover:bg-red-500/30 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                <span>解除堵轉 (E)</span>
              </button>
            )}
            <button
              type="button"
              onClick={onSwapBattery}
              title="更換滿電 LiPo 電池"
              className="flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-800/70 px-2.5 py-1.5 text-xs text-slate-200 transition-colors hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BatteryCharging className="h-3.5 w-3.5 text-emerald-400" />
              <span>換電池</span>
            </button>
            <button
              type="button"
              onClick={onResetDrone}
              title="重置球機位置 (R)"
              className="flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-800/70 px-2.5 py-1.5 text-xs text-slate-200 transition-colors hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5 text-cyan-400" />
              <span>重置 (R)</span>
            </button>
            <button
              type="button"
              onClick={() => onUpdateTuning({audioMuted: !tuning.audioMuted})}
              title={tuning.audioMuted ? '開啟音效' : '靜音'}
              className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-700/80 bg-slate-800/70 text-slate-200 transition-colors hover:bg-slate-700 shrink-0 cursor-pointer"
              aria-label={tuning.audioMuted ? '開啟音效' : '靜音'}
            >
              {tuning.audioMuted ? (
                <VolumeX className="h-3.5 w-3.5 text-slate-400" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-cyan-300" />
              )}
            </button>
          </div>
        </div>

        {/* Tab Content Panels */}
        <div className="pt-3">
          {tab === 'flight' && (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              {/* 5-Speed Gear Selector */}
              <div className="md:col-span-5 flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>速度檔位 (按 1–5 或 Shift 切換)</span>
                  <span className="font-mono text-cyan-300 tabular-nums">
                    上限 {SPEED_GEARS[tuning.gear - 1].horizontalSpeedLimit.toFixed(1)} m/s
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {SPEED_GEARS.map((g) => (
                    <button
                      key={g.gear}
                      type="button"
                      onClick={() => onUpdateTuning({gear: g.gear})}
                      className={`rounded-md border px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        tuning.gear === g.gear
                          ? 'border-cyan-400/70 bg-cyan-500/20 text-cyan-100'
                          : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                      }`}
                    >
                      <span className="font-mono font-semibold">{g.shortLabel}</span>
                    </button>
                  ))}
                </div>
                <div className="text-[11px] text-slate-400">
                  目前：<span className="text-slate-200">{SPEED_GEARS[tuning.gear - 1].label}</span>
                  <span className="mx-1.5">·</span>
                  <span className="tabular-nums">最大傾角 {SPEED_GEARS[tuning.gear - 1].maxTiltDeg}°</span>
                  <span className="mx-1.5">·</span>
                  <span className="tabular-nums">偏航 {SPEED_GEARS[tuning.gear - 1].yawRateDegSec}°/s</span>
                </div>
              </div>

              {/* Flight Mode & Alt Hold */}
              <div className="md:col-span-3 flex flex-col gap-1.5">
                <span className="text-[11px] text-slate-400">飛控模式與定高輔助</span>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => onUpdateTuning({flightMode: 'angle'})}
                    className={`rounded-md border px-2 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                      tuning.flightMode === 'angle'
                        ? 'border-cyan-400/70 bg-cyan-500/20 text-cyan-100'
                        : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Angle 自穩
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateTuning({flightMode: 'acro'})}
                    className={`rounded-md border px-2 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                      tuning.flightMode === 'acro'
                        ? 'border-amber-400/70 bg-amber-500/20 text-amber-100'
                        : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Acro 手動
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateTuning({altHold: !tuning.altHold})}
                  className={`rounded-md border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                    tuning.altHold
                      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                      : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  自動定高 (G)：{tuning.altHold ? '開啟' : '關閉（手動油門）'}
                </button>
              </div>

              {/* Camera Mode Selector */}
              <div className="md:col-span-4 flex flex-col gap-1.5">
                <span className="text-[11px] text-slate-400">3D 視角切換 (C)</span>
                <div className="grid grid-cols-3 gap-1">
                  {CAMERA_OPTIONS.map((cam) => (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => onUpdateTuning({cameraMode: cam.id})}
                      className={`rounded-md border px-2 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                        tuning.cameraMode === cam.id
                          ? 'border-cyan-400/70 bg-cyan-500/20 text-cyan-100'
                          : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {cam.id === 'fpv' ? 'FPV' : cam.id === 'chase' ? '追尾' : '選手席'}
                    </button>
                  ))}
                </div>
                <label className="flex items-center gap-2 text-[11px] text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tuning.showCageFrameInFpv}
                    onChange={(e) => onUpdateTuning({showCageFrameInFpv: e.target.checked})}
                    className="h-3.5 w-3.5 accent-cyan-500"
                  />
                  <span>FPV 顯示球籠邊緣參照框</span>
                </label>
              </div>
            </div>
          )}

          {tab === 'motor' && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
              {/* Motor Profile & Stall Protection */}
              <div className="md:col-span-4 flex flex-col gap-2">
                <span className="text-[11px] text-slate-400">無刷馬達與 LiPo 電池組合</span>
                <div className="flex flex-col gap-1">
                  {MOTOR_IDS.map((id) => {
                    const prof = MOTOR_PROFILES[id];
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onUpdateTuning({motorProfile: id})}
                        className={`flex items-center justify-between rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                          tuning.motorProfile === id
                            ? 'border-cyan-400/70 bg-cyan-500/18 text-cyan-100'
                            : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <span className="truncate">{prof.label}</span>
                        <span className="ml-2 font-mono text-[10px] text-slate-400 tabular-nums shrink-0">
                          {prof.cells}S · {prof.kv}KV
                        </span>
                      </button>
                    );
                  })}
                </div>
                <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tuning.stallProtection}
                    onChange={(e) => onUpdateTuning({stallProtection: e.target.checked})}
                    className="h-3.5 w-3.5 accent-cyan-500"
                  />
                  <span>啟用碰撞堵轉與過載熱保護</span>
                </label>
              </div>

              {/* ESC & PID Sliders */}
              <div className="md:col-span-4 flex flex-col gap-2.5">
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-400">ESC 油門指數曲線 (Expo)</span>
                    <span className="font-mono text-slate-200 tabular-nums">
                      {Math.round(tuning.throttleExpo * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    className="telemetry-slider"
                    min={0}
                    max={0.7}
                    step={0.02}
                    value={tuning.throttleExpo}
                    onChange={(e) => onUpdateTuning({throttleExpo: Number(e.target.value)})}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-400">姿態響應增益 (P)</span>
                    <span className="font-mono text-slate-200 tabular-nums">
                      {tuning.attitudeP.toFixed(2)}×
                    </span>
                  </div>
                  <input
                    type="range"
                    className="telemetry-slider"
                    min={0.6}
                    max={1.6}
                    step={0.05}
                    value={tuning.attitudeP}
                    onChange={(e) => onUpdateTuning({attitudeP: Number(e.target.value)})}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-400">姿態阻尼煞車 (D)</span>
                    <span className="font-mono text-slate-200 tabular-nums">
                      {tuning.attitudeD.toFixed(2)}×
                    </span>
                  </div>
                  <input
                    type="range"
                    className="telemetry-slider"
                    min={0.6}
                    max={1.6}
                    step={0.05}
                    value={tuning.attitudeD}
                    onChange={(e) => onUpdateTuning({attitudeD: Number(e.target.value)})}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-400">FPV 鏡頭仰角 (Uptilt)</span>
                    <span className="font-mono text-slate-200 tabular-nums">
                      {tuning.fpvUptiltDeg}°
                    </span>
                  </div>
                  <input
                    type="range"
                    className="telemetry-slider"
                    min={0}
                    max={35}
                    step={1}
                    value={tuning.fpvUptiltDeg}
                    onChange={(e) => onUpdateTuning({fpvUptiltDeg: Number(e.target.value)})}
                  />
                </div>
              </div>

              {/* Live M1–M4 Brushless Motor Diagnostics */}
              <div className="md:col-span-4 flex flex-col gap-2">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>四軸無刷馬達即時狀態</span>
                  <span className="font-mono tabular-nums">
                    {telemetry.usedMah}/{telemetry.capacityMah} mAh
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-1.5 font-mono text-[11px] tabular-nums">
                  {telemetry.motors.map((m, i) => (
                    <div key={i} className="flex flex-col gap-0.5">
                      <div className="flex justify-between">
                        <span className={m.stalled ? 'text-red-400' : 'text-slate-300'}>
                          {MOTOR_LABELS[i]}
                          {m.stalled ? ' 堵轉' : m.overheat ? ' 高溫' : ''}
                        </span>
                        <span className="text-slate-300">
                          {m.rpm.toLocaleString()} rpm · {m.currentA.toFixed(1)}A · {m.tempC}°C
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className={`h-full transition-all duration-75 ${
                            m.stalled
                              ? 'bg-red-500'
                              : m.overheat
                                ? 'bg-amber-500'
                                : 'bg-cyan-400'
                          }`}
                          style={{width: `${Math.min(100, m.rpmPct)}%`}}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'drill' && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
              <div className="md:col-span-4 flex flex-col gap-1.5">
                <span className="text-[11px] text-slate-400">對戰防守編制</span>
                <div className="grid grid-cols-3 gap-1">
                  {PRACTICE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateTuning({practiceMode: opt.id})}
                      className={`rounded-md border px-2 py-2 text-xs font-medium whitespace-nowrap cursor-pointer ${
                        tuning.practiceMode === opt.id
                          ? 'border-cyan-400/70 bg-cyan-500/20 text-cyan-100'
                          : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="md:col-span-4 flex flex-col gap-1.5">
                <span className="text-[11px] text-slate-400">AI 防守球機難度</span>
                <div className="grid grid-cols-3 gap-1">
                  {DIFFICULTY_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateTuning({aiDifficulty: opt.id})}
                      disabled={tuning.practiceMode === 'free'}
                      className={`rounded-md border px-2 py-2 text-xs font-medium whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        tuning.aiDifficulty === opt.id
                          ? 'border-amber-400/70 bg-amber-500/20 text-amber-100'
                          : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="md:col-span-4 flex flex-col justify-between gap-2">
                <div className="grid grid-cols-3 gap-2 font-mono tabular-nums">
                  <div className="flex flex-col">
                    <span className="text-[10px] text-slate-400">進球數</span>
                    <span className="text-base font-semibold text-emerald-300">
                      {telemetry.score.goals}
                    </span>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-[10px] text-slate-400">最佳單球</span>
                    <span className="text-base font-semibold text-slate-100">
                      {telemetry.score.bestShotSec !== null
                        ? `${telemetry.score.bestShotSec.toFixed(2)}s`
                        : '—'}
                    </span>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-[10px] text-slate-400">攔截 / 中框</span>
                    <span className="text-base font-semibold text-amber-300">
                      {telemetry.score.blocksByAi}/{telemetry.score.rimHits}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onResetScore}
                  className="self-start rounded-md border border-slate-700/80 bg-slate-800/70 px-3 py-1 text-[11px] text-slate-300 hover:bg-slate-700 hover:text-white cursor-pointer"
                >
                  清除成績紀錄
                </button>
              </div>
            </div>
          )}

          {tab === 'keys' && (
            <div className="flex flex-wrap items-center justify-between gap-6 py-1">
              {/* Left Stick: WSAD (Throttle + Yaw) */}
              <div className="flex items-center gap-3">
                <div className="flex flex-col items-center gap-1">
                  <div className={keyCapClass(telemetry.keys.w)}>W</div>
                  <div className="flex gap-1">
                    <div className={keyCapClass(telemetry.keys.a)}>A</div>
                    <div className={keyCapClass(telemetry.keys.s)}>S</div>
                    <div className={keyCapClass(telemetry.keys.d)}>D</div>
                  </div>
                </div>
                <div className="flex flex-col gap-0.5 text-[11px] text-slate-300">
                  <span className="font-semibold text-slate-100">左手油門與偏航</span>
                  <span className="text-slate-400">W / S 升降油門</span>
                  <span className="text-slate-400">A / D 水平旋轉</span>
                </div>
              </div>

              {/* Right Stick: Arrow Keys (Pitch + Roll) */}
              <div className="flex items-center gap-3">
                <div className="flex flex-col items-center gap-1">
                  <div className={keyCapClass(telemetry.keys.ArrowUp)}>↑</div>
                  <div className="flex gap-1">
                    <div className={keyCapClass(telemetry.keys.ArrowLeft)}>←</div>
                    <div className={keyCapClass(telemetry.keys.ArrowDown)}>↓</div>
                    <div className={keyCapClass(telemetry.keys.ArrowRight)}>→</div>
                  </div>
                </div>
                <div className="flex flex-col gap-0.5 text-[11px] text-slate-300">
                  <span className="font-semibold text-slate-100">右手俯仰與橫滾</span>
                  <span className="text-slate-400">↑ / ↓ 前進後退</span>
                  <span className="text-slate-400">← / → 左右平移</span>
                </div>
              </div>

              {/* Hotkeys Reference */}
              <div className="grid grid-cols-2 gap-x-5 gap-y-1 text-[11px] text-slate-300 font-mono">
                <span>1–5 / Shift · 切換檔位</span>
                <span>G · 自動定高開關</span>
                <span>M · Angle / Acro 模式</span>
                <span>C · 切換 3D 視角</span>
                <span>R · 重置發球位置</span>
                <span>E · 解除堵轉保護</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
    </div>
  );
}
