import type {CameraMode, TelemetrySnapshot} from '../types/drone';

interface FpvReticleProps {
  telemetry: TelemetrySnapshot;
  cameraMode: CameraMode;
  showCageFrame: boolean;
}

export function FpvReticle({telemetry, cameraMode, showCageFrame}: FpvReticleProps) {
  const isFpv = cameraMode === 'fpv';
  const pitchOffsetPx = Math.max(-72, Math.min(72, telemetry.pitchDeg * 1.4));
  const rollAngleDeg = -telemetry.rollDeg;

  // Directional indicator angle pointing toward the target cyan goal when off-center
  const showGoalArrow =
    isFpv && (!telemetry.goalInFront || Math.abs(telemetry.goalBearingDeg) > 18 || Math.abs(telemetry.goalElevationDeg) > 16);
  const arrowAngleDeg = Math.atan2(
    Math.sin((telemetry.goalBearingDeg * Math.PI) / 180),
    Math.cos((telemetry.goalBearingDeg * Math.PI) / 180)
  ) * (180 / Math.PI);

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {/* Subtle FPV protective spherical cage vignette rim */}
      {isFpv && showCageFrame && (
        <svg
          className="absolute inset-0 h-full w-full opacity-35"
          viewBox="0 0 1440 900"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M0 0 H1440 V900 H0 Z M120 450 A600 410 0 1 0 1320 450 A600 410 0 1 0 120 450 Z"
            fill="#070a0f"
            fillRule="evenodd"
            opacity="0.65"
          />
          <ellipse
            cx="720"
            cy="450"
            rx="600"
            ry="410"
            fill="none"
            stroke="#334155"
            strokeWidth="2.5"
            opacity="0.55"
          />
          {/* Subtle top/bottom carbon rib hints at viewport edge */}
          <path d="M520 0 Q720 42 920 0" fill="none" stroke="#1e293b" strokeWidth="10" opacity="0.5" />
          <path d="M520 900 Q720 858 920 900" fill="none" stroke="#1e293b" strokeWidth="10" opacity="0.5" />
        </svg>
      )}

      {/* Center Artificial Horizon & Aiming Reticle (FPV only) */}
      {isFpv && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="relative h-56 w-56">
            {/* Rotating artificial horizon ladder */}
            <div
              className="absolute inset-0 flex items-center justify-center"
              style={{
                transform: `rotate(${rollAngleDeg.toFixed(1)}deg) translateY(${pitchOffsetPx.toFixed(1)}px)`,
              }}
            >
              <svg width="200" height="80" viewBox="-100 -40 200 80" aria-hidden="true">
                {/* Main horizon ticks */}
                <line x1="-68" y1="0" x2="-30" y2="0" stroke="#e2e8f0" strokeWidth="1.2" strokeOpacity="0.45" />
                <line x1="30" y1="0" x2="68" y2="0" stroke="#e2e8f0" strokeWidth="1.2" strokeOpacity="0.45" />
                {/* +-10 deg subtle ladder bars */}
                <line x1="-42" y1="-22" x2="-22" y2="-22" stroke="#94a3b8" strokeWidth="1" strokeOpacity="0.3" />
                <line x1="22" y1="-22" x2="42" y2="-22" stroke="#94a3b8" strokeWidth="1" strokeOpacity="0.3" />
                <line x1="-42" y1="22" x2="-22" y2="22" stroke="#94a3b8" strokeWidth="1" strokeOpacity="0.3" />
                <line x1="22" y1="22" x2="42" y2="22" stroke="#94a3b8" strokeWidth="1" strokeOpacity="0.3" />
              </svg>
            </div>

            {/* Static center aiming reticle */}
            <svg
              className="absolute inset-0 h-full w-full"
              viewBox="-112 -112 224 224"
              aria-hidden="true"
            >
              <line x1="-14" y1="0" x2="-5" y2="0" stroke={telemetry.stallLocked ? '#ef4444' : '#06b6d4'} strokeWidth="1.8" strokeOpacity="0.9" />
              <line x1="5" y1="0" x2="14" y2="0" stroke={telemetry.stallLocked ? '#ef4444' : '#06b6d4'} strokeWidth="1.8" strokeOpacity="0.9" />
              <line x1="0" y1="-12" x2="0" y2="-5" stroke={telemetry.stallLocked ? '#ef4444' : '#06b6d4'} strokeWidth="1.8" strokeOpacity="0.9" />
              <circle cx="0" cy="0" r="1.8" fill={telemetry.stallLocked ? '#ef4444' : '#06b6d4'} />
              {/* Distance readout tucked neatly below crosshair */}
              <text
                x="0"
                y="26"
                textAnchor="middle"
                fill="#cbd5e1"
                fillOpacity="0.72"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                {telemetry.distanceToGoalM.toFixed(1)}m
              </text>
            </svg>

            {/* Off-center goal bearing chevron */}
            {showGoalArrow && (
              <div
                className="absolute inset-0 flex items-start justify-center"
                style={{transform: `rotate(${arrowAngleDeg.toFixed(1)}deg)`}}
              >
                <svg width="20" height="14" viewBox="0 0 20 14" aria-hidden="true">
                  <path d="M10 1 L18 12 L10 8.5 L2 12 Z" fill="#06b6d4" fillOpacity="0.82" />
                </svg>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Left-Mid Minimal Altitude & Speed Readouts (FPV OSD style, unboxed) */}
      <div className="fixed left-5 top-1/2 -translate-y-1/2 flex flex-col gap-3 font-mono text-xs tabular-nums">
        <div className="flex flex-col items-start">
          <span className="text-[10px] text-slate-400 tracking-wide">空速</span>
          <span className="text-base font-semibold text-slate-100">
            {telemetry.speedMs.toFixed(1)}
            <span className="ml-1 text-[10px] font-normal text-slate-400">m/s</span>
          </span>
        </div>
        <div className="flex flex-col items-start">
          <span className="text-[10px] text-slate-400 tracking-wide">高度</span>
          <span className="text-base font-semibold text-slate-100">
            {telemetry.altitudeM.toFixed(2)}
            <span className="ml-1 text-[10px] font-normal text-slate-400">m</span>
          </span>
        </div>
        <div className="flex flex-col items-start">
          <span className="text-[10px] text-slate-400 tracking-wide">油門輸出</span>
          <span className="text-sm font-medium text-cyan-300">
            {telemetry.throttleCmdPct}%
          </span>
        </div>
      </div>

      {/* Right-Mid Minimal Battery & ESC Power Readouts (unboxed) */}
      <div className="fixed right-5 top-1/2 -translate-y-1/2 flex flex-col items-end gap-3 font-mono text-xs tabular-nums">
        <div className="flex flex-col items-end">
          <span className="text-[10px] text-slate-400 tracking-wide">電池電壓</span>
          <span
            className={`text-base font-semibold ${
              telemetry.lowVoltageWarning ? 'text-red-400' : 'text-slate-100'
            }`}
          >
            {telemetry.voltageV.toFixed(2)}
            <span className="ml-1 text-[10px] font-normal text-slate-400">V</span>
          </span>
          <span className="text-[10px] text-slate-400">
            壓降 -{telemetry.voltageSagV.toFixed(2)}V
          </span>
        </div>
        <div className="flex flex-col items-end">
          <span className="text-[10px] text-slate-400 tracking-wide">總電流</span>
          <span className="text-base font-semibold text-amber-300">
            {telemetry.totalCurrentA.toFixed(1)}
            <span className="ml-1 text-[10px] font-normal text-slate-400">A</span>
          </span>
        </div>
        <div className="flex flex-col items-end">
          <span className="text-[10px] text-slate-400 tracking-wide">電量</span>
          <span
            className={`text-sm font-medium ${
              telemetry.batteryPct < 20 ? 'text-red-400' : 'text-slate-200'
            }`}
          >
            {Math.round(telemetry.batteryPct)}%
          </span>
        </div>
      </div>

      {/* Critical Stall Overload Banner (Only visible during stall protection lock) */}
      {telemetry.stallLocked && (
        <div className="fixed inset-x-0 top-20 flex justify-center">
          <div className="border border-red-500/60 bg-[#1a0b0e]/92 px-4 py-2 text-center font-mono text-xs text-red-200">
            <span className="font-semibold text-red-400">堵轉過載保護啟動</span>
            <span className="mx-2 text-red-500/60">·</span>
            <span className="tabular-nums">自動復位 {telemetry.stallCooldownSec.toFixed(1)}s</span>
            <span className="mx-2 text-red-500/60">·</span>
            <span>按 E 立即解除</span>
          </div>
        </div>
      )}
    </div>
  );
}
